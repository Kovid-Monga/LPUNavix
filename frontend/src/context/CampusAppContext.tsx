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
import { findLocationByIdOrName, getCampusCenter, getCampusGroups, getLocationCoords } from '@/services/campusData';
import { fetchActiveKarts } from '@/services/api';
import { CampusMapEngine } from '@/engines/mapEngine';
import { KartTracker } from '@/engines/kartTracker';

export type OverlayHistoryId = 'assistant' | 'share' | 'admin-login' | 'admin-panel' | 'admin-block';

type HistoryViewType = 'map' | 'panel' | 'details' | 'route' | 'nav' | 'overlay';

interface LPUNavixHistoryState {
  __lpunavix: true;
  type: HistoryViewType;
  depth: number;
  overlayId?: OverlayHistoryId;
  panel?: ActivePanelId;
  locId?: string;
  groupId?: string;
  detailsState?: 'minimized' | 'expanded';
  origin?: RouteEndpoint | null;
  dest?: RouteEndpoint | null;
  stops?: RouteEndpoint[];
  mode?: RouteMode;
}

function readHistoryState(): LPUNavixHistoryState | null {
  const s = window.history.state;
  return s && s.__lpunavix === true ? (s as LPUNavixHistoryState) : null;
}

function panelToView(panel: ActivePanelId): ActiveView {
  switch (panel) {
    case 'directions-panel':
      return 'directions';
    case 'karts-panel':
      return 'karts';
    case 'alerts-panel':
      return 'alerts';
    case 'settings-panel':
      return 'settings';
    default:
      return 'home';
  }
}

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

  // Overlay back-button coordination (used by AdminBlocksContext)
  pushOverlayHistory: (overlayId: OverlayHistoryId) => void;
  dismissOverlayHistory: (overlayId: OverlayHistoryId) => void;
  registerOverlayCloser: (overlayId: OverlayHistoryId, close: () => void) => () => void;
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

  // Hierarchical history tracking (prevents stale entries, races, & broken back flows)
  const lastHistoryStateRef = useRef<LPUNavixHistoryState | null>(null);
  const suppressNextPopRef = useRef(false);
  const overrideNextPopStateRef = useRef<LPUNavixHistoryState | null>(null);
  const overlayClosersRef = useRef<Map<OverlayHistoryId, () => void>>(new Map());
  const stateRef = useRef<{
    selectedGroup: CampusGroup | null;
    selectedLocation: CampusLocation | null;
    activePanel: ActivePanelId;
    routeOrigin: RouteEndpoint | null;
    routeDest: RouteEndpoint | null;
    routeStops: RouteEndpoint[];
    routeMode: RouteMode;
    activeRoute: ComputedRoute | null;
    routePreviewOpen: boolean;
    activeNavRunning: boolean;
    assistantOpen: boolean;
    shareTarget: CampusLocation | null;
  }>({
    selectedGroup: null,
    selectedLocation: null,
    activePanel: null,
    routeOrigin: null,
    routeDest: null,
    routeStops: [],
    routeMode: 'walking',
    activeRoute: null,
    routePreviewOpen: false,
    activeNavRunning: false,
    assistantOpen: false,
    shareTarget: null,
  });
  stateRef.current = {
    selectedGroup,
    selectedLocation,
    activePanel,
    routeOrigin,
    routeDest,
    routeStops,
    routeMode,
    activeRoute,
    routePreviewOpen,
    activeNavRunning,
    assistantOpen,
    shareTarget,
  };

  const commitHistoryState = useCallback(
    (entry: Omit<LPUNavixHistoryState, '__lpunavix'>, replace = false) => {
      const next: LPUNavixHistoryState = { __lpunavix: true, ...entry };
      try {
        if (replace) {
          window.history.replaceState(next, '');
        } else {
          window.history.pushState(next, '');
        }
        lastHistoryStateRef.current = next;
      } catch {
        // ignore sandboxed history restrictions
      }
    },
    [],
  );

  const registerOverlayCloser = useCallback((overlayId: OverlayHistoryId, close: () => void) => {
    overlayClosersRef.current.set(overlayId, close);
    return () => {
      if (overlayClosersRef.current.get(overlayId) === close) {
        overlayClosersRef.current.delete(overlayId);
      }
    };
  }, []);

  const pushOverlayHistory = useCallback(
    (overlayId: OverlayHistoryId) => {
      const current = readHistoryState() || lastHistoryStateRef.current;
      // Already showing this exact overlay entry
      if (current?.type === 'overlay' && current.overlayId === overlayId) return;
      // Switching directly between overlays (e.g. admin-login -> admin-panel) replaces in place
      const replace = current?.type === 'overlay';
      const depth = replace ? current.depth : (current?.depth ?? 0) + 1;
      commitHistoryState({ type: 'overlay', overlayId, depth }, replace);
    },
    [commitHistoryState],
  );

  const dismissOverlayHistory = useCallback((overlayId: OverlayHistoryId) => {
    const current = readHistoryState();
    if (current?.type === 'overlay' && current.overlayId === overlayId) {
      suppressNextPopRef.current = true;
      try {
        window.history.back();
      } catch {
        suppressNextPopRef.current = false;
      }
    }
  }, []);

  const closeAllRegisteredOverlays = useCallback(() => {
    setAssistantOpen(false);
    setShareTarget(null);
    overlayClosersRef.current.forEach((close) => close());
  }, []);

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
    // If no route preview/active navigation is open, make sure no stray route line stays on the map
    if (!stateRef.current.routePreviewOpen && !stateRef.current.activeNavRunning) {
      mapEngineRef.current?.clearRoute();
    }
    const current = readHistoryState();
    if (current?.type === 'panel' && current.depth > 0) {
      suppressNextPopRef.current = true;
      try {
        window.history.back();
      } catch {
        suppressNextPopRef.current = false;
      }
    }
  }, []);

  const openPanel = useCallback(
    (panel: ActivePanelId) => {
      setActivePanel(panel);
      if (!panel) return;
      const current = readHistoryState() || lastHistoryStateRef.current;
      // Sibling top-level panels/details/overlays replace instead of stacking endless Back steps
      const isSibling = current?.type === 'panel' || current?.type === 'overlay' || (current?.type === 'details' && current.depth === 1);
      const replace = Boolean(isSibling);
      const depth = current?.type === 'panel' && current.panel === panel ? current.depth : replace ? Math.max(1, current?.depth ?? 1) : (current?.depth ?? 0) + 1;
      if (current?.type === 'panel' && current.panel === panel) return;
      commitHistoryState({ type: 'panel', panel, depth }, replace);
    },
    [commitHistoryState],
  );

  const showLocationDetails = useCallback(
    (loc: CampusLocation, fly = true, mode: 'minimized' | 'expanded' = 'minimized') => {
      const comingFromGroup = Boolean(stateRef.current.selectedGroup);
      setSelectedGroup(null);
      setSelectedLocation(loc);
      setDetailsState(mode);
      setActivePanel('details-panel');
      setRoutePreviewOpen(false);
      setActiveNavRunning(false);
      mapEngineRef.current?.clearRoute();
      mapEngineRef.current?.setSelectedLocation(loc.id);
      const coords = getLocationCoords(loc);
      if (fly && coords) {
        mapEngineRef.current?.flyTo(coords, 18);
      }

      const current = readHistoryState() || lastHistoryStateRef.current;
      if (current?.type === 'details' && current.locId === loc.id) return;
      // Coming from a Group Zone card pushes depth+1 so Back returns to the Group;
      // tapping another map pin directly replaces the current details entry.
      const replace = !comingFromGroup && (current?.type === 'details' || current?.type === 'panel' || current?.type === 'overlay');
      const depth = replace ? Math.max(1, current?.depth ?? 1) : (current?.depth ?? 0) + 1;
      commitHistoryState({ type: 'details', locId: loc.id, detailsState: mode, depth }, replace);
    },
    [commitHistoryState],
  );

  const showGroupDetails = useCallback(
    (group: CampusGroup) => {
      setSelectedLocation(null);
      setSelectedGroup(group);
      setDetailsState('minimized');
      setActivePanel('details-panel');
      setRoutePreviewOpen(false);
      setActiveNavRunning(false);
      mapEngineRef.current?.clearRoute();
      if (group.centerCoords) {
        mapEngineRef.current?.flyTo(group.centerCoords, 17);
      }

      const current = readHistoryState() || lastHistoryStateRef.current;
      if (current?.type === 'details' && current.groupId === group.id) return;
      const replace = current?.type === 'details' || current?.type === 'panel' || current?.type === 'overlay';
      const depth = replace ? Math.max(1, current?.depth ?? 1) : (current?.depth ?? 0) + 1;
      commitHistoryState({ type: 'details', groupId: group.id, detailsState: 'minimized', depth }, replace);
    },
    [commitHistoryState],
  );

  const closeDetails = useCallback(() => {
    setSelectedLocation(null);
    setSelectedGroup(null);
    mapEngineRef.current?.clearRevealed();
    setActivePanel((prev) => (prev === 'details-panel' ? null : prev));
    const current = readHistoryState();
    if (current?.type === 'details' && current.depth > 0) {
      suppressNextPopRef.current = true;
      try {
        window.history.back();
      } catch {
        suppressNextPopRef.current = false;
      }
    }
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
      // Never re-draw a route in the background after the user has closed directions/navigation
      if (!stateRef.current.routePreviewOpen && !stateRef.current.activeNavRunning) return;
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
        const current = readHistoryState();
        if (current?.type === 'route') {
          commitHistoryState({ ...current, mode }, true);
        }
      }
    },
    [routeOrigin, routeDest, routeStops, computeAndDraw, commitHistoryState],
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
      setActivePanel(null);
      computeAndDraw(originEp, destEp, stops, routeMode);

      const current = readHistoryState() || lastHistoryStateRef.current;
      // Updating/re-running a route replaces the route entry; launching from overlay replaces the overlay entry.
      const replace = current?.type === 'route' || current?.type === 'overlay';
      const depth = replace ? Math.max(1, current?.depth ?? 1) : (current?.depth ?? 0) + 1;
      commitHistoryState(
        { type: 'route', depth, origin: originEp, dest: destEp, stops, mode: routeMode },
        replace,
      );
    },
    [routeMode, computeAndDraw, showToast, commitHistoryState],
  );

  const triggerShowOnMap = useCallback(
    (locationIdOrName: string, originName?: string | null, stops?: string[]) => {
      const matched = findLocationByIdOrName(locationIdOrName);
      if (!matched) {
        showToast(`Location "${locationIdOrName}" not found.`);
        return;
      }
      // Close the assistant drawer so the map/route is immediately visible (matches js/ui.js)
      if (stateRef.current.assistantOpen) {
        setAssistantOpen(false);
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
      const next = stateRef.current.routeStops.map((s, i) => (i === idx ? ep : s));
      setRouteStops(next);
      if (
        stateRef.current.routeOrigin &&
        stateRef.current.routeDest &&
        ep.coords &&
        (stateRef.current.routePreviewOpen || stateRef.current.activeNavRunning)
      ) {
        computeAndDraw(
          stateRef.current.routeOrigin,
          stateRef.current.routeDest,
          next,
          stateRef.current.routeMode,
        );
      }
    },
    [computeAndDraw],
  );

  const removeRouteStop = useCallback(
    (idx: number) => {
      const next = stateRef.current.routeStops.filter((_, i) => i !== idx);
      setRouteStops(next);
      if (
        stateRef.current.routeOrigin &&
        stateRef.current.routeDest &&
        (stateRef.current.routePreviewOpen || stateRef.current.activeNavRunning)
      ) {
        computeAndDraw(
          stateRef.current.routeOrigin,
          stateRef.current.routeDest,
          next,
          stateRef.current.routeMode,
        );
      }
    },
    [computeAndDraw],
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
    const current = readHistoryState() || lastHistoryStateRef.current;
    if (current?.type !== 'nav') {
      commitHistoryState(
        {
          type: 'nav',
          depth: (current?.depth ?? 0) + 1,
          origin: routeOrigin,
          dest: routeDest,
          stops: routeStops,
          mode: routeMode,
        },
        false,
      );
    }
  }, [activeRoute, routeOrigin, routeDest, routeStops, routeMode, commitHistoryState]);

  const clearRoute = useCallback(() => {
    setRouteOrigin(null);
    setRouteDest(null);
    setRouteStops([]);
    setActiveRoute(null);
    setWalkRoute(null);
    setDriveRoute(null);
    setRoutePreviewOpen(false);
    setActiveNavRunning(false);
    setSelectedLocation(null);
    setSelectedGroup(null);
    setActivePanel('directions-panel');
    setActiveView('directions');

    // Immediately hide dotted path, connector dots, markers & zoom out to full campus overview
    mapEngineRef.current?.clearRoute();
    mapEngineRef.current?.clearRevealed();
    mapEngineRef.current?.recenterCampus();

    // Keep browser history clean at [Map(0), Directions(1)] with zero ghost route/nav entries
    const targetEntry: LPUNavixHistoryState = {
      __lpunavix: true,
      type: 'panel',
      panel: 'directions-panel',
      depth: 1,
    };
    const current = readHistoryState();
    if (current && current.depth > 1) {
      overrideNextPopStateRef.current = targetEntry;
      try {
        window.history.go(-(current.depth - 1));
      } catch {
        overrideNextPopStateRef.current = null;
        commitHistoryState({ type: 'panel', panel: 'directions-panel', depth: 1 }, true);
      }
    } else if (current && current.depth === 1) {
      commitHistoryState({ type: 'panel', panel: 'directions-panel', depth: 1 }, true);
    } else {
      commitHistoryState({ type: 'panel', panel: 'directions-panel', depth: 1 }, false);
    }
  }, [commitHistoryState]);

  const endActiveNavigation = useCallback(() => {
    // Tapping × ("End Navigation") completely clears the navigation AND dotted route path
    clearRoute();
  }, [clearRoute]);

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

  const setAssistantOpenWithHistory = useCallback(
    (open: boolean) => {
      if (stateRef.current.assistantOpen === open) return;
      stateRef.current.assistantOpen = open;
      setAssistantOpen(open);
      if (open) {
        pushOverlayHistory('assistant');
      } else {
        dismissOverlayHistory('assistant');
      }
    },
    [pushOverlayHistory, dismissOverlayHistory],
  );

  const switchView = useCallback(
    (view: ActiveView) => {
      setActiveView(view);
      if (view === 'assistant') {
        setAssistantOpenWithHistory(true);
        return;
      }
      if (stateRef.current.assistantOpen) {
        setAssistantOpen(false);
      }
      // Clear any lingering route/dotted path when switching away to another section
      if (view !== 'directions' && view !== 'saved') {
        setRoutePreviewOpen(false);
        setActiveNavRunning(false);
        setActiveRoute(null);
        setWalkRoute(null);
        setDriveRoute(null);
        mapEngineRef.current?.clearRoute();
      }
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
        setSelectedLocation(null);
        setSelectedGroup(null);
        setRoutePreviewOpen(false);
        setActiveNavRunning(false);
        mapEngineRef.current?.clearRevealed();
        mapEngineRef.current?.clearRoute();
        if (view === 'home') mapEngineRef.current?.recenterCampus();
        const current = readHistoryState();
        if (current && current.depth > 0) {
          suppressNextPopRef.current = true;
          try {
            window.history.go(-current.depth);
            lastHistoryStateRef.current = { __lpunavix: true, type: 'map', depth: 0 };
          } catch {
            suppressNextPopRef.current = false;
            commitHistoryState({ type: 'map', depth: 0 }, true);
          }
        }
      }
    },
    [openPanel, showToast, setAssistantOpenWithHistory, commitHistoryState],
  );

  const toggleAssistant = useCallback(() => {
    setAssistantOpenWithHistory(!stateRef.current.assistantOpen);
  }, [setAssistantOpenWithHistory]);

  const openShareModal = useCallback(
    (loc: CampusLocation) => {
      setShareTarget(loc);
      pushOverlayHistory('share');
    },
    [pushOverlayHistory],
  );

  const closeShareModal = useCallback(() => {
    setShareTarget(null);
    dismissOverlayHistory('share');
  }, [dismissOverlayHistory]);

  const focusKart = useCallback((kart: KartStatus) => {
    kartTrackerRef.current?.focusKart(kart);
  }, []);

  // Initialize root history entry and handle Android Back / iOS swipe-back hierarchically
  useEffect(() => {
    const initial = readHistoryState();
    if (!initial) {
      commitHistoryState({ type: 'map', depth: 0 }, true);
    } else {
      lastHistoryStateRef.current = initial;
    }

    const onPop = (e: PopStateEvent) => {
      const nextState: LPUNavixHistoryState =
        e.state && e.state.__lpunavix === true
          ? (e.state as LPUNavixHistoryState)
          : { __lpunavix: true, type: 'map', depth: 0 };
      const prevState = lastHistoryStateRef.current;
      lastHistoryStateRef.current = nextState;

      // Programmatic history.back() triggered by a close/× button — state already updated
      if (suppressNextPopRef.current) {
        suppressNextPopRef.current = false;
        return;
      }

      // Programmatic history rewind to Directions panel (e.g. closing route preview / ending navigation)
      if (overrideNextPopStateRef.current) {
        const override = overrideNextPopStateRef.current;
        overrideNextPopStateRef.current = null;
        try {
          window.history.replaceState(override, '');
        } catch {
          // ignore
        }
        lastHistoryStateRef.current = override;
        return;
      }

      // 1. If popping FROM a modal/overlay (Assistant, Share, Admin modals), close ONLY that overlay
      // and leave the underlying map, details card, route preview, or active navigation untouched!
      if (prevState?.type === 'overlay' && prevState.overlayId) {
        if (prevState.overlayId === 'assistant') {
          setAssistantOpen(false);
          return;
        }
        if (prevState.overlayId === 'share') {
          setShareTarget(null);
          return;
        }
        const closer = overlayClosersRef.current.get(prevState.overlayId);
        if (closer) {
          closer();
          return;
        }
      }

      // Safety: if any overlay was still open somehow when popping deeper, dismiss it cleanly
      closeAllRegisteredOverlays();

      // 2. Restore target state accurately
      switch (nextState.type) {
        case 'nav': {
          setActivePanel(null);
          if (nextState.origin && nextState.dest) {
            setRouteOrigin(nextState.origin);
            setRouteDest(nextState.dest);
            setRouteStops(nextState.stops || []);
            if (nextState.mode) setRouteModeState(nextState.mode);
            computeAndDraw(
              nextState.origin,
              nextState.dest,
              nextState.stops || [],
              nextState.mode || 'walking',
            );
          }
          setRoutePreviewOpen(false);
          setActiveNavRunning(true);
          setActiveView('directions');
          break;
        }
        case 'route': {
          setActivePanel(null);
          setActiveNavRunning(false);
          if (nextState.origin && nextState.dest) {
            setRouteOrigin(nextState.origin);
            setRouteDest(nextState.dest);
            setRouteStops(nextState.stops || []);
            if (nextState.mode) setRouteModeState(nextState.mode);
            computeAndDraw(
              nextState.origin,
              nextState.dest,
              nextState.stops || [],
              nextState.mode || 'walking',
            );
          }
          setRoutePreviewOpen(true);
          setActiveView('directions');
          break;
        }
        case 'details': {
          setRoutePreviewOpen(false);
          setActiveNavRunning(false);
          mapEngineRef.current?.clearRoute();
          if (nextState.locId) {
            const loc = findLocationByIdOrName(nextState.locId);
            if (loc) {
              setSelectedGroup(null);
              setSelectedLocation(loc);
              setDetailsState(nextState.detailsState || 'minimized');
              setActivePanel('details-panel');
              mapEngineRef.current?.setSelectedLocation(loc.id);
              return;
            }
          }
          if (nextState.groupId) {
            const grp = getCampusGroups().find((g) => g.id === nextState.groupId);
            if (grp) {
              setSelectedLocation(null);
              setSelectedGroup(grp);
              setDetailsState(nextState.detailsState || 'minimized');
              setActivePanel('details-panel');
              return;
            }
          }
          // Fallback to map if entity couldn't be resolved
          setActivePanel(null);
          setSelectedLocation(null);
          setSelectedGroup(null);
          mapEngineRef.current?.clearRevealed();
          setActiveView('home');
          break;
        }
        case 'panel': {
          setRoutePreviewOpen(false);
          setActiveNavRunning(false);
          setSelectedLocation(null);
          setSelectedGroup(null);
          mapEngineRef.current?.clearRoute();
          mapEngineRef.current?.clearRevealed();
          setActivePanel(nextState.panel || null);
          setActiveView(panelToView(nextState.panel || null));
          break;
        }
        case 'map':
        default: {
          setActivePanel(null);
          setSelectedLocation(null);
          setSelectedGroup(null);
          setRoutePreviewOpen(false);
          setActiveNavRunning(false);
          mapEngineRef.current?.clearRoute();
          mapEngineRef.current?.clearRevealed();
          setActiveView('home');
          break;
        }
      }
    };

    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [closeAllRegisteredOverlays, commitHistoryState, computeAndDraw]);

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
        setAssistantOpen: setAssistantOpenWithHistory,
        toggleAssistant,
        shareTarget,
        openShareModal,
        closeShareModal,
        toast,
        showToast,
        pushOverlayHistory,
        dismissOverlayHistory,
        registerOverlayCloser,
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
