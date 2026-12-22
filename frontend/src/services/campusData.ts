import type { CampusGroup, CampusLocation, LatLng } from '@/types/campus';

declare global {
  interface Window {
    CAMPUS_CENTER?: LatLng;
    CAMPUS_GROUPS?: CampusGroup[];
    CAMPUS_LOCATIONS?: CampusLocation[];
    CAMPUS_OFFICES?: CampusLocation[];
    CAMPUS_PERSONS?: CampusLocation[];
    CAMPUS_BLOCK_CONNECTIONS?: Array<Record<string, unknown>>;
    LPU_BOUNDARY?: LatLng[];
    getAllCampusLocations?: () => CampusLocation[];
  }
}

export function getCampusCenter(): LatLng {
  return window.CAMPUS_CENTER || [31.2536, 75.7037];
}

export function getCampusGroups(): CampusGroup[] {
  return Array.isArray(window.CAMPUS_GROUPS) ? window.CAMPUS_GROUPS : [];
}

export function getCampusLocations(): CampusLocation[] {
  return Array.isArray(window.CAMPUS_LOCATIONS) ? window.CAMPUS_LOCATIONS : [];
}

export function getCampusOffices(): CampusLocation[] {
  return Array.isArray(window.CAMPUS_OFFICES) ? window.CAMPUS_OFFICES : [];
}

export function getCampusPersons(): CampusLocation[] {
  return Array.isArray(window.CAMPUS_PERSONS) ? window.CAMPUS_PERSONS : [];
}

export function getAllCampusLocations(): CampusLocation[] {
  if (typeof window.getAllCampusLocations === 'function') {
    return window.getAllCampusLocations();
  }
  return [...getCampusLocations(), ...getCampusOffices(), ...getCampusPersons()];
}

export function getLocationCoords(loc: CampusLocation | null | undefined): LatLng | null {
  if (!loc) return null;
  if (Array.isArray(loc.coords) && loc.coords.length >= 2) {
    return [Number(loc.coords[0]), Number(loc.coords[1])];
  }
  if (Array.isArray(loc.centerCoords) && loc.centerCoords.length >= 2) {
    return [Number(loc.centerCoords[0]), Number(loc.centerCoords[1])];
  }
  if (typeof loc.lat === 'number' && typeof loc.lng === 'number') {
    return [loc.lat, loc.lng];
  }
  return null;
}

export function findLocationByIdOrName(query: string): CampusLocation | null {
  const clean = String(query || '').trim().toLowerCase();
  if (!clean) return null;
  const all = getAllCampusLocations();
  return (
    all.find((l) => l.id && l.id.toLowerCase() === clean) ||
    all.find((l) => l.name && l.name.toLowerCase() === clean) ||
    all.find((l) => l.location_notation && l.location_notation.toLowerCase() === clean) ||
    all.find((l) => l.name && l.name.toLowerCase().includes(clean)) ||
    null
  );
}

export function getGroupMembers(group: CampusGroup): CampusLocation[] {
  const all = getAllCampusLocations();
  const blockIds = new Set((group.blocks || []).map((b) => String(b).toLowerCase()));
  if (blockIds.size === 0) return [];
  return all.filter((loc) => {
    const idMatch = loc.id && blockIds.has(loc.id.toLowerCase());
    const parentMatch = Array.isArray(loc.parentBlockIds) && loc.parentBlockIds.some((p) => blockIds.has(p.toLowerCase()));
    return Boolean(idMatch || parentMatch);
  });
}

export interface SearchSuggestionItem {
  kind: 'group' | 'location';
  id: string;
  name: string;
  subtitle: string;
  category: string;
  group?: CampusGroup;
  location?: CampusLocation;
}

export function searchCampus(query: string, filterCategory = 'all'): SearchSuggestionItem[] {
  const q = query.trim().toLowerCase();
  const cat = filterCategory.toLowerCase();
  const results: SearchSuggestionItem[] = [];

  for (const g of getCampusGroups()) {
    if (cat !== 'all' && (g.category || '').toLowerCase() !== cat) continue;
    const hay = [g.name, g.type, g.category, g.desc, ...(g.tags || [])].filter(Boolean).join(' ').toLowerCase();
    if (!q || hay.includes(q)) {
      results.push({
        kind: 'group',
        id: g.id,
        name: g.name,
        subtitle: g.type || 'Campus Zone',
        category: g.category || 'others',
        group: g,
      });
    }
  }

  for (const loc of getAllCampusLocations()) {
    if (cat !== 'all' && (loc.category || '').toLowerCase() !== cat) continue;
    const hay = [
      loc.name,
      loc.id,
      loc.type,
      loc.category,
      loc.desc,
      loc.location_notation,
      loc.department_or_subject,
      loc.role,
      ...(loc.tags || []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!q || hay.includes(q)) {
      results.push({
        kind: 'location',
        id: loc.id,
        name: loc.name,
        subtitle: loc.location_notation || loc.type || loc.category || 'Campus Location',
        category: loc.category || 'others',
        location: loc,
      });
    }
  }

  if (q) {
    results.sort((a, b) => {
      const aExact = a.name.toLowerCase() === q ? 0 : a.name.toLowerCase().startsWith(q) ? 1 : 2;
      const bExact = b.name.toLowerCase() === q ? 0 : b.name.toLowerCase().startsWith(q) ? 1 : 2;
      return aExact - bExact;
    });
  }

  return results.slice(0, 14);
}
