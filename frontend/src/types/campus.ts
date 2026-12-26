export type ThemeMode = 'light' | 'dark';
export type LayerMode = 'satellite' | 'street' | 'carto';
export type RouteMode = 'walking' | 'drive';

export type ActivePanelId =
  | null
  | 'directions-panel'
  | 'karts-panel'
  | 'details-panel'
  | 'alerts-panel'
  | 'settings-panel'
  | 'search-filter-panel';

export type ActiveView =
  | 'home'
  | 'map'
  | 'directions'
  | 'karts'
  | 'assistant'
  | 'alerts'
  | 'saved'
  | 'settings';

export type LatLng = [number, number]; // [lat, lng]

export interface CampusGroup {
  id: string;
  name: string;
  category?: string;
  type?: string;
  tags?: string[];
  blocks?: string[];
  centerCoords?: LatLng;
  desc?: string;
  image?: string;
}

export interface CampusLocation {
  id: string;
  name: string;
  category?: string;
  type?: string;
  coords?: LatLng;
  centerCoords?: LatLng;
  lat?: number;
  lng?: number;
  floor?: string;
  hours?: string;
  desc?: string;
  tags?: string[];
  facilities?: string[];
  image?: string;
  location_notation?: string;
  role?: string;
  designation?: string;
  department_or_subject?: string;
  parentBlockIds?: string[];
  isPerson?: boolean;
  isOffice?: boolean;
  isGroup?: boolean;
  groupId?: string;
  visibleFromZoom?: number;
}

export interface RoadBlock {
  id: string;
  name: string;
  type: 'segment' | 'way';
  refId: string;
  wayId?: string | number | null;
  coords: LatLng[];
  markerCoord?: LatLng | null;
  reason: string;
  modes: string[];
  createdAt?: string;
  expiresAt?: string | null;
}

export interface CreateRoadBlockPayload {
  name: string;
  type: 'segment' | 'way';
  refId: string;
  wayId?: string | number | null;
  coords: LatLng[];
  markerCoord?: LatLng | null;
  reason: string;
  modes: string[];
  expiresAt?: string | null;
}

export interface UpdateRoadBlockPayload {
  reason?: string;
  expiresAt?: string | null;
  clearExpiry?: boolean;
}

export interface KartStatus {
  id: string;
  lat: number;
  lng: number;
  timestamp: string;
}

export interface RouteEndpoint {
  name: string;
  coords: LatLng;
  id?: string;
}

export interface RouteStep {
  instruction: string;
  distanceM: number;
  icon?: 'start' | 'walk' | 'drive' | 'stop' | 'arrive';
}

export interface ComputedRoute {
  path: LatLng[];
  roadPath: LatLng[];
  connectors: LatLng[][];
  junctions: LatLng[];
  distanceM: number;
  durationMin: number;
  mode: RouteMode;
  steps: RouteStep[];
  edgeIds: string[];
  wayIds: string[];
  isDetour?: boolean;
  closedPathCoords?: LatLng[];
}

export interface AssistantLocationCard {
  id?: string;
  name?: string;
  title?: string;
  subtitle?: string;
  location?: string;
  code?: string;
  category?: string;
  type?: string;
  desc?: string;
  floor?: string;
  hours?: string;
  coords?: LatLng;
  lat?: number;
  lng?: number;
  distance_m?: number;
  location_notation?: string;
  actions?: AssistantMapAction[];
}

export interface AssistantMapAction {
  action_type: 'SET_DIRECTIONS' | 'FLY_TO_LOCATION' | 'SET_MAP_VIEW' | 'HIGHLIGHT_KART';
  coordinates?: LatLng;
  label?: string;
  start?: { name?: string; label?: string; coords?: LatLng; lat?: number; lng?: number; id?: string } | null;
  end?: { name?: string; label?: string; coords?: LatLng; lat?: number; lng?: number; id?: string } | null;
  stops?: string[];
  auto_execute?: boolean;
}

export interface AssistantMessage {
  role: 'user' | 'bot';
  text: string;
  actions?: AssistantMapAction[];
  suggestions?: string[];
  location_card?: AssistantLocationCard | null;
  location_cards?: AssistantLocationCard[] | null;
}

export interface SearchFilterState {
  category: string;
  types: string[];
  maxDistance: string;
  openNow: boolean;
}
