import type { ComputedRoute, LatLng, RoadBlock, RouteMode, RouteStep } from '@/types/campus';

interface GraphEdge {
  to: string;
  weight: number;
  isFoot: boolean;
  isVeh: boolean;
  segId?: string;
  wayId?: string;
  isBridge?: boolean;
  node1Id: string;
  node2Id: string;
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
  p1: LatLng;
  p2: LatLng;
  n1Id: string;
  n2Id: string;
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

      // 15m spatial fallback matching (same as js/directions.js)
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

  isEdgeBlocked(edge: GraphEdge): boolean {
    if (this.blockedSegmentIds.size === 0 && this.blockedWayIds.size === 0) return false;
    if (edge.segId && this.blockedSegmentIds.has(edge.segId)) return true;
    if (edge.wayId && this.blockedWayIds.has(String(edge.wayId))) return true;
    if (edge.isBridge) {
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

    const addFeatureCollection = (col: GeoJsonCollection | null | undefined, defaultHighway: string, isFoot: boolean, isVeh: boolean) => {
      if (!col || !Array.isArray(col.features)) return;
      col.features.forEach((f, idx) => {
        const coords = f.geometry?.coordinates;
        if (!coords || coords.length < 2) return;
        const wayId = String(f.id ?? f.properties?.id ?? `${defaultHighway}_${idx}`);
        const name = String(f.properties?.name || '');
        const highway = String(f.properties?.highway || defaultHighway);
        const oneway = String(f.properties?.oneway || '').toLowerCase() === 'yes';

        for (let i = 0; i < coords.length - 1; i++) {
          const [lng1, lat1] = coords[i];
          const [lng2, lat2] = coords[i + 1];
          const n1 = getOrCreateNode(lat1, lng1, wayId);
          const n2 = getOrCreateNode(lat2, lng2, wayId);
          if (i === 0) n1.isEndpoint = true;
          if (i === coords.length - 2) n2.isEndpoint = true;

          const dist = this.haversineDistance(lat1, lng1, lat2, lng2);
          const segId = `${wayId}_${i}`;

          n1.hasFootEdge = n1.hasFootEdge || isFoot;
          n2.hasFootEdge = n2.hasFootEdge || isFoot;
          n1.hasVehEdge = n1.hasVehEdge || isVeh;
          n2.hasVehEdge = n2.hasVehEdge || isVeh;

          n1.neighbors.push({
            to: n2.id,
            weight: dist,
            isFoot,
            isVeh,
            segId,
            wayId,
            node1Id: n1.id,
            node2Id: n2.id,
          });
          if (!oneway || isFoot) {
            n2.neighbors.push({
              to: n1.id,
              weight: dist,
              isFoot,
              isVeh,
              segId,
              wayId,
              node1Id: n2.id,
              node2Id: n1.id,
            });
          }

          this.segments.push({
            segId,
            wayId,
            name,
            highway,
            p1: [lat1, lng1],
            p2: [lat2, lng2],
            n1Id: n1.id,
            n2Id: n2.id,
            isFoot,
            isVeh,
          });
        }
      });
    };

    // Footpaths are walkable only; roads are both walkable and kart-drivable
    addFeatureCollection(roads, 'road', true, true);
    addFeatureCollection(footpaths, 'footway', true, false);

    // Connect nearby endpoints (<= 8.5m) to preserve curved geometries cleanly
    const endpointNodes = Array.from(this.nodes.values()).filter((n) => n.isEndpoint);
    for (let i = 0; i < endpointNodes.length; i++) {
      const a = endpointNodes[i];
      for (let j = i + 1; j < endpointNodes.length; j++) {
        const b = endpointNodes[j];
        if (Math.abs(a.lat - b.lat) > 0.0001 || Math.abs(a.lng - b.lng) > 0.0001) continue;
        const d = this.haversineDistance(a.lat, a.lng, b.lat, b.lng);
        if (d > 0.1 && d <= 8.5) {
          const isVeh = a.hasVehEdge && b.hasVehEdge;
          const isFoot = a.hasFootEdge && b.hasFootEdge;
          a.neighbors.push({
            to: b.id,
            weight: d,
            isFoot,
            isVeh,
            isBridge: true,
            node1Id: a.id,
            node2Id: b.id,
          });
          b.neighbors.push({
            to: a.id,
            weight: d,
            isFoot,
            isVeh,
            isBridge: true,
            node1Id: b.id,
            node2Id: a.id,
          });
        }
      }
    }

    // Bridge small disconnected gaps (< 50m) between road/footpath endpoints
    for (const a of endpointNodes) {
      if (a.neighbors.length > 1) continue;
      let bestNode: GraphNode | null = null;
      let bestDist = 50;
      for (const b of endpointNodes) {
        if (a.id === b.id) continue;
        if (Math.abs(a.lat - b.lat) > 0.0006 || Math.abs(a.lng - b.lng) > 0.0006) continue;
        const d = this.haversineDistance(a.lat, a.lng, b.lat, b.lng);
        if (d > 8.5 && d < bestDist) {
          bestDist = d;
          bestNode = b;
        }
      }
      if (bestNode) {
        const isVeh = a.hasVehEdge && bestNode.hasVehEdge;
        const isFoot = a.hasFootEdge && bestNode.hasFootEdge;
        a.neighbors.push({
          to: bestNode.id,
          weight: bestDist * 1.15,
          isFoot,
          isVeh,
          isBridge: true,
          node1Id: a.id,
          node2Id: bestNode.id,
        });
        bestNode.neighbors.push({
          to: a.id,
          weight: bestDist * 1.15,
          isFoot,
          isVeh,
          isBridge: true,
          node1Id: bestNode.id,
          node2Id: a.id,
        });
      }
    }

    this.initialized = this.nodes.size > 0;
    if (this.activeBlocks.length > 0) {
      this.setBlockedRoads(this.activeBlocks);
    }
  }

  findNearestNode(point: LatLng, mode: RouteMode): GraphNode | null {
    let best: GraphNode | null = null;
    let bestDist = Infinity;
    for (const node of this.nodes.values()) {
      if (mode === 'drive' && !node.hasVehEdge) continue;
      if (mode === 'walking' && !node.hasFootEdge) continue;
      const d = this.haversineDistance(point[0], point[1], node.lat, node.lng);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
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

  private runAStar(
    startId: string,
    endId: string,
    mode: RouteMode,
    ignoreBlocks: boolean,
  ): { pathIds: string[]; distanceM: number; edgeIds: string[]; wayIds: string[] } | null {
    const startNode = this.nodes.get(startId);
    const endNode = this.nodes.get(endId);
    if (!startNode || !endNode) return null;

    const open = new Set<string>([startId]);
    const cameFrom = new Map<string, { prev: string; edge: GraphEdge }>();
    const gScore = new Map<string, number>([[startId, 0]]);
    const fScore = new Map<string, number>([
      [startId, this.haversineDistance(startNode.lat, startNode.lng, endNode.lat, endNode.lng)],
    ]);

    while (open.size > 0) {
      let current = '';
      let lowestF = Infinity;
      for (const id of open) {
        const f = fScore.get(id) ?? Infinity;
        if (f < lowestF) {
          lowestF = f;
          current = id;
        }
      }

      if (current === endId) {
        const pathIds: string[] = [current];
        const edgeIds: string[] = [];
        const wayIdsSet = new Set<string>();
        let curr = current;
        while (cameFrom.has(curr)) {
          const step = cameFrom.get(curr)!;
          if (step.edge.segId) edgeIds.push(step.edge.segId);
          if (step.edge.wayId) wayIdsSet.add(step.edge.wayId);
          curr = step.prev;
          pathIds.unshift(curr);
        }
        return {
          pathIds,
          distanceM: gScore.get(endId) ?? 0,
          edgeIds,
          wayIds: Array.from(wayIdsSet),
        };
      }

      open.delete(current);
      const currNode = this.nodes.get(current);
      if (!currNode) continue;

      for (const edge of currNode.neighbors) {
        if (mode === 'drive' && !edge.isVeh) continue;
        if (mode === 'walking' && !edge.isFoot) continue;
        if (!ignoreBlocks && this.isEdgeBlocked(edge)) continue;

        const tentativeG = (gScore.get(current) ?? Infinity) + edge.weight;
        if (tentativeG < (gScore.get(edge.to) ?? Infinity)) {
          cameFrom.set(edge.to, { prev: current, edge });
          gScore.set(edge.to, tentativeG);
          const n = this.nodes.get(edge.to);
          const h = n ? this.haversineDistance(n.lat, n.lng, endNode.lat, endNode.lng) : 0;
          fScore.set(edge.to, tentativeG + h);
          open.add(edge.to);
        }
      }
    }

    return null;
  }

  computeMultiStopRoute(waypoints: Array<{ name: string; coords: LatLng }>, mode: RouteMode): ComputedRoute | null {
    if (!this.initialized || waypoints.length < 2) return null;

    const fullPath: LatLng[] = [];
    const allEdgeIds: string[] = [];
    const allWayIds = new Set<string>();
    const steps: RouteStep[] = [
      { instruction: `Start at ${waypoints[0].name}`, distanceM: 0, icon: 'start' },
    ];
    let totalDistance = 0;
    let isDetour = false;

    for (let i = 0; i < waypoints.length - 1; i++) {
      const from = waypoints[i];
      const to = waypoints[i + 1];
      const startNode = this.findNearestNode(from.coords, mode);
      const endNode = this.findNearestNode(to.coords, mode);

      if (!startNode || !endNode) {
        const directDist = this.haversineDistance(from.coords[0], from.coords[1], to.coords[0], to.coords[1]);
        fullPath.push(from.coords, to.coords);
        totalDistance += directDist;
        continue;
      }

      let leg = this.runAStar(startNode.id, endNode.id, mode, false);
      if (!leg) {
        // Retry ignoring closures only to detect closure detour gracefully
        leg = this.runAStar(startNode.id, endNode.id, mode, true);
        if (!leg) return null;
      } else if (this.blockedSegmentIds.size > 0 || this.blockedWayIds.size > 0) {
        const normalLeg = this.runAStar(startNode.id, endNode.id, mode, true);
        if (normalLeg && leg.distanceM > normalLeg.distanceM + 20) {
          isDetour = true;
        }
      }

      const legCoords: LatLng[] = leg.pathIds
        .map((id) => this.nodes.get(id))
        .filter((n): n is GraphNode => Boolean(n))
        .map((n) => [n.lat, n.lng]);

      if (i === 0) fullPath.push(from.coords);
      fullPath.push(...legCoords);
      if (i === waypoints.length - 2) fullPath.push(to.coords);

      totalDistance += leg.distanceM;
      allEdgeIds.push(...leg.edgeIds);
      leg.wayIds.forEach((w) => allWayIds.add(w));

      const verb = mode === 'drive' ? 'Take campus kart road' : 'Walk along campus path';
      steps.push({
        instruction: `${verb} toward ${to.name}`,
        distanceM: Math.round(leg.distanceM),
        icon: mode === 'drive' ? 'drive' : 'walk',
      });
      if (i < waypoints.length - 2) {
        steps.push({
          instruction: `Stop at ${to.name}`,
          distanceM: 0,
          icon: 'stop',
        });
      }
    }

    steps.push({
      instruction: `Arrive at ${waypoints[waypoints.length - 1].name}`,
      distanceM: 0,
      icon: 'arrive',
    });

    const speedMPerMin = mode === 'drive' ? 240 : 78; // ~14.4 km/h kart, ~4.7 km/h walk
    const durationMin = Math.max(1, Math.round(totalDistance / speedMPerMin));

    return {
      path: fullPath,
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
