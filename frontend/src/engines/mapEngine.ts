import maplibregl from 'maplibre-gl';
import type { CampusGroup, CampusLocation, ComputedRoute, LatLng, LayerMode, RoadBlock, ThemeMode } from '@/types/campus';
import { getAllCampusLocations, getCampusCenter, getCampusGroups, getLocationCoords } from '@/services/campusData';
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
  private dashAnimFrame: number | null = null;
  private dashStep = 0;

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

    this.map.on('zoomend', () => this.renderLocationMarkers());
    this.map.on('moveend', () => this.renderLocationMarkers());
    this.map.on('rotate', () => this.callbacks.onBearingChange?.(this.map?.getBearing() || 0));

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

  private buildFootpathBrickSeams(footpaths: GeoJsonCollection): GeoJsonCollection {
    const features: GeoJsonCollection['features'] = [];
    const metresPerDegree = 111320;
    const courseLength = 1.6;
    const halfWidth = 2.15;

    for (const f of footpaths.features || []) {
      if (f.geometry?.type !== 'LineString') continue;
      const coords = f.geometry.coordinates as number[][];
      if (!Array.isArray(coords) || coords.length < 2) continue;

      const cosLat = Math.cos((coords[0][1] * Math.PI) / 180);
      if (!Number.isFinite(cosLat) || Math.abs(cosLat) < 1e-5) continue;

      for (let i = 0; i < coords.length - 1; i++) {
        const [lng1, lat1] = coords[i];
        const [lng2, lat2] = coords[i + 1];
        const dx = (lng2 - lng1) * metresPerDegree * cosLat;
        const dy = (lat2 - lat1) * metresPerDegree;
        const segLen = Math.hypot(dx, dy);
        if (segLen < courseLength) continue;

        const nx = (-dy / segLen) * halfWidth;
        const ny = (dx / segLen) * halfWidth;
        const steps = Math.floor(segLen / courseLength);

        for (let s = 1; s < steps; s++) {
          const t = (s * courseLength) / segLen;
          const clng = lng1 + t * (lng2 - lng1);
          const clat = lat1 + t * (lat2 - lat1);
          const dlng = nx / (metresPerDegree * cosLat);
          const dlat = ny / metresPerDegree;
          features.push({
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: [
                [clng - dlng, clat - dlat],
                [clng + dlng, clat + dlat],
              ],
            },
          });
        }
      }
    }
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

    // Active route source & layers
    m.addSource('active-route', { type: 'geojson', data: EMPTY_FC as any });
    m.addLayer({
      id: 'active-route-casing',
      type: 'line',
      source: 'active-route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': 9, 'line-opacity': 0.9 },
    });
    m.addLayer({
      id: 'active-route-line',
      type: 'line',
      source: 'active-route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#2373f4', 'line-width': 5.5, 'line-opacity': 0.95 },
    });
    m.addLayer({
      id: 'active-route-dash',
      type: 'line',
      source: 'active-route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': 2.5, 'line-dasharray': [0, 3, 2], 'line-opacity': 0.9 },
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
    window.addEventListener('mousemove', (e) => {
      if (!rotating || !this.map) return;
      this.map.setBearing(startBearing + (e.clientX - startX) * 0.45);
      this.map.setPitch(Math.max(0, Math.min(85, startPitch - (e.clientY - startY) * 0.35)));
    });
    window.addEventListener('mouseup', () => {
      rotating = false;
    });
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

  renderLocationMarkers() {
    if (!this.map || !this.mapReady) return;
    for (const m of this.markers) m.remove();
    this.markers = [];

    const zoom = this.map.getZoom();
    const groups = getCampusGroups();
    const locations = getAllCampusLocations();

    const filteredLocs = locations.filter((loc) => {
      if (loc.isPerson) return false;
      if (this.filterCategory !== 'all' && (loc.category || '').toLowerCase() !== this.filterCategory.toLowerCase()) {
        return false;
      }
      return Boolean(getLocationCoords(loc));
    });

    // At far zoom, show clean campus zone clusters + revealed pins
    if (zoom < 16.5 && this.filterCategory === 'all') {
      for (const g of groups) {
        if (!g.centerCoords) continue;
        const catClass = getCategoryClass(g.category);
        const count = g.blocks?.length || 1;
        const wrap = document.createElement('div');
        wrap.className = 'campus-pin-wrapper';
        const cluster = document.createElement('div');
        cluster.className = `custom-campus-cluster cluster-${catClass}`;
        cluster.innerHTML = `
          <div class="cluster-pill">
            <div class="cluster-icon">${getCategorySvg(g.category)}</div>
            <span class="cluster-title">${g.name}</span>
            ${count > 1 ? `<span class="cluster-count">${count}</span>` : ''}
          </div>
        `;
        cluster.addEventListener('click', (e) => {
          e.stopPropagation();
          this.justClickedMarker = true;
          this.lastMarkerClickTime = Date.now();
          setTimeout(() => { this.justClickedMarker = false; }, 100);
          this.callbacks.onSelectGroup?.(g);
        });
        wrap.appendChild(cluster);
        this.markers.push(
          new maplibregl.Marker({ element: wrap, anchor: 'center' })
            .setLngLat([g.centerCoords[1], g.centerCoords[0]])
            .addTo(this.map!),
        );
      }

      // Still show revealed/selected individual location pins
      for (const loc of filteredLocs) {
        if (loc.id !== this.selectedLocationId && !this.revealedIds.has(loc.id)) continue;
        this.mountLocationMarker(loc, false);
      }
      return;
    }

    // Close zoom: individual building pins with screen-space collision avoidance
    const placedBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    for (const loc of filteredLocs) {
      const coords = getLocationCoords(loc);
      if (!coords) continue;
      const isSelected = loc.id === this.selectedLocationId || this.revealedIds.has(loc.id);
      const pt = this.map.project([coords[1], coords[0]]);
      const labelW = Math.max(70, (loc.name || '').length * 7 + 34);
      const box = { x1: pt.x - labelW / 2, y1: pt.y - 38, x2: pt.x + labelW / 2, y2: pt.y };
      const collides = !isSelected && placedBoxes.some((b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2));
      if (!collides) placedBoxes.push(box);
      this.mountLocationMarker(loc, collides);
    }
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
    const src = this.map.getSource('active-route') as maplibregl.GeoJSONSource | undefined;
    if (src && route.path.length >= 2) {
      src.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: route.path.map(([lat, lng]) => [lng, lat]),
            },
          },
        ],
      } as any);
      this.map.setPaintProperty('active-route-line', 'line-color', route.mode === 'drive' ? '#f97316' : '#2373f4');
      this.startRouteDashAnimation();
    }

    // Origin marker
    if (route.path.length > 0) {
      const [lat, lng] = route.path[0];
      const el = document.createElement('div');
      el.className = 'map-route-marker-icon';
      el.innerHTML = `<div class="map-route-marker start-route-marker"><div class="origin-ring-dot"></div><span class="route-marker-pill origin-pill">${originName}</span></div>`;
      this.routeMarkers.push(new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([lng, lat]).addTo(this.map));
    }

    // Intermediate stop markers
    for (const s of stops) {
      const el = document.createElement('div');
      el.className = 'map-route-marker-icon';
      el.innerHTML = `<div class="map-route-marker stop-route-marker"><div class="stop-dot-marker"></div><span class="route-marker-pill stop-pill">${s.name}</span></div>`;
      this.routeMarkers.push(new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([s.coords[1], s.coords[0]]).addTo(this.map));
    }

    // Destination marker
    if (route.path.length > 1) {
      const [lat, lng] = route.path[route.path.length - 1];
      const el = document.createElement('div');
      el.className = 'map-route-marker-icon';
      el.innerHTML = `
        <div class="map-route-marker dest-route-marker">
          <div class="dest-pin-svg-wrap">
            <svg viewBox="0 0 24 30" fill="none"><path d="M12 0C5.37 0 0 5.37 0 12C0 21 12 30 12 30C12 30 24 21 24 12C24 5.37 18.63 0 12 0Z" fill="#dc2626"/><circle cx="12" cy="11" r="4.5" fill="#fff"/></svg>
          </div>
          <span class="route-marker-pill dest-pill">${destName}</span>
        </div>`;
      this.routeMarkers.push(new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([lng, lat]).addTo(this.map));
    }

    // Fit map to route
    if (route.path.length >= 2) {
      const bounds = new maplibregl.LngLatBounds();
      for (const [lat, lng] of route.path) bounds.extend([lng, lat]);
      this.map.fitBounds(bounds, { padding: { top: 130, right: 60, bottom: 260, left: 60 }, maxZoom: 18.2, duration: 700 });
    }
  }

  private startRouteDashAnimation() {
    this.stopRouteDashAnimation();
    const seq = [
      [0, 3, 2],
      [0.5, 3, 1.5],
      [1, 3, 1],
      [1.5, 3, 0.5],
      [2, 3, 0],
    ];
    let last = 0;
    const step = (ts: number) => {
      if (ts - last > 120) {
        last = ts;
        this.dashStep = (this.dashStep + 1) % seq.length;
        if (this.map?.getLayer('active-route-dash')) {
          this.map.setPaintProperty('active-route-dash', 'line-dasharray', seq[this.dashStep]);
        }
      }
      this.dashAnimFrame = requestAnimationFrame(step);
    };
    this.dashAnimFrame = requestAnimationFrame(step);
  }

  private stopRouteDashAnimation() {
    if (this.dashAnimFrame) {
      cancelAnimationFrame(this.dashAnimFrame);
      this.dashAnimFrame = null;
    }
  }

  clearRoute() {
    this.stopRouteDashAnimation();
    for (const m of this.routeMarkers) m.remove();
    this.routeMarkers = [];
    const src = this.map?.getSource('active-route') as maplibregl.GeoJSONSource | undefined;
    src?.setData(EMPTY_FC as any);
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
    if (this.locationWatchId !== null) {
      navigator.geolocation?.clearWatch(this.locationWatchId);
      this.locationWatchId = null;
    }
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onWindowResize);
    window.removeEventListener('orientationchange', this.onWindowResize);
    for (const m of this.markers) m.remove();
    for (const m of this.routeMarkers) m.remove();
    this.userMarker?.remove();
    this.map?.remove();
    this.map = null;
  }
}
