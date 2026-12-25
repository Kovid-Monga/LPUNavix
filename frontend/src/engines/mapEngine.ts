import maplibregl from 'maplibre-gl';
import type { CampusGroup, CampusLocation, ComputedRoute, LatLng, LayerMode, RoadBlock, ThemeMode } from '@/types/campus';
import { getAllCampusLocations, getCampusCenter, getLocationCoords } from '@/services/campusData';

function isPointInPolygon(point: LatLng, vs: LatLng[]): boolean {
  if (!Array.isArray(vs) || vs.length === 0) return true;
  const x = point[0];
  const y = point[1];
  let inside = false;
  for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
    const xi = vs[i][0];
    const yi = vs[i][1];
    const xj = vs[j][0];
    const yj = vs[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
import { CampusRoadGraph } from '@/engines/roadGraph';

/**
 * Exact same visual theme configuration as legacy js/map.js CAMPUS_STYLE_CONFIG.
 * Roads, footpaths, brick seams, curbs, boundary, and outside dimming render identically.
 */
export const CAMPUS_STYLE_CONFIG = {
  roadCore: '#222d3d',
  roadOpacity: 0.95,
  roadCasing: '#ffffff',
  roadCasingOpacity: 0.65,
  showRoadDivider: true,
  roadDivider: '#ffffff',
  roadArrow: 'rgba(255, 255, 255, 0.9)',

  footpathCore: '#dfd7cc',
  footpathOpacity: 0.94,
  footpathBrickSeam: '#37332fff',
  footpathBrickSeamOpacity: 0.80,
  footpathCasing: '#4a3f33',
  footpathCasingOpacity: 0.60,

  boundaryLine: '#c5ffc1ff',
  boundaryOpacity: 0.95,
  outsideDimMask: '#020617',
  outsideDimOpacity: 0.35,
};

type GeoJsonCollection = {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    id?: string | number;
    properties?: Record<string, unknown>;
    geometry: { type: string; coordinates: any };
  }>;
};

export interface MapEngineCallbacks {
  onSelectLocation?: (loc: CampusLocation) => void;
  onSelectGroup?: (group: CampusGroup) => void;
  onBearingChange?: (bearing: number) => void;
  onMapBackgroundClick?: () => void;
  onNetworkFeatureClick?: (event: maplibregl.MapLayerMouseEvent, featureType: string) => boolean;
  onHazardClick?: (blockId: string) => void;
  onGraphReady?: (graph: CampusRoadGraph) => void;
  onUserLocation?: (coords: LatLng, accuracy: number) => void;
}

const EMPTY_FC: GeoJsonCollection = { type: 'FeatureCollection', features: [] };

const CATEGORY_SVG: Record<string, string> = {
  academics: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
  food: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M18 8h1a4 4 0 0 1 0 8h-1M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/></svg>',
  hostels: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  healthcare: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 5v14M5 12h14"/></svg>',
  sports: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="9"/></svg>',
  library: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  gates: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16"/></svg>',
  auditorium: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.5 5.5 21l2-7.5L2 9h7z"/></svg>',
  offices: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 9h6M9 13h6"/></svg>',
  shop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/></svg>',
  default: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="10" r="3"/><path d="M12 2a8 8 0 0 0-8 8c0 5.25 8 12 8 12s8-6.75 8-12a8 8 0 0 0-8-8z"/></svg>',
};

function getCategoryClass(category?: string): string {
  const c = (category || 'others').toLowerCase().replace(/[^a-z0-9-]/g, '');
  return c || 'others';
}

function getCategorySvg(category?: string): string {
  const c = (category || '').toLowerCase();
  if (CATEGORY_SVG[c]) return CATEGORY_SVG[c];
  if (c.includes('academic')) return CATEGORY_SVG.academics;
  if (c.includes('food') || c.includes('dining')) return CATEGORY_SVG.food;
  if (c.includes('hostel')) return CATEGORY_SVG.hostels;
  if (c.includes('health') || c.includes('med')) return CATEGORY_SVG.healthcare;
  if (c.includes('sport')) return CATEGORY_SVG.sports;
  if (c.includes('lib')) return CATEGORY_SVG.library;
  if (c.includes('gate')) return CATEGORY_SVG.gates;
  if (c.includes('audi')) return CATEGORY_SVG.auditorium;
  if (c.includes('office') || c.includes('admin')) return CATEGORY_SVG.offices;
  if (c.includes('shop') || c.includes('tuck')) return CATEGORY_SVG.shop;
  return CATEGORY_SVG.default;
}

export class CampusMapEngine {
  map: maplibregl.Map | null = null;
  roadGraph = new CampusRoadGraph();
  currentUserCoords: LatLng | null = null;
  currentUserAccuracy = 15;
  currentLayerMode: LayerMode = 'satellite';
  currentTheme: ThemeMode = 'light';
  defaultZoom = 15.7;
  defaultPitch = 45;
  defaultBearing = -15;
  mapReady = false;

  private callbacks: MapEngineCallbacks;
  private markers: maplibregl.Marker[] = [];
  private routeMarkers: maplibregl.Marker[] = [];
  private userMarker: maplibregl.Marker | null = null;
  private locationWatchId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private geoJsonData: Record<string, GeoJsonCollection> = {};
  private selectedLocationId: string | null = null;
  private revealedIds = new Set<string>();
  private filterCategory = 'all';
  private pendingBlocks: RoadBlock[] = [];
  private pendingRoute: { route: ComputedRoute; originName: string; destName: string; stops: Array<{ name: string; coords: LatLng }> } | null = null;
  private justClickedMarker = false;
  private lastMarkerClickTime = 0;
  private onWindowResize = () => this.map?.resize();
  private onWindowMouseMove: ((e: MouseEvent) => void) | null = null;
  private onWindowMouseUp: (() => void) | null = null;
  private markerRenderRaf: number | null = null;
  private dashAnimFrame: number | null = null;
  private hasActiveRoutePreview = false;
  private currentConnectors: LatLng[][] = [];

  constructor(callbacks: MapEngineCallbacks = {}) {
    this.callbacks = callbacks;
  }

  init(container: HTMLElement) {
    const center = getCampusCenter();
    const isMobile = window.innerWidth <= 768;

    this.map = new maplibregl.Map({
      container,
      style: { version: 8, sources: {}, layers: [] },
      center: [center[1], center[0]],
      zoom: this.defaultZoom,
      pitch: this.defaultPitch,
      bearing: this.defaultBearing,
      maxZoom: 20,
      attributionControl: { compact: true },
      cooperativeGestures: false,
      renderWorldCopies: false,
      minPitch: 0,
      maxPitch: 85,
      dragRotate: true,
      touchPitch: true,
      touchZoomRotate: true,
      pitchWithRotate: true,
    });
    this.map.boxZoom.disable();

    this.map.on('load', async () => {
      try {
        await this.loadGeoJsonAssets();
        this.addBaseMapSources();
        this.addCampusMapLayers();
        this.addHazardLayers();
        this.mapReady = true;

        this.setBaseLayer(this.currentLayerMode);
        this.renderCampusBoundaryMask();
        this.setupRotationHandlers();
        this.startLocationTracking();
        this.renderLocationMarkers();

        if (this.pendingBlocks.length > 0) {
          this.updateHazardBlocks(this.pendingBlocks);
        }
        if (this.pendingRoute) {
          const p = this.pendingRoute;
          this.pendingRoute = null;
          this.drawRoute(p.route, p.originName, p.destName, p.stops);
        }

        const bounds = this.getBoundaryBounds();
        this.map?.fitBounds(bounds, {
          padding: {
            top: isMobile ? 95 : 70,
            right: isMobile ? 10 : 70,
            bottom: isMobile ? 85 : 70,
            left: isMobile ? 95 : 70,
          },
          maxZoom: this.defaultZoom,
          pitch: this.defaultPitch,
          bearing: this.defaultBearing,
          duration: 0,
        });
        this.map?.setZoom(this.defaultZoom);
      } catch (err) {
        console.error('[CampusMapEngine] Map init failed:', err);
      }
    });

    this.map.on('zoomend', () => this.scheduleMarkerRender());
    this.map.on('moveend', () => this.scheduleMarkerRender());
    this.map.on('rotate', () => {
      // Update compass dial directly in DOM (zero React re-renders — matches js/map.js!)
      const dial = document.querySelector('#ctrl-compass .compass-dial') as HTMLElement | null;
      if (dial && this.map) {
        dial.style.transform = `rotate(${-this.map.getBearing()}deg)`;
      }
    });

    this.map.on('click', (e) => {
      if (this.justClickedMarker || Date.now() - this.lastMarkerClickTime < 400) return;
      const target = e.originalEvent?.target as HTMLElement | null;
      if (target?.closest?.('.custom-campus-pin, .custom-campus-cluster, .campus-pin-wrapper, .maplibregl-marker')) {
        return;
      }
      this.callbacks.onMapBackgroundClick?.();
    });

    this.resizeObserver = new ResizeObserver(() => {
      requestAnimationFrame(() => this.map?.resize());
    });
    this.resizeObserver.observe(container);
    window.addEventListener('resize', this.onWindowResize);
    window.addEventListener('orientationchange', this.onWindowResize);
  }

  private async loadGeoJsonAssets() {
    const load = async (file: string): Promise<GeoJsonCollection> => {
      try {
        const res = await fetch(`/geoJson/${file}`, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      } catch (err) {
        console.warn(`[CampusMapEngine] Failed to load geoJson/${file}`, err);
        return EMPTY_FC;
      }
    };

    const [roads, footpaths, boundary, campusData, footpathAreas, footpathCasings] = await Promise.all([
      load('roads.geojson'),
      load('footpath.geojson'),
      load('boundry.geojson'),
      load('campus_data.geojson'),
      load('footpath_areas.geojson'),
      load('footpath_casings.geojson'),
    ]);

    this.geoJsonData = {
      roads,
      footpaths,
      boundary,
      campusData,
      footpathAreas,
      footpathCasings,
      footpathLines: EMPTY_FC,
      footpathBricks: this.buildFootpathBrickSeams(footpaths),
      roadDividers: this.buildRoadDividers(roads),
    };

    // Sync coordinates from campus_data.geojson ONCE on load (not on every zoom/pan!)
    const campusFeatures = campusData?.features;
    if (Array.isArray(campusFeatures)) {
      const geoCoordsMap = new Map<string, LatLng>();
      for (const f of campusFeatures) {
        const id = String(f.id ?? f.properties?.id ?? '');
        const coords = f.geometry?.coordinates;
        if (id && f.geometry?.type === 'Point' && Array.isArray(coords) && coords.length >= 2) {
          geoCoordsMap.set(id, [coords[1], coords[0]]);
        }
      }
      for (const loc of getAllCampusLocations()) {
        if (loc.id && geoCoordsMap.has(loc.id)) {
          const [glat, glng] = geoCoordsMap.get(loc.id)!;
          loc.lat = glat;
          loc.lng = glng;
        }
      }
    }

    this.roadGraph.buildFromGeoJson(roads, footpaths);
    this.callbacks.onGraphReady?.(this.roadGraph);
  }

  private buildRoadDividers(roadsCollection: GeoJsonCollection): GeoJsonCollection {
    const features: GeoJsonCollection['features'] = [];
    const metresPerDegree = 111320;
    const dashLength = 4.8;
    const gapLength = 3.6;
    const cycle = dashLength + gapLength;

    for (const feature of roadsCollection.features || []) {
      if (feature.geometry?.type !== 'LineString') continue;
      const coords = feature.geometry.coordinates as number[][];
      if (!Array.isArray(coords) || coords.length < 2) continue;

      const cosLat = Math.cos((coords[0][1] * Math.PI) / 180);
      if (!Number.isFinite(cosLat) || Math.abs(cosLat) < 1e-5) continue;

      const segDists: number[] = [];
      const cumDists = [0];
      let total = 0;
      for (let i = 0; i < coords.length - 1; i++) {
        const dx = (coords[i + 1][0] - coords[i][0]) * metresPerDegree * cosLat;
        const dy = (coords[i + 1][1] - coords[i][1]) * metresPerDegree;
        const d = Math.hypot(dx, dy);
        segDists.push(d);
        total += d;
        cumDists.push(total);
      }
      if (total < 7.0) continue;

      const getPointAt = (dist: number): number[] => {
        if (dist <= 0) return coords[0];
        if (dist >= total) return coords[coords.length - 1];
        for (let i = 0; i < segDists.length; i++) {
          if (segDists[i] <= 1e-6) continue;
          if (dist >= cumDists[i] && dist <= cumDists[i + 1]) {
            const t = (dist - cumDists[i]) / segDists[i];
            return [
              Number((coords[i][0] + t * (coords[i + 1][0] - coords[i][0])).toFixed(7)),
              Number((coords[i][1] + t * (coords[i + 1][1] - coords[i][1])).toFixed(7)),
            ];
          }
        }
        return coords[coords.length - 1];
      };

      const startOffset = Math.min(gapLength * 0.75, total * 0.1);
      const endOffset = total - startOffset;
      for (let d = startOffset; d + 1.2 < endOffset; d += cycle) {
        const dashEnd = Math.min(d + dashLength, endOffset);
        if (dashEnd - d < 1.2) break;
        const dashCoords: number[][] = [getPointAt(d)];
        for (let i = 1; i < coords.length - 1; i++) {
          if (cumDists[i] > d + 0.2 && cumDists[i] < dashEnd - 0.2) dashCoords.push(coords[i]);
        }
        dashCoords.push(getPointAt(dashEnd));
        features.push({
          type: 'Feature',
          properties: { roadId: feature.id ?? feature.properties?.id ?? '' },
          geometry: { type: 'LineString', coordinates: dashCoords },
        });
      }
    }
    return { type: 'FeatureCollection', features };
  }

  private buildFootpathBrickSeams(footpathCollection: GeoJsonCollection): GeoJsonCollection {
    const features: GeoJsonCollection['features'] = [];
    if (!footpathCollection || !Array.isArray(footpathCollection.features)) {
      return { type: 'FeatureCollection', features };
    }

    const metresPerDegree = 111320;
    const courseLength = 1.6;
    const halfWidth = 2.15;
    const numBricksAcross = 3;

    // Precalculate junction hubs across the footpath network (fuzzy clustering within 6.5m)
    const endpoints: Array<{ idx: number; coord: number[] }> = [];
    footpathCollection.features.forEach((f, idx) => {
      const c = f.geometry?.coordinates;
      if (!Array.isArray(c) || c.length < 2) return;
      endpoints.push({ idx, coord: c[0] });
      endpoints.push({ idx, coord: c[c.length - 1] });
    });

    const distM = (c1: number[], c2: number[], cosLat: number) => {
      const dx = (c1[0] - c2[0]) * metresPerDegree * cosLat;
      const dy = (c1[1] - c2[1]) * metresPerDegree;
      return Math.hypot(dx, dy);
    };

    const junctionHubs: number[][] = [];
    const visited = new Set<number>();
    for (let i = 0; i < endpoints.length; i++) {
      if (visited.has(i)) continue;
      const group = [endpoints[i]];
      visited.add(i);
      const cosLat0 = Math.cos((endpoints[i].coord[1] * Math.PI) / 180);
      for (let j = i + 1; j < endpoints.length; j++) {
        if (distM(endpoints[i].coord, endpoints[j].coord, cosLat0) < 6.5) {
          group.push(endpoints[j]);
          visited.add(j);
        }
      }
      if (group.length > 1) {
        const sum = group.reduce((acc, p) => [acc[0] + p.coord[0], acc[1] + p.coord[1]], [0, 0]);
        junctionHubs.push([sum[0] / group.length, sum[1] / group.length]);
      }
    }

    footpathCollection.features.forEach((feature) => {
      const coords = feature.geometry?.coordinates as number[][] | undefined;
      if (!Array.isArray(coords) || coords.length < 2) return;

      const originLat = coords[0][1];
      const cosLat = Math.cos((originLat * Math.PI) / 180);
      if (!Number.isFinite(cosLat) || Math.abs(cosLat) < 1e-5) return;

      const pts = coords.map(([lng, lat]) => ({
        x: (lng - coords[0][0]) * metresPerDegree * cosLat,
        y: (lat - coords[0][1]) * metresPerDegree,
      }));

      const segLengths: number[] = [];
      const cumLengths: number[] = [0];
      let totalLen = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
        segLengths.push(len);
        totalLen += len;
        cumLengths.push(totalLen);
      }

      if (totalLen < 2.0) return;

      const isStartJunction = junctionHubs.some((jh) => distM(coords[0], jh, cosLat) < 6.5);
      const isEndJunction = junctionHubs.some((jh) => distM(coords[coords.length - 1], jh, cosLat) < 6.5);

      const startOffset = isStartJunction ? Math.min(3.2, totalLen * 0.4) : 0.8;
      const endOffset = isEndJunction ? totalLen - Math.min(3.2, totalLen * 0.4) : totalLen - 0.8;

      if (endOffset <= startOffset + 0.8) return;

      const getStateAt = (dRaw: number) => {
        const d = Math.max(0, Math.min(totalLen, dRaw));
        let segIdx = segLengths.length - 1;
        for (let i = 0; i < segLengths.length; i++) {
          if (d <= cumLengths[i + 1] || i === segLengths.length - 1) {
            segIdx = i;
            break;
          }
        }
        const segLen = Math.max(1e-6, segLengths[segIdx]);
        const t = (d - cumLengths[segIdx]) / segLen;
        const p1 = pts[segIdx];
        const p2 = pts[segIdx + 1];

        const x = p1.x + t * (p2.x - p1.x);
        const y = p1.y + t * (p2.y - p1.y);
        const tx = (p2.x - p1.x) / segLen;
        const ty = (p2.y - p1.y) / segLen;
        return { x, y, nx: -ty, ny: tx };
      };

      const toLngLat = (x: number, y: number): [number, number] => [
        Number((coords[0][0] + x / (metresPerDegree * cosLat)).toFixed(7)),
        Number((coords[0][1] + y / metresPerDegree).toFixed(7)),
      ];

      let courseIndex = 0;
      for (let d = startOffset; d <= endOffset; d += courseLength) {
        const state = getStateAt(d);

        // 1. Transverse joint
        features.push({
          type: 'Feature',
          properties: { type: 'course' },
          geometry: {
            type: 'LineString',
            coordinates: [
              toLngLat(state.x + state.nx * halfWidth, state.y + state.ny * halfWidth),
              toLngLat(state.x - state.nx * halfWidth, state.y - state.ny * halfWidth),
            ],
          },
        });

        // 2. Longitudinal joints: running-bond stagger between courses
        const nextD = Math.min(endOffset, d + courseLength);
        if (nextD - d > 0.4) {
          const nextState = getStateAt(nextD);
          const offsetFraction = courseIndex % 2 === 0 ? 0 : 0.5;
          for (let b = 1; b < numBricksAcross; b++) {
            const u = -halfWidth + ((b + offsetFraction) / numBricksAcross) * (2 * halfWidth);
            if (u > -halfWidth + 0.25 && u < halfWidth - 0.25) {
              features.push({
                type: 'Feature',
                properties: { type: 'head' },
                geometry: {
                  type: 'LineString',
                  coordinates: [
                    toLngLat(state.x + state.nx * u, state.y + state.ny * u),
                    toLngLat(nextState.x + nextState.nx * u, nextState.y + nextState.ny * u),
                  ],
                },
              });
            }
          }
        }
        courseIndex++;
      }
    });

    return { type: 'FeatureCollection', features };
  }

  private addBaseMapSources() {
    if (!this.map) return;
    const sources: Record<LayerMode, maplibregl.RasterSourceSpecification> = {
      street: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        attribution: '© OpenStreetMap contributors',
        maxzoom: 19,
      },
      satellite: {
        type: 'raster',
        tiles: ['https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}'],
        tileSize: 256,
        attribution: '© Google',
        maxzoom: 20,
      },
      carto: {
        type: 'raster',
        tiles: ['https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png'],
        tileSize: 256,
        attribution: '© OpenStreetMap © CARTO',
        maxzoom: 19,
      },
    };

    (Object.entries(sources) as Array<[LayerMode, maplibregl.RasterSourceSpecification]>).forEach(([id, src]) => {
      this.map!.addSource(`basemap-${id}`, src);
      this.map!.addLayer({
        id: `basemap-${id}`,
        type: 'raster',
        source: `basemap-${id}`,
        layout: { visibility: 'none' },
        paint: { 'raster-fade-duration': 0 },
      });
    });
  }

  private addCampusMapLayers() {
    if (!this.map) return;
    const m = this.map;

    m.addSource('campus-boundary', { type: 'geojson', data: this.geoJsonData.boundary as any });
    m.addSource('campus-roads', { type: 'geojson', data: this.geoJsonData.roads as any, lineMetrics: true });
    m.addSource('campus-road-dividers', { type: 'geojson', data: this.geoJsonData.roadDividers as any });
    m.addSource('campus-footpath-areas', { type: 'geojson', data: this.geoJsonData.footpathAreas as any });
    m.addSource('campus-footpath-casings', { type: 'geojson', data: this.geoJsonData.footpathCasings as any });
    m.addSource('campus-footpath-lines', { type: 'geojson', data: this.geoJsonData.footpathLines as any, lineMetrics: true });
    m.addSource('campus-footpath-bricks', { type: 'geojson', data: this.geoJsonData.footpathBricks as any });

    m.addLayer({ id: 'campus-boundary-fill', type: 'fill', source: 'campus-boundary', paint: { 'fill-color': '#020617', 'fill-opacity': 0 } });
    m.addLayer({
      id: 'campus-boundary-line',
      type: 'line',
      source: 'campus-boundary',
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': CAMPUS_STYLE_CONFIG.boundaryLine,
        'line-width': 3.5,
        'line-opacity': CAMPUS_STYLE_CONFIG.boundaryOpacity,
      },
    });

    m.addLayer({
      id: 'footpath-area-fill',
      type: 'fill',
      source: 'campus-footpath-areas',
      paint: {
        'fill-color': CAMPUS_STYLE_CONFIG.footpathCore,
        'fill-opacity': CAMPUS_STYLE_CONFIG.footpathOpacity,
      },
    });
    m.addLayer({
      id: 'footpath-brick-seams',
      type: 'line',
      source: 'campus-footpath-bricks',
      minzoom: 10.5,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': CAMPUS_STYLE_CONFIG.footpathBrickSeam,
        'line-opacity': CAMPUS_STYLE_CONFIG.footpathBrickSeamOpacity,
        'line-width': ['interpolate', ['linear'], ['zoom'], 16.0, 0.1, 18, 0.3, 20, 0.5],
      },
    });
    m.addLayer({
      id: 'footpath-area-casing',
      type: 'line',
      source: 'campus-footpath-casings',
      minzoom: 10.5,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': CAMPUS_STYLE_CONFIG.footpathCasing,
        'line-opacity': CAMPUS_STYLE_CONFIG.footpathCasingOpacity,
        'line-width': 0.8,
      },
    });
    m.addLayer({
      id: 'footpath-line-casing',
      type: 'line',
      source: 'campus-footpath-lines',
      minzoom: 10.5,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': CAMPUS_STYLE_CONFIG.footpathCasing,
        'line-opacity': CAMPUS_STYLE_CONFIG.footpathCasingOpacity,
        'line-width': 1.0,
      },
    });
    m.addLayer({
      id: 'footpath-line-core',
      type: 'line',
      source: 'campus-footpath-lines',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': CAMPUS_STYLE_CONFIG.footpathCore,
        'line-opacity': CAMPUS_STYLE_CONFIG.footpathOpacity,
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1.5, 15, 2.5, 17, 4.0, 19, 5.5],
      },
    });

    // Roads intentionally sit on top of footpaths
    m.addLayer({
      id: 'road-casing',
      type: 'line',
      source: 'campus-roads',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': CAMPUS_STYLE_CONFIG.roadCasing,
        'line-opacity': CAMPUS_STYLE_CONFIG.roadCasingOpacity,
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 5.0, 15, 8.5, 17, 14.5, 18.5, 21.0, 20, 29.0],
      },
    });
    m.addLayer({
      id: 'road-core',
      type: 'line',
      source: 'campus-roads',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': CAMPUS_STYLE_CONFIG.roadCore,
        'line-opacity': CAMPUS_STYLE_CONFIG.roadOpacity,
        'line-width': ['interpolate', ['linear'], ['zoom'], 13, 3.0, 15, 5.8, 17, 11.0, 18.5, 16.5, 20, 23.5],
      },
    });

    if (CAMPUS_STYLE_CONFIG.showRoadDivider) {
      m.addLayer({
        id: 'road-divider',
        type: 'line',
        source: 'campus-road-dividers',
        minzoom: 10.5,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': CAMPUS_STYLE_CONFIG.roadDivider,
          'line-opacity': 0.95,
          'line-width': ['interpolate', ['linear'], ['zoom'], 15, 1.0, 17, 1.5, 18.5, 2.0, 20, 2.6],
        },
      });
    }

    this.addOneWayArrowImage();
    m.addLayer({
      id: 'road-oneway-arrows',
      type: 'symbol',
      source: 'campus-roads',
      minzoom: 17.5,
      filter: [
        'any',
        ['==', ['get', 'oneway'], 'yes'],
        ['==', ['get', 'oneway'], '1'],
        ['==', ['get', 'junction'], 'roundabout'],
      ],
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 260,
        'icon-image': 'lpu-oneway-arrow',
        'icon-size': 0.45,
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': false,
        'icon-ignore-placement': false,
      },
      paint: { 'icon-opacity': 0.85 },
    });

    // Exact original route layers from js/map.js (addRouteLayers)
    for (const id of [
      'route-main',
      'route-casing',
      'route-rim',
      'route-alternate',
      'route-closed',
      'route-connectors',
      'route-connector-dots',
      'route-moving-dots',
    ]) {
      m.addSource(id, { type: 'geojson', data: EMPTY_FC as any, lineMetrics: true });
    }

    m.addLayer({
      id: 'route-alternate-line',
      type: 'line',
      source: 'route-alternate',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#94a3b8',
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 3, 14, 4.5, 16, 6, 18, 8],
        'line-opacity': 0.75,
        'line-dasharray': [0, 2.8],
      },
    });
    m.addLayer({
      id: 'route-closed-line',
      type: 'line',
      source: 'route-closed',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ef4444',
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 3, 14, 4.5, 16, 6, 18, 8],
        'line-opacity': 0.9,
        'line-dasharray': [2, 2.6],
      },
    });
    m.addLayer({
      id: 'route-connector-dots',
      type: 'circle',
      source: 'route-connector-dots',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 1.4, 14, 1.6, 16, 1.8, 18, 2.2, 20, 2.8],
        'circle-color': '#ffffff',
        'circle-stroke-width': 0.6,
        'circle-stroke-color': 'rgba(15, 23, 42, 0.75)',
      },
    });
    m.addLayer({
      id: 'route-moving-dots',
      type: 'circle',
      source: 'route-moving-dots',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 2.4, 14, 3.4, 16, 4.8, 18, 6.4, 20, 8.0],
        'circle-color': '#2373f4',
        'circle-opacity': 0.95,
      },
    });

    m.on('zoomend', () => {
      if (this.currentConnectors.length > 0) this.renderConnectorDots();
    });

    const handleNetClick = (featureType: string) => (e: maplibregl.MapLayerMouseEvent) => {
      if (this.callbacks.onNetworkFeatureClick?.(e, featureType)) return;
      const f = e.features?.[0];
      const name = String(f?.properties?.name || featureType);
      new maplibregl.Popup({ closeButton: true, offset: 8 })
        .setLngLat(e.lngLat)
        .setHTML(`<div style="font-size:12px;font-weight:600;color:#0f172a;">${name}</div>`)
        .addTo(m);
    };

    m.on('click', 'road-core', handleNetClick('Road'));
    m.on('click', 'footpath-area-fill', handleNetClick('Footpath / Walkway'));
    m.on('click', 'footpath-line-core', handleNetClick('Footpath / Walkway'));
    for (const layerId of ['road-core', 'footpath-area-fill', 'footpath-line-core']) {
      m.on('mouseenter', layerId, () => { m.getCanvas().style.cursor = 'pointer'; });
      m.on('mouseleave', layerId, () => { m.getCanvas().style.cursor = ''; });
    }
  }

  private addHazardLayers() {
    if (!this.map) return;
    this.map.addSource('road-hazards', { type: 'geojson', data: EMPTY_FC as any });
    this.map.addLayer({
      id: 'road-hazards-line',
      type: 'line',
      source: 'road-hazards',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ef4444', 'line-width': 7, 'line-opacity': 0.92, 'line-dasharray': [2, 1.5] },
    });
    this.map.on('click', 'road-hazards-line', (e) => {
      const id = String(e.features?.[0]?.properties?.id || '');
      if (id) this.callbacks.onHazardClick?.(id);
    });
    this.map.on('mouseenter', 'road-hazards-line', () => {
      if (this.map) this.map.getCanvas().style.cursor = 'pointer';
    });
    this.map.on('mouseleave', 'road-hazards-line', () => {
      if (this.map) this.map.getCanvas().style.cursor = '';
    });
  }

  updateHazardBlocks(blocks: RoadBlock[]) {
    this.pendingBlocks = blocks;
    this.roadGraph.setBlockedRoads(blocks);
    if (!this.map || !this.mapReady) return;
    const src = this.map.getSource('road-hazards') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;

    const features = blocks
      .filter((b) => Array.isArray(b.coords) && b.coords.length >= 2)
      .map((b) => ({
        type: 'Feature' as const,
        properties: { id: b.id, name: b.name, reason: b.reason },
        geometry: {
          type: 'LineString' as const,
          coordinates: b.coords.map(([lat, lng]) => [lng, lat]),
        },
      }));
    src.setData({ type: 'FeatureCollection', features } as any);
  }

  private addOneWayArrowImage() {
    if (!this.map || this.map.hasImage('lpu-oneway-arrow')) return;
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(14, 12);
    ctx.lineTo(32, 24);
    ctx.lineTo(14, 36);
    ctx.stroke();
    const imgData = ctx.getImageData(0, 0, 48, 48);
    this.map.addImage('lpu-oneway-arrow', imgData);
  }

  private getBoundaryCoordinates(): LatLng[] {
    const feat = this.geoJsonData.boundary?.features?.[0];
    if (feat?.geometry?.type === 'Polygon' && Array.isArray(feat.geometry.coordinates?.[0])) {
      return (feat.geometry.coordinates[0] as number[][]).map(([lng, lat]) => [lat, lng]);
    }
    return window.LPU_BOUNDARY || [];
  }

  getBoundaryBounds(): [[number, number], [number, number]] {
    const coords = this.getBoundaryCoordinates();
    if (!coords.length) return [[75.697, 31.245], [75.71, 31.262]];
    const lngs = coords.map((p) => p[1]);
    const lats = coords.map((p) => p[0]);
    return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
  }

  private renderCampusBoundaryMask() {
    if (!this.map) return;
    const coords = this.getBoundaryCoordinates();
    if (coords.length < 3) return;
    const ring = coords.map(([lat, lng]) => [lng, lat]);
    const world = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
    if (!this.map.getSource('outside-dim-mask')) {
      this.map.addSource('outside-dim-mask', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: { type: 'Polygon', coordinates: [world, ring] },
        },
      });
      this.map.addLayer(
        {
          id: 'outside-dim-mask-layer',
          type: 'fill',
          source: 'outside-dim-mask',
          paint: {
            'fill-color': CAMPUS_STYLE_CONFIG.outsideDimMask,
            'fill-opacity': CAMPUS_STYLE_CONFIG.outsideDimOpacity,
          },
        },
        'campus-boundary-line',
      );
    }
  }

  private setupRotationHandlers() {
    if (!this.map) return;
    const canvas = this.map.getCanvas();
    let rotating = false;
    let startX = 0;
    let startY = 0;
    let startBearing = 0;
    let startPitch = 0;

    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
        rotating = true;
        startX = e.clientX;
        startY = e.clientY;
        startBearing = this.map!.getBearing();
        startPitch = this.map!.getPitch();
        e.preventDefault();
      }
    });
    this.onWindowMouseMove = (e: MouseEvent) => {
      if (!rotating || !this.map) return;
      this.map.setBearing(startBearing + (e.clientX - startX) * 0.45);
      this.map.setPitch(Math.max(0, Math.min(85, startPitch - (e.clientY - startY) * 0.35)));
    };
    this.onWindowMouseUp = () => {
      rotating = false;
    };
    window.addEventListener('mousemove', this.onWindowMouseMove);
    window.addEventListener('mouseup', this.onWindowMouseUp);
  }

  private startLocationTracking() {
    if (!navigator.geolocation || !this.map) return;
    this.locationWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        const coords: LatLng = [pos.coords.latitude, pos.coords.longitude];
        this.currentUserCoords = coords;
        this.currentUserAccuracy = pos.coords.accuracy || 15;
        this.callbacks.onUserLocation?.(coords, this.currentUserAccuracy);
        this.updateUserLocationMarker(coords);
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 },
    );
  }

  private updateUserLocationMarker(coords: LatLng) {
    if (!this.map) return;
    if (!this.userMarker) {
      const el = document.createElement('div');
      el.className = 'user-location-marker';
      el.innerHTML = '<div class="user-location-pulse"></div><div class="user-location-dot"></div>';
      this.userMarker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([coords[1], coords[0]])
        .addTo(this.map);
    } else {
      this.userMarker.setLngLat([coords[1], coords[0]]);
    }
  }

  setBaseLayer(mode: LayerMode) {
    this.currentLayerMode = mode;
    if (!this.map || !this.mapReady) return;
    (['satellite', 'street', 'carto'] as LayerMode[]).forEach((m) => {
      const id = `basemap-${m}`;
      if (this.map!.getLayer(id)) {
        this.map!.setLayoutProperty(id, 'visibility', m === mode ? 'visible' : 'none');
      }
    });
  }

  setTheme(theme: ThemeMode) {
    this.currentTheme = theme;
    if (!this.map || !this.mapReady) return;
    this.map.setPaintProperty(
      'outside-dim-mask-layer',
      'fill-opacity',
      theme === 'dark' ? 0.55 : CAMPUS_STYLE_CONFIG.outsideDimOpacity,
    );
  }

  setPathVisibility(type: 'roads' | 'footpaths' | 'boundary', visible: boolean) {
    if (!this.map || !this.mapReady) return;
    const vis = visible ? 'visible' : 'none';
    const mapIds: Record<typeof type, string[]> = {
      roads: ['road-casing', 'road-core', 'road-divider', 'road-oneway-arrows'],
      footpaths: ['footpath-area-fill', 'footpath-brick-seams', 'footpath-area-casing', 'footpath-line-casing', 'footpath-line-core'],
      boundary: ['campus-boundary-line', 'outside-dim-mask-layer'],
    };
    for (const id of mapIds[type]) {
      if (this.map.getLayer(id)) this.map.setLayoutProperty(id, 'visibility', vis);
    }
  }

  setFilterCategory(category: string) {
    this.filterCategory = category;
    this.renderLocationMarkers();
  }

  setSelectedLocation(id: string | null) {
    this.selectedLocationId = id;
    if (id) this.revealedIds.add(id);
    this.renderLocationMarkers();
  }

  clearRevealed() {
    this.selectedLocationId = null;
    this.revealedIds.clear();
    this.renderLocationMarkers();
  }

  private scheduleMarkerRender() {
    if (this.markerRenderRaf !== null) return;
    this.markerRenderRaf = requestAnimationFrame(() => {
      this.markerRenderRaf = null;
      this.renderLocationMarkers();
    });
  }

  private updateMarkerLabelVisibility() {
    if (!this.map) return;
    const showLabels = this.map.getZoom() >= 15.0;
    const container = this.map.getContainer();
    if (container) {
      container.classList.toggle('show-poi-labels', showLabels);
      container.classList.toggle('hide-poi-labels', !showLabels);
    }
  }

  renderLocationMarkers() {
    if (!this.map || !this.mapReady) return;
    for (const m of this.markers) m.remove();
    this.markers = [];

    const zoom = this.map.getZoom();
    const bounds = this.map.getBounds();
    const boundaryCoords = this.getBoundaryCoordinates();
    const allLocations = getAllCampusLocations();

    const filteredLocs = allLocations.filter((loc) => {
      const c = getLocationCoords(loc);
      if (!c) return false;
      const isInCampus = boundaryCoords.length ? isPointInPolygon(c, boundaryCoords) : true;
      if (!isInCampus) return false;
      const isRev = this.revealedIds.has(loc.id) || this.selectedLocationId === loc.id;
      if (loc.visibleFromZoom) {
        const zoomThreshold = loc.id?.startsWith('tuck-shop-') ? 17.0 : Math.min(loc.visibleFromZoom, 18.5);
        const inBounds = bounds ? bounds.getWest() <= c[1] && c[1] <= bounds.getEast() && bounds.getSouth() <= c[0] && c[0] <= bounds.getNorth() : true;
        if (!isRev && (zoom < zoomThreshold || !inBounds)) return false;
      }
      if (this.filterCategory !== 'all' && (loc.category || '').toLowerCase() !== this.filterCategory.toLowerCase()) {
        return false;
      }
      return true;
    });

    // Exact 3-level zoom clustering from js/map.js
    const isCloseZoom = zoom >= 17.0;
    const isMediumZoom = zoom >= 15.6 && zoom < 17.0;
    const isCentralZoneMember = (loc: CampusLocation) =>
      (loc.groupId === 'cse-dept' && !loc.visibleFromZoom) ||
      loc.id === 'central-library' ||
      loc.id === 'shanti-devi-mittal-auditorium';
    const isResidentialMember = (loc: CampusLocation) =>
      loc.groupId === 'residential-area' || loc.groupId === 'girls-residential-area' || loc.category === 'hostels';

    const cseLocs = filteredLocs.filter(isCentralZoneMember);
    const resLocs = filteredLocs.filter(isResidentialMember);
    const otherLocs = filteredLocs.filter((l) => !isCentralZoneMember(l) && !isResidentialMember(l));

    type RenderItem = {
      isCluster: boolean;
      coord: LatLng;
      title: string;
      fullTitle?: string;
      count?: number;
      category: string;
      priority: number;
      loc?: CampusLocation;
      bounds?: [[number, number], [number, number]];
    };

    const items: RenderItem[] = [];
    const getBoundsFor = (pts: LatLng[]): [[number, number], [number, number]] => {
      const lats = pts.map((p) => p[0]);
      const lngs = pts.map((p) => p[1]);
      return [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]];
    };

    if (!isCloseZoom && cseLocs.length > 0) {
      const revealedCse = cseLocs.filter((l) => this.revealedIds.has(l.id) || l.id === this.selectedLocationId);
      const unrevealedCse = cseLocs.filter((l) => !this.revealedIds.has(l.id) && l.id !== this.selectedLocationId);
      revealedCse.forEach((loc) => items.push({ isCluster: false, coord: getLocationCoords(loc)!, title: loc.name, category: loc.category || 'academics', priority: 100, loc }));
      if (unrevealedCse.length > 0) {
        if (isMediumZoom && zoom >= 16.3) {
          const north = unrevealedCse.filter((l) => ['block-25', 'block-26', 'block-27', 'block-28'].includes(l.id));
          const south = unrevealedCse.filter((l) => !['block-25', 'block-26', 'block-27', 'block-28'].includes(l.id));
          if (north.length > 0) items.push({ isCluster: true, coord: [31.25263, 75.7031], title: 'Blocks 25–28 (CSE)', fullTitle: 'School of CSE (Blocks 25 to 28)', count: north.length, category: 'academics', priority: 45, bounds: getBoundsFor(north.map((l) => getLocationCoords(l)!)) });
          if (south.length > 0) items.push({ isCluster: true, coord: [31.25193, 75.70435], title: 'Blocks 31–38 (CSE & Library)', fullTitle: 'School of CSE, Central Library & Auditorium (Blocks 31 to 38)', count: south.length, category: 'academics', priority: 45, bounds: getBoundsFor(south.map((l) => getLocationCoords(l)!)) });
        } else {
          items.push({ isCluster: true, coord: [31.25227, 75.7039], title: 'CSE Blocks', fullTitle: 'School of Computer Science & Engineering, Central Library & Auditorium', count: unrevealedCse.length, category: 'academics', priority: 45, bounds: getBoundsFor(unrevealedCse.map((l) => getLocationCoords(l)!)) });
        }
      }
    } else {
      cseLocs.forEach((loc) => {
        const isSel = loc.id === this.selectedLocationId || this.revealedIds.has(loc.id);
        const pri = isSel ? 100 : loc.id === 'central-library' || loc.id === 'shanti-devi-mittal-auditorium' ? 60 : 25;
        items.push({ isCluster: false, coord: getLocationCoords(loc)!, title: loc.name, category: loc.category || 'academics', priority: pri, loc });
      });
    }

    if (!isCloseZoom && this.filterCategory === 'all' && resLocs.length > 0) {
      const revealedRes = resLocs.filter((l) => this.revealedIds.has(l.id) || l.id === this.selectedLocationId);
      const unrevealedRes = resLocs.filter((l) => !this.revealedIds.has(l.id) && l.id !== this.selectedLocationId);
      revealedRes.forEach((loc) => items.push({ isCluster: false, coord: getLocationCoords(loc)!, title: loc.name, category: loc.category || 'hostels', priority: 100, loc }));
      if (unrevealedRes.length > 0) {
        const girls = unrevealedRes.filter((l) => l.groupId === 'girls-residential-area' || l.id.startsWith('gh-') || l.id.startsWith('gs-'));
        const boys = unrevealedRes.filter((l) => !girls.includes(l));
        if (boys.length > 0) items.push({ isCluster: true, coord: [31.249742, 75.703481], title: 'Boys Hostels & Studios', fullTitle: 'Campus Residential Area (Boys Hostels, Studios & Apartments)', count: boys.length, category: 'hostels', priority: 45, bounds: getBoundsFor(boys.map((l) => getLocationCoords(l)!)) });
        if (girls.length > 0) items.push({ isCluster: true, coord: [31.2568, 75.7049], title: 'Girls Hostels & Studios', fullTitle: 'Girls Residential Area (GH Hostels & GS Studios)', count: girls.length, category: 'hostels', priority: 45, bounds: getBoundsFor(girls.map((l) => getLocationCoords(l)!)) });
      }
    } else {
      resLocs.forEach((loc) => {
        const isSel = loc.id === this.selectedLocationId || this.revealedIds.has(loc.id);
        items.push({ isCluster: false, coord: getLocationCoords(loc)!, title: loc.name, category: loc.category || 'hostels', priority: isSel ? 100 : 25, loc });
      });
    }

    otherLocs.forEach((loc) => {
      const isSel = loc.id === this.selectedLocationId || this.revealedIds.has(loc.id);
      let pri = 20;
      if (['uni-health-center', 'sh-baldevraj-mittal-auditorium', 'unipolis', 'unimall', 'sports-complex', 'block-29', 'mittal-school-of-business', 'division-of-student-relationship'].includes(loc.id)) pri = 60;
      else if (loc.id.startsWith('main-gate')) pri = 50;
      else if (loc.id.startsWith('tuck-shop-')) pri = 35;
      else if (loc.visibleFromZoom) pri = 5;
      if (isSel) pri = 100;
      items.push({ isCluster: false, coord: getLocationCoords(loc)!, title: loc.name, category: loc.category || 'others', priority: pri, loc });
    });

    items.sort((a, b) => b.priority - a.priority);
    const placedBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

    for (const item of items) {
      if (item.isCluster) {
        const catClass = getCategoryClass(item.category);
        const wrap = document.createElement('div');
        wrap.className = 'campus-pin-wrapper';
        const cluster = document.createElement('div');
        cluster.className = `custom-campus-cluster cluster-${catClass}`;
        cluster.title = `${item.fullTitle || item.title} (${item.count || 0} Buildings)`;
        cluster.innerHTML = `<div class="cluster-pill"><div class="cluster-icon">${getCategorySvg(item.category)}</div><span class="cluster-title">${item.title}</span><span class="cluster-count">${item.count || 0}</span></div>`;
        cluster.addEventListener('click', (e) => {
          e.stopPropagation();
          this.justClickedMarker = true;
          this.lastMarkerClickTime = Date.now();
          setTimeout(() => { this.justClickedMarker = false; }, 400);
          if (item.bounds) {
            this.map!.fitBounds(item.bounds, { maxZoom: 17.5, duration: 850, padding: 60 });
          } else {
            this.map!.flyTo({ center: [item.coord[1], item.coord[0]], zoom: 17.5, duration: 850 });
          }
        });
        wrap.appendChild(cluster);
        this.markers.push(new maplibregl.Marker({ element: wrap, anchor: 'center' }).setLngLat([item.coord[1], item.coord[0]]).addTo(this.map!));
      } else if (item.loc) {
        const isSel = item.loc.id === this.selectedLocationId || this.revealedIds.has(item.loc.id);
        const pt = this.map.project([item.coord[1], item.coord[0]]);
        const labelW = Math.max(70, item.title.length * 7 + 34);
        const box = { x1: pt.x - labelW / 2, y1: pt.y - 38, x2: pt.x + labelW / 2, y2: pt.y };
        const collides = !isSel && placedBoxes.some((b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2));
        if (!collides) placedBoxes.push(box);
        this.mountLocationMarker(item.loc, collides);
      }
    }

    this.updateMarkerLabelVisibility();
  }

  private mountLocationMarker(loc: CampusLocation, iconOnly: boolean) {
    if (!this.map) return;
    const coords = getLocationCoords(loc);
    if (!coords) return;
    const catClass = getCategoryClass(loc.category);
    const isSelected = loc.id === this.selectedLocationId;
    const isRevealed = this.revealedIds.has(loc.id);

    const wrap = document.createElement('div');
    wrap.className = 'campus-pin-wrapper';
    wrap.style.zIndex = String(isSelected || isRevealed ? 1000 : 0);
    const pin = document.createElement('div');
    pin.className = `custom-campus-pin pin-${catClass}${iconOnly ? ' pin-icon-only' : ''}${isSelected ? ' selected' : ''}${isRevealed ? ' revealed' : ''}`;
    pin.innerHTML = `
      <div class="pin-circle"><div class="pin-icon">${getCategorySvg(loc.category)}</div></div>
      <span class="pin-label">${loc.name}</span>
    `;
    pin.addEventListener('click', (e) => {
      e.stopPropagation();
      this.justClickedMarker = true;
      this.lastMarkerClickTime = Date.now();
      setTimeout(() => { this.justClickedMarker = false; }, 100);
      this.callbacks.onSelectLocation?.(loc);
    });
    wrap.appendChild(pin);
    this.markers.push(
      new maplibregl.Marker({ element: wrap, anchor: 'center' })
        .setLngLat([coords[1], coords[0]])
        .addTo(this.map),
    );
  }

  drawRoute(
    route: ComputedRoute,
    originName: string,
    destName: string,
    stops: Array<{ name: string; coords: LatLng }> = [],
  ) {
    if (!this.map || !this.mapReady) {
      this.pendingRoute = { route, originName, destName, stops };
      return;
    }

    this.clearRoute();
    const validPath = route.path.filter(
      (pt) => Array.isArray(pt) && pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1]),
    );
    if (validPath.length < 2) return;

    // Use exact off-road connectors & road-entry junctions computed by CampusRoadGraph.findPath
    this.currentConnectors = Array.isArray(route.connectors) ? route.connectors : [];
    this.renderConnectorDots();

    const roadPath =
      Array.isArray(route.roadPath) && route.roadPath.length >= 2 ? route.roadPath : validPath;
    const closedSrc = this.map.getSource('route-closed') as maplibregl.GeoJSONSource | undefined;
    if (closedSrc) {
      const closed = (route.closedPathCoords || []).filter((p) => Array.isArray(p) && p.length >= 2);
      if (this.map.getLayer('route-closed-line')) {
        this.map.setLayoutProperty('route-closed-line', 'visibility', closed.length >= 2 ? 'visible' : 'none');
      }
      closedSrc.setData(
        (closed.length >= 2
          ? {
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature',
                  properties: {},
                  geometry: { type: 'LineString', coordinates: closed.map(([lat, lng]) => [lng, lat]) },
                },
              ],
            }
          : EMPTY_FC) as any,
      );
    }
    this.startRouteDashAnimation(roadPath, '#2373f4');

    // Road network transition junction dots (exact match to js/map.js)
    for (const j of route.junctions || []) {
      if (!Array.isArray(j) || j.length < 2) continue;
      const el = document.createElement('div');
      el.className = 'route-junction-icon';
      el.innerHTML = '<div class="route-junction-dot"></div>';
      this.routeMarkers.push(new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([j[1], j[0]]).addTo(this.map));
    }

    // Origin marker
    if (validPath.length > 0) {
      const [lat, lng] = validPath[0];
      const el = document.createElement('div');
      el.className = 'map-route-marker-icon';
      el.innerHTML = `<div class="map-route-marker start-route-marker"><div class="origin-ring-dot"></div><div class="route-marker-pill origin-pill">${originName}</div></div>`;
      this.routeMarkers.push(new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([lng, lat]).addTo(this.map));
    }

    // Intermediate stop markers
    stops.forEach((s, idx) => {
      const el = document.createElement('div');
      el.className = 'map-route-marker-icon';
      el.innerHTML = `<div class="map-route-marker stop-route-marker"><div class="stop-dot-marker">${idx + 1}</div><div class="route-marker-pill stop-pill">${s.name}</div></div>`;
      this.routeMarkers.push(new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([s.coords[1], s.coords[0]]).addTo(this.map!));
    });

    // Destination marker
    if (validPath.length > 1) {
      const [lat, lng] = validPath[validPath.length - 1];
      const el = document.createElement('div');
      el.className = 'map-route-marker-icon';
      el.innerHTML = `
        <div class="map-route-marker dest-route-marker">
          <div class="dest-pin-svg-wrap">
            <svg width="24" height="30" viewBox="0 0 24 30" fill="none"><path d="M12 0C5.37 0 0 5.37 0 12C0 21 12 30 12 30C12 30 24 21 24 12C24 5.37 18.63 0 12 0Z" fill="#DC2626"/><circle cx="12" cy="11" r="4.5" fill="#FFFFFF"/></svg>
          </div>
          <div class="route-marker-pill dest-pill">${destName}</div>
        </div>`;
      this.routeMarkers.push(new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([lng, lat]).addTo(this.map));
    }

    // Fit map to route
    const bounds = new maplibregl.LngLatBounds();
    for (const [lat, lng] of roadPath) bounds.extend([lng, lat]);
    this.map.fitBounds(bounds, { padding: 80, maxZoom: 17.5, duration: 700 });
  }

  private renderConnectorDots() {
    if (!this.map || !this.mapReady) return;
    const src = this.map.getSource('route-connector-dots') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    if (this.currentConnectors.length === 0) {
      src.setData(EMPTY_FC as any);
      if (this.map.getLayer('route-connector-dots')) {
        this.map.setLayoutProperty('route-connector-dots', 'visibility', 'none');
      }
      return;
    }
    if (this.map.getLayer('route-connector-dots')) {
      this.map.setLayoutProperty('route-connector-dots', 'visibility', 'visible');
    }

    const currentZoom = this.map.getZoom();
    const dotSpacing = Math.max(2.0, 5.6 * Math.pow(2, Math.max(0, 16.5 - currentZoom)));
    const features: Array<{ type: 'Feature'; properties: Record<string, never>; geometry: { type: 'Point'; coordinates: [number, number] } }> = [];

    for (const conn of this.currentConnectors) {
      if (!conn || conn.length < 2) continue;
      const p1 = conn[0];
      const p2 = conn[conn.length - 1];
      const dLat = (p2[0] - p1[0]) * 111320;
      const dLng = (p2[1] - p1[1]) * 111320 * Math.cos((p1[0] * Math.PI) / 180);
      const dist = Math.hypot(dLat, dLng);
      if (dist < 0.5) continue;

      for (let d = 0; d <= dist; d += dotSpacing) {
        const t = d / dist;
        features.push({
          type: 'Feature',
          properties: {},
          geometry: { type: 'Point', coordinates: [p1[1] + t * (p2[1] - p1[1]), p1[0] + t * (p2[0] - p1[0])] },
        });
      }
      if (dist % dotSpacing > dotSpacing * 0.35) {
        features.push({
          type: 'Feature',
          properties: {},
          geometry: { type: 'Point', coordinates: [p2[1], p2[0]] },
        });
      }
    }
    src.setData({ type: 'FeatureCollection', features } as any);
  }

  private startRouteDashAnimation(path: LatLng[], color = '#2373f4') {
    this.stopRouteDashAnimation();
    if (!this.map || !this.mapReady || path.length < 2) return;

    if (this.map.getLayer('route-moving-dots')) {
      this.map.setPaintProperty('route-moving-dots', 'circle-color', color);
      this.map.setLayoutProperty('route-moving-dots', 'visibility', 'visible');
    }

    const cum = [0];
    let totalDist = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const p1 = path[i];
      const p2 = path[i + 1];
      const dLat = (p2[0] - p1[0]) * 111320;
      const dLng = (p2[1] - p1[1]) * 111320 * Math.cos((p1[0] * Math.PI) / 180);
      totalDist += Math.hypot(dLat, dLng);
      cum.push(totalDist);
    }
    if (totalDist < 4) return;

    const getPointAt = (d: number): LatLng => {
      if (d <= 0) return path[0];
      if (d >= totalDist) return path[path.length - 1];
      for (let i = 0; i < cum.length - 1; i++) {
        if (d >= cum[i] && d <= cum[i + 1]) {
          const seg = cum[i + 1] - cum[i];
          const t = seg > 0 ? (d - cum[i]) / seg : 0;
          return [path[i][0] + t * (path[i + 1][0] - path[i][0]), path[i][1] + t * (path[i + 1][1] - path[i][1])];
        }
      }
      return path[path.length - 1];
    };

    let startTime: number | null = null;
    let lastRenderTime = 0;
    const fpsInterval = 50; // Smooth ~20 fps flow with zero zoom/pan stutter

    const animate = (timestamp: number) => {
      if (!this.hasActiveRoutePreview || !this.map) {
        this.dashAnimFrame = null;
        return;
      }
      if (timestamp - lastRenderTime >= fpsInterval) {
        lastRenderTime = timestamp;
        if (!startTime) startTime = timestamp;
        const elapsedSec = (timestamp - startTime) / 1000;
        const currentZoom = this.map.getZoom();
        const dotSpacing = Math.max(12, 16 * Math.pow(2, Math.max(0, 16.5 - currentZoom)));
        const speedMps = dotSpacing * 0.95;
        const offset = (elapsedSec * speedMps) % dotSpacing;

        const features = [];
        for (let d = offset; d < totalDist; d += dotSpacing) {
          const pt = getPointAt(d);
          features.push({
            type: 'Feature',
            properties: {},
            geometry: { type: 'Point', coordinates: [pt[1], pt[0]] },
          });
        }
        const src = this.map.getSource('route-moving-dots') as maplibregl.GeoJSONSource | undefined;
        src?.setData({ type: 'FeatureCollection', features } as any);
      }
      this.dashAnimFrame = requestAnimationFrame(animate);
    };

    this.hasActiveRoutePreview = true;
    this.dashAnimFrame = requestAnimationFrame(animate);
  }

  private stopRouteDashAnimation() {
    this.hasActiveRoutePreview = false;
    if (this.dashAnimFrame) {
      cancelAnimationFrame(this.dashAnimFrame);
      this.dashAnimFrame = null;
    }
    const src = this.map?.getSource('route-moving-dots') as maplibregl.GeoJSONSource | undefined;
    src?.setData(EMPTY_FC as any);
    if (this.map?.getLayer('route-moving-dots')) {
      this.map.setLayoutProperty('route-moving-dots', 'visibility', 'none');
    }
  }

  clearRoute() {
    this.pendingRoute = null;
    this.currentConnectors = [];
    this.stopRouteDashAnimation();
    for (const m of this.routeMarkers) m.remove();
    this.routeMarkers = [];
    for (const id of [
      'route-main',
      'route-casing',
      'route-rim',
      'route-alternate',
      'route-closed',
      'route-connectors',
      'route-connector-dots',
      'route-moving-dots',
    ]) {
      const src = this.map?.getSource(id) as maplibregl.GeoJSONSource | undefined;
      src?.setData(EMPTY_FC as any);
    }
    for (const layerId of [
      'route-alternate-line',
      'route-closed-line',
      'route-connector-dots',
      'route-moving-dots',
    ]) {
      if (this.map?.getLayer(layerId)) {
        this.map.setLayoutProperty(layerId, 'visibility', 'none');
      }
    }
  }

  flyTo(coords: LatLng, zoom = 18) {
    this.map?.flyTo({ center: [coords[1], coords[0]], zoom, speed: 1.25 });
  }

  recenterCampus() {
    const c = getCampusCenter();
    this.map?.flyTo({ center: [c[1], c[0]], zoom: this.defaultZoom, pitch: this.defaultPitch, bearing: this.defaultBearing, speed: 1.2 });
  }

  locateUser() {
    if (this.currentUserCoords) {
      this.flyTo(this.currentUserCoords, 18);
      return;
    }
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c: LatLng = [pos.coords.latitude, pos.coords.longitude];
        this.currentUserCoords = c;
        this.currentUserAccuracy = pos.coords.accuracy || 15;
        this.updateUserLocationMarker(c);
        this.flyTo(c, 18);
      },
      () => this.recenterCampus(),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  resetNorth() {
    this.map?.easeTo({ bearing: 0, pitch: this.defaultPitch, duration: 400 });
  }

  zoomIn() {
    this.map?.zoomIn({ duration: 250 });
  }

  zoomOut() {
    this.map?.zoomOut({ duration: 250 });
  }

  destroy() {
    this.stopRouteDashAnimation();
    if (this.markerRenderRaf !== null) {
      cancelAnimationFrame(this.markerRenderRaf);
      this.markerRenderRaf = null;
    }
    if (this.locationWatchId !== null) {
      navigator.geolocation?.clearWatch(this.locationWatchId);
      this.locationWatchId = null;
    }
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onWindowResize);
    window.removeEventListener('orientationchange', this.onWindowResize);
    if (this.onWindowMouseMove) window.removeEventListener('mousemove', this.onWindowMouseMove);
    if (this.onWindowMouseUp) window.removeEventListener('mouseup', this.onWindowMouseUp);
    for (const m of this.markers) m.remove();
    for (const m of this.routeMarkers) m.remove();
    this.userMarker?.remove();
    this.map?.remove();
    this.map = null;
  }
}
