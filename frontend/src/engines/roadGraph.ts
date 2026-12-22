import type { ComputedRoute, LatLng, RoadBlock, RouteMode, RouteStep } from '@/types/campus';

interface GraphEdge {
  id: string;
  dist: number;
  highway: string;
  segId?: string;
  wayId?: string;
  isFoot: boolean;
  isVeh: boolean;
  isOneway?: boolean;
  isBridge?: boolean;
  isTransition?: boolean;
  isTemp?: boolean;
  node1Id?: string;
  node2Id?: string;
}

interface GraphNode {
  id: string;
  lat: number;
  lng: number;
  neighbors: GraphEdge[];
  hasFootEdge: boolean;
  hasVehEdge: boolean;
  wayIds: Set<string>;
  isEndpoint: boolean;
}

export interface GraphSegment {
  segId: string;
  wayId: string;
  name: string;
  highway: string;
  id1: string;
  id2: string;
  p1: LatLng;
  p2: LatLng;
  isFoot: boolean;
  isVeh: boolean;
}

interface GeoJsonFeature {
  id?: string | number;
  properties?: Record<string, unknown>;
  geometry?: {
    type?: string;
    coordinates?: number[][];
  };
}

interface GeoJsonCollection {
  type?: string;
  features?: GeoJsonFeature[];
}

interface SnapResult {
  lat: number;
  lng: number;
  dist: number;
  seg: GraphSegment | null;
  nearestNodeId?: string;
  node1Id?: string;
  node2Id?: string;
  t: number;
}

interface SingleLegResult {
  path: LatLng[];
  roadPath: LatLng[];
  edgeIds: string[];
  wayIds: string[];
  startConnector: LatLng[] | null;
  endConnector: LatLng[] | null;
  startJunction: LatLng | null;
  endJunction: LatLng | null;
  distanceM: number;
}

/**
 * Exact TypeScript port of CampusRoadGraph from legacy js/directions.js.
 * Preserves orthogonal segment snapping, footpath preference weights,
 * connected-component bridging (< 50m), virtual start/end nodes, and
 * off-road connector/junction outputs.
 */
export class CampusRoadGraph {
  nodes = new Map<string, GraphNode>();
  segments: GraphSegment[] = [];
  blockedSegmentIds = new Set<string>();
  blockedWayIds = new Set<string>();
  activeBlocks: RoadBlock[] = [];
  initialized = false;

  haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  getNodeId(lat: number, lng: number): string {
    return `${lat.toFixed(6)},${lng.toFixed(6)}`;
  }

  projectPointOnSegment(
    pLat: number,
    pLng: number,
    aLat: number,
    aLng: number,
    bLat: number,
    bLng: number,
  ): { lat: number; lng: number; t: number } {
    const dx = bLng - aLng;
    const dy = bLat - aLat;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return { lat: aLat, lng: aLng, t: 0 };
    const t = Math.max(0, Math.min(1, ((pLng - aLng) * dx + (pLat - aLat) * dy) / lenSq));
    return { lat: aLat + t * dy, lng: aLng + t * dx, t };
  }

  setBlockedRoads(blocks: RoadBlock[] = []) {
    this.blockedSegmentIds.clear();
    this.blockedWayIds.clear();
    this.activeBlocks = Array.isArray(blocks) ? blocks : [];

    for (const b of this.activeBlocks) {
      if (!b) continue;
      if (b.type === 'segment' && b.refId) {
        this.blockedSegmentIds.add(b.refId);
      } else if (b.type === 'way' || b.wayId) {
        if (b.wayId !== undefined && b.wayId !== null) this.blockedWayIds.add(String(b.wayId));
        if (b.refId) this.blockedWayIds.add(String(b.refId));
      }

      const coordToMatch =
        b.markerCoord && b.markerCoord.length === 2
          ? b.markerCoord
          : b.coords && b.coords.length >= 2
            ? ([(b.coords[0][0] + b.coords[1][0]) / 2, (b.coords[0][1] + b.coords[1][1]) / 2] as LatLng)
            : null;

      if (coordToMatch && this.segments.length > 0) {
        for (const seg of this.segments) {
          const proj = this.projectPointOnSegment(
            coordToMatch[0],
            coordToMatch[1],
            seg.p1[0],
            seg.p1[1],
            seg.p2[0],
            seg.p2[1],
          );
          if (this.haversineDistance(coordToMatch[0], coordToMatch[1], proj.lat, proj.lng) < 15) {
            this.blockedSegmentIds.add(seg.segId);
          }
        }
      }
    }
  }

  isSegmentBlocked(seg: GraphSegment | null, _mode: RouteMode = 'walking'): boolean {
    if (!seg) return false;
    if (this.blockedSegmentIds.size === 0 && this.blockedWayIds.size === 0) return false;
    if (seg.segId && this.blockedSegmentIds.has(seg.segId)) return true;
    if (seg.wayId && this.blockedWayIds.has(String(seg.wayId))) return true;
    return false;
  }

  isEdgeBlocked(edge: GraphEdge, _mode: RouteMode = 'walking'): boolean {
    if (this.blockedSegmentIds.size === 0 && this.blockedWayIds.size === 0) return false;
    if (edge.segId && this.blockedSegmentIds.has(edge.segId)) return true;
    if (edge.wayId && this.blockedWayIds.has(String(edge.wayId))) return true;
    if (edge.isBridge && edge.node1Id && edge.node2Id) {
      const n1 = this.nodes.get(edge.node1Id);
      const n2 = this.nodes.get(edge.node2Id);
      if (n1) for (const w of n1.wayIds) if (this.blockedWayIds.has(String(w))) return true;
      if (n2) for (const w of n2.wayIds) if (this.blockedWayIds.has(String(w))) return true;
    }
    return false;
  }

  buildFromGeoJson(roads?: GeoJsonCollection | null, footpaths?: GeoJsonCollection | null) {
    this.nodes.clear();
    this.segments = [];

    const getOrCreateNode = (lat: number, lng: number, wayId: string): GraphNode => {
      const id = this.getNodeId(lat, lng);
      let node = this.nodes.get(id);
      if (!node) {
        node = {
          id,
          lat,
          lng,
          neighbors: [],
          hasFootEdge: false,
          hasVehEdge: false,
          wayIds: new Set(),
          isEndpoint: false,
        };
        this.nodes.set(id, node);
      }
      if (wayId) node.wayIds.add(wayId);
      return node;
    };

    const addFeatureCollection = (
      col: GeoJsonCollection | null | undefined,
      defaultHighway: string,
      forceFoot: boolean,
      forceVeh: boolean,
    ) => {
      if (!col || !Array.isArray(col.features)) return;
      col.features.forEach((f, idx) => {
        const coords = f.geometry?.coordinates;
        if (!coords || coords.length < 2) return;
        const wayId = String(f.id ?? f.properties?.id ?? `${defaultHighway}_${idx}`);
        const name = String(f.properties?.name || '');
        const highway = String(f.properties?.highway || defaultHighway);
        const oneway = String(f.properties?.oneway || '').toLowerCase() === 'yes';

        const isFootOnly = ['footway', 'path', 'pedestrian', 'steps'].includes(highway);
        const isFoot = forceFoot || isFootOnly;
        const isVeh = forceVeh && !isFootOnly;

        for (let i = 0; i < coords.length - 1; i++) {
          const [lng1, lat1] = coords[i];
          const [lng2, lat2] = coords[i + 1];
          const n1 = getOrCreateNode(lat1, lng1, wayId);
          const n2 = getOrCreateNode(lat2, lng2, wayId);
          if (i === 0) n1.isEndpoint = true;
          if (i === coords.length - 2) n2.isEndpoint = true;

          const dist = this.haversineDistance(lat1, lng1, lat2, lng2);
          if (dist < 0.05) continue;
          const segId = `${wayId}_${i}`;

          n1.hasFootEdge = n1.hasFootEdge || isFoot;
          n2.hasFootEdge = n2.hasFootEdge || isFoot;
          n1.hasVehEdge = n1.hasVehEdge || isVeh;
          n2.hasVehEdge = n2.hasVehEdge || isVeh;

          n1.neighbors.push({
            id: n2.id,
            dist,
            highway,
            segId,
            wayId,
            isFoot,
            isVeh,
            isOneway: oneway,
            node1Id: n1.id,
            node2Id: n2.id,
          });
          if (!oneway || isFoot) {
            n2.neighbors.push({
              id: n1.id,
              dist,
              highway,
              segId,
              wayId,
              isFoot,
              isVeh,
              isOneway: false,
              node1Id: n2.id,
              node2Id: n1.id,
            });
          }

          this.segments.push({
            segId,
            wayId,
            name,
            highway,
            id1: n1.id,
            id2: n2.id,
            p1: [lat1, lng1],
            p2: [lat2, lng2],
            isFoot,
            isVeh,
          });
        }
      });
    };

    addFeatureCollection(roads, 'road', true, true);
    addFeatureCollection(footpaths, 'footway', true, false);

    // Connect nearby endpoints (<= 8.5m) strictly to preserve road curves
    const endpoints = Array.from(this.nodes.values()).filter((n) => n.isEndpoint);
    for (let i = 0; i < endpoints.length; i++) {
      const a = endpoints[i];
      for (let j = i + 1; j < endpoints.length; j++) {
        const b = endpoints[j];
        if (Math.abs(a.lat - b.lat) > 0.0001 || Math.abs(a.lng - b.lng) > 0.0001) continue;
        const d = this.haversineDistance(a.lat, a.lng, b.lat, b.lng);
        if (d > 0.1 && d <= 8.5) {
          const isVeh = a.hasVehEdge && b.hasVehEdge;
          const isFoot = a.hasFootEdge && b.hasFootEdge;
          const bridgeSegId = `bridge_${a.id < b.id ? `${a.id}__${b.id}` : `${b.id}__${a.id}`}`;
          a.neighbors.push({ id: b.id, dist: d, highway: 'bridge', segId: bridgeSegId, isBridge: true, isTransition: true, isFoot, isVeh, node1Id: a.id, node2Id: b.id });
          b.neighbors.push({ id: a.id, dist: d, highway: 'bridge', segId: bridgeSegId, isBridge: true, isTransition: true, isFoot, isVeh, node1Id: b.id, node2Id: a.id });
        }
      }
    }

    this.bridgeComponents();
    this.initialized = this.nodes.size > 0;
    if (this.activeBlocks.length > 0) {
      this.setBlockedRoads(this.activeBlocks);
    }
  }

  bridgeComponents() {
    const visited = new Set<string>();
    const components: string[][] = [];

    for (const id of this.nodes.keys()) {
      if (visited.has(id)) continue;
      const comp: string[] = [];
      const q = [id];
      visited.add(id);
      while (q.length > 0) {
        const curr = q.pop()!;
        comp.push(curr);
        const node = this.nodes.get(curr);
        if (!node) continue;
        for (const neighbor of node.neighbors) {
          if (!visited.has(neighbor.id)) {
            visited.add(neighbor.id);
            q.push(neighbor.id);
          }
        }
      }
      components.push(comp);
    }

    if (components.length <= 1) return;
    components.sort((a, b) => b.length - a.length);
    const mainComp = components[0];

    for (let c = 1; c < components.length; c++) {
      const otherComp = components[c];
      let minDist = Infinity;
      let bestMainId: string | null = null;
      let bestOtherId: string | null = null;

      for (const id1 of otherComp) {
        const n1 = this.nodes.get(id1)!;
        for (const id2 of mainComp) {
          const n2 = this.nodes.get(id2)!;
          const d = this.haversineDistance(n1.lat, n1.lng, n2.lat, n2.lng);
          if (d < minDist) {
            minDist = d;
            bestOtherId = id1;
            bestMainId = id2;
          }
        }
      }

      if (bestOtherId && bestMainId && minDist < 50) {
        const n1 = this.nodes.get(bestOtherId)!;
        const n2 = this.nodes.get(bestMainId)!;
        const veh = n1.hasVehEdge && n2.hasVehEdge;
        const bridgeSegId = `bridge_${bestOtherId < bestMainId ? `${bestOtherId}__${bestMainId}` : `${bestMainId}__${bestOtherId}`}`;
        n1.neighbors.push({ id: bestMainId, dist: minDist, highway: 'bridge', segId: bridgeSegId, isBridge: true, node1Id: bestOtherId, node2Id: bestMainId, isFoot: true, isVeh: veh, isTransition: true });
        n2.neighbors.push({ id: bestOtherId, dist: minDist, highway: 'bridge', segId: bridgeSegId, isBridge: true, node1Id: bestOtherId, node2Id: bestMainId, isFoot: true, isVeh: veh, isTransition: true });
        otherComp.forEach((id) => mainComp.push(id));
      }
    }
  }

  snapToNetwork(lat: number, lng: number, mode: RouteMode = 'walking'): SnapResult {
    let bestProj: { lat: number; lng: number; t: number } | null = null;
    let minDist = Infinity;
    let bestSeg: GraphSegment | null = null;

    for (const seg of this.segments) {
      if (mode === 'drive') {
        if (!seg.isVeh) continue;
      } else {
        if (!seg.isFoot) continue;
      }
      if (this.isSegmentBlocked(seg, mode)) continue;

      const proj = this.projectPointOnSegment(lat, lng, seg.p1[0], seg.p1[1], seg.p2[0], seg.p2[1]);
      const d = this.haversineDistance(lat, lng, proj.lat, proj.lng);
      if (d < minDist) {
        minDist = d;
        bestProj = proj;
        bestSeg = seg;
      }
    }

    if (!bestSeg || !bestProj) {
      let bestNodeId: string | undefined;
      let minNodeDist = Infinity;
      for (const [id, node] of this.nodes.entries()) {
        const d = this.haversineDistance(lat, lng, node.lat, node.lng);
        if (d < minNodeDist) {
          minNodeDist = d;
          bestNodeId = id;
        }
      }
      const node = bestNodeId ? this.nodes.get(bestNodeId) : undefined;
      return { lat: node ? node.lat : lat, lng: node ? node.lng : lng, dist: minNodeDist, nearestNodeId: bestNodeId, seg: null, t: 0 };
    }

    return {
      lat: bestProj.lat,
      lng: bestProj.lng,
      dist: minDist,
      seg: bestSeg,
      node1Id: bestSeg.id1,
      node2Id: bestSeg.id2,
      t: bestProj.t,
    };
  }

  getEdgeCost(edge: GraphEdge, mode: RouteMode = 'walking', ignoreBlocks = false): number {
    if (!ignoreBlocks && this.isEdgeBlocked(edge, mode)) return Infinity;

    if (mode === 'drive') {
      if (['steps', 'footway', 'pedestrian', 'path'].includes(edge.highway)) return Infinity;
      if (!edge.isVeh) return Infinity;
      return edge.dist * 1.0;
    }

    // Walking mode preference weights (exact match to js/directions.js)
    if (['footway', 'path', 'pedestrian'].includes(edge.highway)) return edge.dist * 1.0;
    if (edge.highway === 'steps') return edge.dist * 1.1;
    return edge.dist * 1.15;
  }

  findPath(startLat: number, startLng: number, endLat: number, endLng: number, mode: RouteMode = 'walking', ignoreBlocks = false): SingleLegResult | null {
    if (this.nodes.size === 0) return null;

    const startSnap = this.snapToNetwork(startLat, startLng, mode);
    const endSnap = this.snapToNetwork(endLat, endLng, mode);

    // Both endpoints project onto the exact same segment
    if (startSnap.seg && endSnap.seg && startSnap.seg === endSnap.seg && (ignoreBlocks || !this.isSegmentBlocked(startSnap.seg, mode))) {
      const roadPath: LatLng[] = [
        [startSnap.lat, startSnap.lng],
        [endSnap.lat, endSnap.lng],
      ];
      const dStart = this.haversineDistance(startLat, startLng, startSnap.lat, startSnap.lng);
      const dEnd = this.haversineDistance(endSnap.lat, endSnap.lng, endLat, endLng);
      const startConnector: LatLng[] | null = dStart > 5 ? [[startLat, startLng], [startSnap.lat, startSnap.lng]] : null;
      const endConnector: LatLng[] | null = dEnd > 5 ? [[endSnap.lat, endSnap.lng], [endLat, endLng]] : null;
      const pathCoords: LatLng[] = [
        ...(startConnector ? ([[startLat, startLng]] as LatLng[]) : []),
        ...roadPath,
        ...(endConnector ? ([[endLat, endLng]] as LatLng[]) : []),
      ];
      return {
        path: pathCoords,
        roadPath,
        edgeIds: startSnap.seg.segId ? [startSnap.seg.segId] : [],
        wayIds: startSnap.seg.wayId ? [String(startSnap.seg.wayId)] : [],
        startConnector,
        endConnector,
        startJunction: startConnector ? [startSnap.lat, startSnap.lng] : null,
        endJunction: endConnector ? [endSnap.lat, endSnap.lng] : null,
        distanceM: this.haversineDistance(startSnap.lat, startSnap.lng, endSnap.lat, endSnap.lng),
      };
    }

    const tempStartId = `__start_${Date.now()}_${Math.random()}`;
    const tempEndId = `__end_${Date.now()}_${Math.random()}`;
    const tempStartNode: GraphNode = { id: tempStartId, lat: startSnap.lat, lng: startSnap.lng, neighbors: [], hasFootEdge: true, hasVehEdge: true, wayIds: new Set(), isEndpoint: false };
    const tempEndNode: GraphNode = { id: tempEndId, lat: endSnap.lat, lng: endSnap.lng, neighbors: [], hasFootEdge: true, hasVehEdge: true, wayIds: new Set(), isEndpoint: false };
    this.nodes.set(tempStartId, tempStartNode);
    this.nodes.set(tempEndId, tempEndNode);

    if (startSnap.seg) {
      const s = startSnap.seg;
      tempStartNode.neighbors.push({ id: s.id1, dist: this.haversineDistance(startSnap.lat, startSnap.lng, s.p1[0], s.p1[1]), highway: s.highway, isFoot: s.isFoot, isVeh: s.isVeh });
      tempStartNode.neighbors.push({ id: s.id2, dist: this.haversineDistance(startSnap.lat, startSnap.lng, s.p2[0], s.p2[1]), highway: s.highway, isFoot: s.isFoot, isVeh: s.isVeh });
    } else if (startSnap.nearestNodeId) {
      tempStartNode.neighbors.push({ id: startSnap.nearestNodeId, dist: startSnap.dist, highway: 'connect', isFoot: true, isVeh: true });
    }

    if (endSnap.seg) {
      const s = endSnap.seg;
      const n1 = this.nodes.get(s.id1);
      const n2 = this.nodes.get(s.id2);
      if (n1) n1.neighbors.push({ id: tempEndId, dist: this.haversineDistance(endSnap.lat, endSnap.lng, s.p1[0], s.p1[1]), highway: s.highway, isFoot: s.isFoot, isVeh: s.isVeh, isTemp: true });
      if (n2) n2.neighbors.push({ id: tempEndId, dist: this.haversineDistance(endSnap.lat, endSnap.lng, s.p2[0], s.p2[1]), highway: s.highway, isFoot: s.isFoot, isVeh: s.isVeh, isTemp: true });
    } else if (endSnap.nearestNodeId) {
      const n = this.nodes.get(endSnap.nearestNodeId);
      if (n) n.neighbors.push({ id: tempEndId, dist: endSnap.dist, highway: 'connect', isFoot: true, isVeh: true, isTemp: true });
    }

    const openSet = new Set<string>([tempStartId]);
    const cameFrom = new Map<string, string>();
    const gScore = new Map<string, number>([[tempStartId, 0]]);
    const fScore = new Map<string, number>([[tempStartId, this.haversineDistance(startSnap.lat, startSnap.lng, endSnap.lat, endSnap.lng)]]);
    let found = false;

    while (openSet.size > 0) {
      let current = '';
      let lowestF = Infinity;
      for (const id of openSet) {
        const f = fScore.get(id) ?? Infinity;
        if (f < lowestF) {
          lowestF = f;
          current = id;
        }
      }
      if (current === tempEndId) {
        found = true;
        break;
      }
      openSet.delete(current);
      const currG = gScore.get(current) ?? Infinity;
      const currNode = this.nodes.get(current);
      if (!currNode) continue;

      for (const neighbor of currNode.neighbors) {
        const edgeCost = this.getEdgeCost(neighbor, mode, ignoreBlocks);
        if (!Number.isFinite(edgeCost)) continue;
        const tentativeG = currG + edgeCost;
        if (tentativeG < (gScore.get(neighbor.id) ?? Infinity)) {
          cameFrom.set(neighbor.id, current);
          gScore.set(neighbor.id, tentativeG);
          const nObj = this.nodes.get(neighbor.id);
          if (nObj) {
            fScore.set(neighbor.id, tentativeG + this.haversineDistance(nObj.lat, nObj.lng, endSnap.lat, endSnap.lng));
            openSet.add(neighbor.id);
          }
        }
      }
    }

    // Cleanup temporary nodes & edges
    this.nodes.delete(tempStartId);
    this.nodes.delete(tempEndId);
    if (endSnap.seg) {
      const n1 = this.nodes.get(endSnap.seg.id1);
      const n2 = this.nodes.get(endSnap.seg.id2);
      if (n1) n1.neighbors = n1.neighbors.filter((e) => !e.isTemp);
      if (n2) n2.neighbors = n2.neighbors.filter((e) => !e.isTemp);
    } else if (endSnap.nearestNodeId) {
      const n = this.nodes.get(endSnap.nearestNodeId);
      if (n) n.neighbors = n.neighbors.filter((e) => !e.isTemp);
    }

    if (!found) return null;

    const rawRoadPath: LatLng[] = [];
    const traversedEdgeIds = new Set<string>();
    const traversedWayIds = new Set<string>();
    if (startSnap.seg?.segId) traversedEdgeIds.add(startSnap.seg.segId);
    if (startSnap.seg?.wayId) traversedWayIds.add(String(startSnap.seg.wayId));
    if (endSnap.seg?.segId) traversedEdgeIds.add(endSnap.seg.segId);
    if (endSnap.seg?.wayId) traversedWayIds.add(String(endSnap.seg.wayId));

    let curr: string | undefined = tempEndId;
    while (curr) {
      if (curr === tempEndId) rawRoadPath.unshift([endSnap.lat, endSnap.lng]);
      else if (curr === tempStartId) rawRoadPath.unshift([startSnap.lat, startSnap.lng]);
      else {
        const n = this.nodes.get(curr);
        if (n) rawRoadPath.unshift([n.lat, n.lng]);
      }
      const prev = cameFrom.get(curr);
      if (prev) {
        const pNode = this.nodes.get(prev);
        const edge = pNode?.neighbors.find((e) => e.id === curr);
        if (edge?.segId) traversedEdgeIds.add(edge.segId);
        if (edge?.wayId) traversedWayIds.add(String(edge.wayId));
      }
      curr = prev;
    }

    const cleanRoadPath: LatLng[] = [];
    for (const pt of rawRoadPath) {
      if (cleanRoadPath.length === 0 || this.haversineDistance(cleanRoadPath[cleanRoadPath.length - 1][0], cleanRoadPath[cleanRoadPath.length - 1][1], pt[0], pt[1]) > 0.3) {
        cleanRoadPath.push(pt);
      }
    }

    let dist = 0;
    for (let i = 0; i < cleanRoadPath.length - 1; i++) {
      dist += this.haversineDistance(cleanRoadPath[i][0], cleanRoadPath[i][1], cleanRoadPath[i + 1][0], cleanRoadPath[i + 1][1]);
    }

    const dStart = this.haversineDistance(startLat, startLng, startSnap.lat, startSnap.lng);
    const dEnd = this.haversineDistance(endSnap.lat, endSnap.lng, endLat, endLng);
    const startConnector: LatLng[] | null = dStart > 5 ? [[startLat, startLng], [startSnap.lat, startSnap.lng]] : null;
    const endConnector: LatLng[] | null = dEnd > 5 ? [[endSnap.lat, endSnap.lng], [endLat, endLng]] : null;

    const pathCoords: LatLng[] = [
      ...(startConnector ? ([[startLat, startLng]] as LatLng[]) : []),
      ...cleanRoadPath,
      ...(endConnector ? ([[endLat, endLng]] as LatLng[]) : []),
    ];

    return {
      path: pathCoords,
      roadPath: cleanRoadPath.length >= 2 ? cleanRoadPath : pathCoords,
      edgeIds: Array.from(traversedEdgeIds),
      wayIds: Array.from(traversedWayIds),
      startConnector,
      endConnector,
      startJunction: startConnector ? [startSnap.lat, startSnap.lng] : null,
      endJunction: endConnector ? [endSnap.lat, endSnap.lng] : null,
      distanceM: dist,
    };
  }

  findNearestSegment(point: LatLng): { segment: GraphSegment; distanceM: number; projected: LatLng } | null {
    let best: GraphSegment | null = null;
    let bestDist = Infinity;
    let bestProj: LatLng = point;
    for (const seg of this.segments) {
      const proj = this.projectPointOnSegment(point[0], point[1], seg.p1[0], seg.p1[1], seg.p2[0], seg.p2[1]);
      const d = this.haversineDistance(point[0], point[1], proj.lat, proj.lng);
      if (d < bestDist) {
        bestDist = d;
        best = seg;
        bestProj = [proj.lat, proj.lng];
      }
    }
    return best ? { segment: best, distanceM: bestDist, projected: bestProj } : null;
  }

  computeMultiStopRoute(waypoints: Array<{ name: string; coords: LatLng }>, mode: RouteMode): ComputedRoute | null {
    if (!this.initialized || waypoints.length < 2) return null;

    const fullPath: LatLng[] = [];
    const fullRoadPath: LatLng[] = [];
    const connectors: LatLng[][] = [];
    const junctions: LatLng[] = [];
    const allEdgeIds: string[] = [];
    const allWayIds = new Set<string>();
    const steps: RouteStep[] = [{ instruction: `Start at ${waypoints[0].name}`, distanceM: 0, icon: 'start' }];
    let totalDistance = 0;
    let isDetour = false;

    for (let i = 0; i < waypoints.length - 1; i++) {
      const from = waypoints[i];
      const to = waypoints[i + 1];
      let leg = this.findPath(from.coords[0], from.coords[1], to.coords[0], to.coords[1], mode, false);
      if (!leg) {
        leg = this.findPath(from.coords[0], from.coords[1], to.coords[0], to.coords[1], mode, true);
        if (!leg) return null;
      } else if (this.blockedSegmentIds.size > 0 || this.blockedWayIds.size > 0) {
        const normalLeg = this.findPath(from.coords[0], from.coords[1], to.coords[0], to.coords[1], mode, true);
        if (normalLeg && leg.distanceM > normalLeg.distanceM + 20) {
          isDetour = true;
        }
      }

      if (i === 0) {
        fullPath.push(...leg.path);
        fullRoadPath.push(...leg.roadPath);
      } else {
        fullPath.push(...leg.path.slice(1));
        fullRoadPath.push(...leg.roadPath.slice(1));
      }
      if (leg.startConnector) connectors.push(leg.startConnector);
      if (leg.endConnector) connectors.push(leg.endConnector);
      if (leg.startJunction) junctions.push(leg.startJunction);
      if (leg.endJunction) junctions.push(leg.endJunction);

      totalDistance += leg.distanceM;
      allEdgeIds.push(...leg.edgeIds);
      leg.wayIds.forEach((w) => allWayIds.add(w));

      const verb = mode === 'drive' ? 'Take campus kart road' : 'Walk along campus path';
      steps.push({ instruction: `${verb} toward ${to.name}`, distanceM: Math.round(leg.distanceM), icon: mode === 'drive' ? 'drive' : 'walk' });
      if (i < waypoints.length - 2) {
        steps.push({ instruction: `Stop at ${to.name}`, distanceM: 0, icon: 'stop' });
      }
    }

    steps.push({ instruction: `Arrive at ${waypoints[waypoints.length - 1].name}`, distanceM: 0, icon: 'arrive' });

    const speedMPerMin = mode === 'drive' ? 240 : 78;
    const durationMin = Math.max(1, Math.round(totalDistance / speedMPerMin));

    return {
      path: fullPath,
      roadPath: fullRoadPath,
      connectors,
      junctions,
      distanceM: Math.round(totalDistance),
      durationMin,
      mode,
      steps,
      edgeIds: allEdgeIds,
      wayIds: Array.from(allWayIds),
      isDetour,
    };
  }
}

export function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters)} m`;
}
