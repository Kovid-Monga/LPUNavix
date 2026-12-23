import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  ActivePanelId,
  ActiveView,
  CampusGroup,
  CampusLocation,
  ComputedRoute,
  KartStatus,
  LatLng,
  LayerMode,
  RouteEndpoint,
  RouteMode,
  SearchFilterState,
} from '@/types/campus';
import { findLocationByIdOrName, getCampusCenter, getLocationCoords } from '@/services/campusData';
import { fetchActiveKarts } from '@/services/api';
import { CampusMapEngine } from '@/engines/mapEngine';
import { KartTracker } from '@/engines/kartTracker';

interface ToastState {
  message: string;
  id: number;
}

interface CampusAppContextValue {
  mapEngineRef: React.MutableRefObject<CampusMapEngine | null>;
  kartTrackerRef: React.MutableRefObject<KartTracker | null>;

  activeView: ActiveView;
  activePanel: ActivePanelId;
  switchView: (view: ActiveView) => void;
  openPanel: (panel: ActivePanelId) => void;
  closePanels: () => void;

  selectedLocation: CampusLocation | null;
  selectedGroup: CampusGroup | null;
  detailsState: 'minimized' | 'expanded';
  setDetailsState: (state: 'minimized' | 'expanded') => void;
  showLocationDetails: (loc: CampusLocation, fly?: boolean, mode?: 'minimized' | 'expanded') => void;
  showGroupDetails: (group: CampusGroup) => void;
  closeDetails: () => void;
  triggerShowOnMap: (locationIdOrName: string, originName?: string | null, stops?: string[]) => void;

  searchQuery: string;
  setSearchQuery: (q: string) => void;
  filters: SearchFilterState;
  setFilters: React.Dispatch<React.SetStateAction<SearchFilterState>>;

  layerMode: LayerMode;
  toggleLayerMode: () => void;
  setLayerMode: (mode: LayerMode) => void;
  showRoads: boolean;
  showFootpaths: boolean;
  showBoundary: boolean;
  setPathToggle: (type: 'roads' | 'footpaths' | 'boundary', visible: boolean) => void;
  compassBearing: number;
  setCompassBearing: (b: number) => void;

  // Routing state
  routeMode: RouteMode;
  setRouteMode: (mode: RouteMode) => void;
  routeOrigin: RouteEndpoint | null;
  setRouteOrigin: (ep: RouteEndpoint | null) => void;
  routeDest: RouteEndpoint | null;
  setRouteDest: (ep: RouteEndpoint | null) => void;
  routeStops: RouteEndpoint[];
  addRouteStop: (ep?: RouteEndpoint) => boolean;
  updateRouteStop: (idx: number, ep: RouteEndpoint) => void;
  removeRouteStop: (idx: number) => void;
  swapRouteEndpoints: () => void;
  activeRoute: ComputedRoute | null;
  walkRoute: ComputedRoute | null;
  driveRoute: ComputedRoute | null;
  routePreviewOpen: boolean;
  activeNavRunning: boolean;
  startDirectionsTo: (dest: CampusLocation | RouteEndpoint, origin?: RouteEndpoint | null, stops?: RouteEndpoint[]) => void;
  recomputeRoute: (modeOverride?: RouteMode) => void;
  startActiveNavigation: () => void;
  endActiveNavigation: () => void;
  clearRoute: () => void;

  // Live karts
  activeKarts: KartStatus[];
  focusKart: (kart: KartStatus) => void;

  // Assistant & Share
  assistantOpen: boolean;
  setAssistantOpen: (open: boolean) => void;
  toggleAssistant: () => void;
  shareTarget: CampusLocation | null;
  openShareModal: (loc: CampusLocation) => void;
  closeShareModal: () => void;

  // Toast
  toast: ToastState | null;
  showToast: (message: string, durationMs?: number) => void;
}

const CampusAppContext = createContext<CampusAppContextValue | null>(null);

export function CampusAppProvider({ children }: { children: React.ReactNode }) {
  const mapEngineRef = useRef<CampusMapEngine | null>(null);
  const kartTrackerRef = useRef<KartTracker | null>(null);

  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [activePanel, setActivePanel] = useState<ActivePanelId>(null);
  const [selectedLocation, setSelectedLocation] = useState<CampusLocation | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<CampusGroup | null>(null);
  const [detailsState, setDetailsState] = useState<'minimized' | 'expanded'>('minimized');

  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState<SearchFilterState>({
    category: 'all',
    types: [],
    maxDistance: 'any',
    openNow: false,
  });

  const [layerMode, setLayerModeState] = useState<LayerMode>('satellite');
  const [showRoads, setShowRoads] = useState(true);
  const [showFootpaths, setShowFootpaths] = useState(true);
  const [showBoundary, setShowBoundary] = useState(true);
  const [compassBearing, setCompassBearing] = useState(-15);

  const [routeMode, setRouteModeState] = useState<RouteMode>('walking');
  const [routeOrigin, setRouteOrigin] = useState<RouteEndpoint | null>(null);
  const [routeDest, setRouteDest] = useState<RouteEndpoint | null>(null);
  const [routeStops, setRouteStops] = useState<RouteEndpoint[]>([]);
  const [activeRoute, setActiveRoute] = useState<ComputedRoute | null>(null);
  const [walkRoute, setWalkRoute] = useState<ComputedRoute | null>(null);
  const [driveRoute, setDriveRoute] = useState<ComputedRoute | null>(null);
  const [routePreviewOpen, setRoutePreviewOpen] = useState(false);
  const [activeNavRunning, setActiveNavRunning] = useState(false);

  const [activeKarts, setActiveKarts] = useState<KartStatus[]>([]);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState<CampusLocation | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, durationMs = 3000) => {
    const id = Date.now();
    setToast({ message, id });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, durationMs);
  }, []);

  const closePanels = useCallback(() => {
    setActivePanel(null);
  }, []);

  const openPanel = useCallback((panel: ActivePanelId) => {
    setActivePanel(panel);
    if (panel) {
      window.history.pushState({ lpunavixPanel: panel }, '');
    }
  }, []);

  const showLocationDetails = useCallback(
    (loc: CampusLocation, fly = true, mode: 'minimized' | 'expanded' = 'minimized') => {
      setSelectedGroup(null);
      setSelectedLocation(loc);
      setDetailsState(mode);
      setActivePanel('details-panel');
      mapEngineRef.current?.setSelectedLocation(loc.id);
      const coords = getLocationCoords(loc);
      if (fly && coords) {
        mapEngineRef.current?.flyTo(coords, 18);
      }
      window.history.pushState({ lpunavixPanel: 'details-panel', locId: loc.id }, '');
    },
    [],
  );

  const showGroupDetails = useCallback((group: CampusGroup) => {
    setSelectedLocation(null);
    setSelectedGroup(group);
    setDetailsState('minimized');
    setActivePanel('details-panel');
    if (group.centerCoords) {
      mapEngineRef.current?.flyTo(group.centerCoords, 17);
    }
    window.history.pushState({ lpunavixPanel: 'details-panel', groupId: group.id }, '');
  }, []);

  const closeDetails = useCallback(() => {
    setSelectedLocation(null);
    setSelectedGroup(null);
    mapEngineRef.current?.clearRevealed();
    setActivePanel((prev) => (prev === 'details-panel' ? null : prev));
  }, []);

  const computeAndDraw = useCallback(
    (
      origin: RouteEndpoint | null,
      dest: RouteEndpoint | null,
      stops: RouteEndpoint[],
      mode: RouteMode,
    ) => {
      const engine = mapEngineRef.current;
      if (!engine || !origin || !dest) return null;
      const validStops = stops.filter((s) => s && s.coords);
      const waypoints = [origin, ...validStops, dest];
      const computedWalk = engine.roadGraph.computeMultiStopRoute(waypoints, 'walking');
      const computedDrive = engine.roadGraph.computeMultiStopRoute(waypoints, 'drive');
      const computed =
        mode === 'walking' ? (computedWalk || computedDrive) : (computedDrive || computedWalk);

      setWalkRoute(computedWalk);
      setDriveRoute(computedDrive);
      if (computed) {
        setActiveRoute(computed);
        engine.drawRoute(computed, origin.name, dest.name, validStops);
        if (computed.isDetour) {
          showToast('Route adjusted to avoid an active road closure.');
        }
      }
      return computed;
    },
    [showToast],
  );

  const recomputeRoute = useCallback(
    (modeOverride?: RouteMode) => {
      if (!routeOrigin || !routeDest) return;
      computeAndDraw(routeOrigin, routeDest, routeStops, modeOverride ?? routeMode);
    },
    [routeOrigin, routeDest, routeStops, routeMode, computeAndDraw],
  );

  const setRouteMode = useCallback(
    (mode: RouteMode) => {
      setRouteModeState(mode);
      if (routeOrigin && routeDest) {
        computeAndDraw(routeOrigin, routeDest, routeStops, mode);
      }
    },
    [routeOrigin, routeDest, routeStops, computeAndDraw],
  );

  const startDirectionsTo = useCallback(
    (dest: CampusLocation | RouteEndpoint, originOverride?: RouteEndpoint | null, stopsOverride?: RouteEndpoint[]) => {
      const destCoords: LatLng | null =
        'coords' in dest && dest.coords ? dest.coords : getLocationCoords(dest as CampusLocation);
      if (!destCoords) {
        showToast('Could not find coordinates for this destination.');
        return;
      }
      const destEp: RouteEndpoint = { id: dest.id, name: dest.name, coords: destCoords };

      let originEp: RouteEndpoint | null = originOverride || null;
      if (!originEp) {
        const userCoords = mapEngineRef.current?.currentUserCoords;
        if (userCoords) {
          originEp = { name: 'Your location', coords: userCoords };
        } else {
          originEp = { name: 'LPU Main Gate', coords: getCampusCenter() };
        }
      }

      const stops = stopsOverride ?? [];
      setRouteOrigin(originEp);
      setRouteDest(destEp);
      setRouteStops(stops);
      setRoutePreviewOpen(true);
      setActiveNavRunning(false);
      setActiveView('directions');
      setActivePanel('directions-panel');
      computeAndDraw(originEp, destEp, stops, routeMode);
    },
    [routeMode, computeAndDraw, showToast],
  );

  const triggerShowOnMap = useCallback(
    (locationIdOrName: string, originName?: string | null, stops?: string[]) => {
      const matched = findLocationByIdOrName(locationIdOrName);
      if (!matched) {
        showToast(`Location "${locationIdOrName}" not found.`);
        return;
      }
      if (originName) {
        const originLoc = findLocationByIdOrName(originName);
        const originCoords = originLoc ? getLocationCoords(originLoc) : mapEngineRef.current?.currentUserCoords || getCampusCenter();
        const originEp: RouteEndpoint = {
          id: originLoc?.id,
          name: originLoc?.name || originName,
          coords: originCoords || getCampusCenter(),
        };
        const stopEps: RouteEndpoint[] = (stops || [])
          .map((s) => findLocationByIdOrName(s))
          .filter((l): l is CampusLocation => Boolean(l && getLocationCoords(l)))
          .slice(0, 3)
          .map((l) => ({ id: l.id, name: l.name, coords: getLocationCoords(l)! }));
        startDirectionsTo(matched, originEp, stopEps);
      } else {
        showLocationDetails(matched, true, 'minimized');
      }
    },
    [showLocationDetails, startDirectionsTo, showToast],
  );

  const addRouteStop = useCallback(
    (ep?: RouteEndpoint) => {
      if (routeStops.length >= 3) {
        showToast('You can add up to 3 stops.');
        return false;
      }
      const next = [...routeStops, ep || { name: '', coords: getCampusCenter() }];
      setRouteStops(next);
      return true;
    },
    [routeStops, showToast],
  );

  const updateRouteStop = useCallback(
    (idx: number, ep: RouteEndpoint) => {
      setRouteStops((prev) => {
        const next = prev.map((s, i) => (i === idx ? ep : s));
        if (routeOrigin && routeDest && ep.coords) {
          computeAndDraw(routeOrigin, routeDest, next, routeMode);
        }
        return next;
      });
    },
    [routeOrigin, routeDest, routeMode, computeAndDraw],
  );

  const removeRouteStop = useCallback(
    (idx: number) => {
      setRouteStops((prev) => {
        const next = prev.filter((_, i) => i !== idx);
        if (routeOrigin && routeDest) {
          computeAndDraw(routeOrigin, routeDest, next, routeMode);
        }
        return next;
      });
    },
    [routeOrigin, routeDest, routeMode, computeAndDraw],
  );

  const swapRouteEndpoints = useCallback(() => {
    if (!routeOrigin && !routeDest) return;
    const nextOrigin = routeDest;
    const nextDest = routeOrigin;
    const reversedStops = [...routeStops].reverse();
    setRouteOrigin(nextOrigin);
    setRouteDest(nextDest);
    setRouteStops(reversedStops);
    if (nextOrigin && nextDest) {
      computeAndDraw(nextOrigin, nextDest, reversedStops, routeMode);
    }
  }, [routeOrigin, routeDest, routeStops, routeMode, computeAndDraw]);

  const startActiveNavigation = useCallback(() => {
    if (!activeRoute) return;
    setActiveNavRunning(true);
    setRoutePreviewOpen(false);
    setActivePanel(null);
    if (routeOrigin?.coords) {
      mapEngineRef.current?.flyTo(routeOrigin.coords, 18.5);
    }
  }, [activeRoute, routeOrigin]);

  const endActiveNavigation = useCallback(() => {
    setActiveNavRunning(false);
    setRoutePreviewOpen(true);
  }, []);

  const clearRoute = useCallback(() => {
    setRouteOrigin(null);
    setRouteDest(null);
    setRouteStops([]);
    setActiveRoute(null);
    setWalkRoute(null);
    setDriveRoute(null);
    setRoutePreviewOpen(false);
    setActiveNavRunning(false);
    mapEngineRef.current?.clearRoute();
  }, []);

  const setLayerMode = useCallback((mode: LayerMode) => {
    setLayerModeState(mode);
    mapEngineRef.current?.setBaseLayer(mode);
  }, []);

  const toggleLayerMode = useCallback(() => {
    setLayerModeState((prev) => {
      const next: LayerMode = prev === 'satellite' ? 'street' : prev === 'street' ? 'carto' : 'satellite';
      mapEngineRef.current?.setBaseLayer(next);
      return next;
    });
  }, []);

  const setPathToggle = useCallback((type: 'roads' | 'footpaths' | 'boundary', visible: boolean) => {
    if (type === 'roads') setShowRoads(visible);
    if (type === 'footpaths') setShowFootpaths(visible);
    if (type === 'boundary') setShowBoundary(visible);
    mapEngineRef.current?.setPathVisibility(type, visible);
  }, []);

  const switchView = useCallback(
    (view: ActiveView) => {
      setActiveView(view);
      if (view === 'assistant') {
        setAssistantOpen(true);
        return;
      }
      setAssistantOpen(false);
      if (view === 'directions') {
        openPanel('directions-panel');
      } else if (view === 'karts') {
        openPanel('karts-panel');
      } else if (view === 'alerts') {
        openPanel('alerts-panel');
      } else if (view === 'settings') {
        openPanel('settings-panel');
      } else if (view === 'saved') {
        showToast('Saved Places is coming soon.');
      } else {
        setActivePanel(null);
        if (view === 'home') mapEngineRef.current?.recenterCampus();
      }
    },
    [openPanel, showToast],
  );

  const toggleAssistant = useCallback(() => {
    setAssistantOpen((prev) => !prev);
  }, []);

  const openShareModal = useCallback((loc: CampusLocation) => setShareTarget(loc), []);
  const closeShareModal = useCallback(() => setShareTarget(null), []);

  const focusKart = useCallback((kart: KartStatus) => {
    kartTrackerRef.current?.focusKart(kart);
  }, []);

  // Browser back button closes open panel cleanly
  useEffect(() => {
    const onPop = () => {
      setActivePanel(null);
      setSelectedLocation(null);
      setSelectedGroup(null);
      mapEngineRef.current?.clearRevealed();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Poll /api/locations every 3.5s (same exact backend contract as js/karts.js)
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      if (document.hidden || cancelled) return;
      try {
        const karts = await fetchActiveKarts();
        if (!cancelled) {
          setActiveKarts(karts);
          kartTrackerRef.current?.update(karts);
        }
      } catch {
        // Offline / backend down — keep UI responsive
      }
    };
    poll();
    const timer = window.setInterval(poll, 3500);
    const onVis = () => {
      if (!document.hidden) poll();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Update map filter category when filters.category changes
  useEffect(() => {
    mapEngineRef.current?.setFilterCategory(filters.category || 'all');
  }, [filters.category]);

  // Handle deep-link ?loc=... or #loc=... on initial load
  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      let target = urlParams.get('loc') || urlParams.get('location') || urlParams.get('place');
      if (!target && window.location.hash) {
        const m = window.location.hash.match(/[#&]loc=([^&]+)/);
        if (m) target = decodeURIComponent(m[1]);
      }
      if (target) {
        const matched = findLocationByIdOrName(target);
        if (matched) {
          const timer = window.setTimeout(() => showLocationDetails(matched, true, 'minimized'), 450);
          return () => window.clearTimeout(timer);
        }
      }
    } catch {
      // ignore invalid URL
    }
  }, [showLocationDetails]);

  return (
    <CampusAppContext.Provider
      value={{
        mapEngineRef,
        kartTrackerRef,
        activeView,
        activePanel,
        switchView,
        openPanel,
        closePanels,
        selectedLocation,
        selectedGroup,
        detailsState,
        setDetailsState,
        showLocationDetails,
        showGroupDetails,
        closeDetails,
        triggerShowOnMap,
        searchQuery,
        setSearchQuery,
        filters,
        setFilters,
        layerMode,
        toggleLayerMode,
        setLayerMode,
        showRoads,
        showFootpaths,
        showBoundary,
        setPathToggle,
        compassBearing,
        setCompassBearing,
        routeMode,
        setRouteMode,
        routeOrigin,
        setRouteOrigin,
        routeDest,
        setRouteDest,
        routeStops,
        addRouteStop,
        updateRouteStop,
        removeRouteStop,
        swapRouteEndpoints,
        activeRoute,
        walkRoute,
        driveRoute,
        routePreviewOpen,
        activeNavRunning,
        startDirectionsTo,
        recomputeRoute,
        startActiveNavigation,
        endActiveNavigation,
        clearRoute,
        activeKarts,
        focusKart,
        assistantOpen,
        setAssistantOpen,
        toggleAssistant,
        shareTarget,
        openShareModal,
        closeShareModal,
        toast,
        showToast,
      }}
    >
      {children}
    </CampusAppContext.Provider>
  );
}

export function useCampusApp() {
  const ctx = useContext(CampusAppContext);
  if (!ctx) throw new Error('useCampusApp must be used inside CampusAppProvider');
  return ctx;
}
