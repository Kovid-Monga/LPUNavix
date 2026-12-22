import type {
  CreateRoadBlockPayload,
  KartStatus,
  RoadBlock,
  UpdateRoadBlockPayload,
} from '@/types/campus';

const ADMIN_TOKEN_KEY = 'lpunavix_admin_token';

export function getStoredAdminToken(): string | null {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredAdminToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // ignore storage failures
  }
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredAdminToken();
  const headers: Record<string, string> = { ...(extra || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function fetchActiveKarts(): Promise<KartStatus[]> {
  const res = await fetch('/api/locations');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function fetchBlocks(): Promise<RoadBlock[]> {
  const res = await fetch('/api/blocks');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function checkAdminSession(): Promise<{ ok: boolean; username?: string }> {
  const token = getStoredAdminToken();
  if (!token) {
    return { ok: false };
  }
  const res = await fetch('/api/admin/me', {
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
  });
  if (!res.ok) {
    setStoredAdminToken(null);
    return { ok: false };
  }
  const data = await res.json();
  return { ok: true, username: data.username };
}

export async function adminLogin(
  username: string,
  password: string,
): Promise<{ status: string; token: string; username: string }> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Login failed (${res.status})`);
  }
  if (data.token) setStoredAdminToken(data.token);
  return data;
}

export async function adminLogout(): Promise<void> {
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers: authHeaders(),
      credentials: 'include',
    });
  } finally {
    setStoredAdminToken(null);
  }
}

export async function createRoadBlock(payload: CreateRoadBlockPayload): Promise<{ status: string; block: RoadBlock }> {
  const res = await fetch('/api/admin/blocks', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `Failed to block path (${res.status})`);
  return data;
}

export async function updateRoadBlock(
  blockId: string,
  payload: UpdateRoadBlockPayload,
): Promise<{ status: string; block: RoadBlock }> {
  const res = await fetch(`/api/admin/blocks/${encodeURIComponent(blockId)}`, {
    method: 'PATCH',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `Failed to update block (${res.status})`);
  return data;
}

export async function deleteRoadBlock(blockId: string): Promise<void> {
  const res = await fetch(`/api/admin/blocks/${encodeURIComponent(blockId)}`, {
    method: 'DELETE',
    headers: authHeaders(),
    credentials: 'include',
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || `Failed to reopen path (${res.status})`);
  }
}
