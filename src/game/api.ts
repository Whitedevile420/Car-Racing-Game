import type { CarId, LeaderboardEntry, PlatformKind, PlayerProfile, TrackId, WeatherId } from './types';

const STORAGE_KEY = 'apex_vortex_profile_v1';
const SERVER_URL_KEY = 'apex_vortex_server_url_v1';

export function normalizeServerUrl(raw: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function getServerBaseUrl(): string {
  try {
    const stored = localStorage.getItem(SERVER_URL_KEY);
    if (stored && stored.trim()) return normalizeServerUrl(stored);
  } catch {
    // ignore storage errors
  }
  const envUrl = (import.meta as unknown as { env?: { VITE_SERVER_URL?: string } }).env?.VITE_SERVER_URL;
  return envUrl ? normalizeServerUrl(envUrl) : '';
}

export function setServerBaseUrl(raw: string): string {
  const normalized = normalizeServerUrl(raw);
  try {
    if (normalized) {
      localStorage.setItem(SERVER_URL_KEY, normalized);
    } else {
      localStorage.removeItem(SERVER_URL_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return normalized;
}

export function apiUrl(path: string): string {
  const base = getServerBaseUrl();
  return base ? `${base}${path}` : path;
}

export function detectPlatform(): PlatformKind {
  if (typeof window === 'undefined') return 'PC';
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const narrow = window.innerWidth <= 900;
  return coarse || narrow ? 'Mobile' : 'PC';
}

export function loadLocalProfile(): PlayerProfile | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PlayerProfile;
  } catch {
    return null;
  }
}

export function saveLocalProfile(profile: PlayerProfile) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export async function pushCloudProfile(profile: PlayerProfile): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(apiUrl(`/api/profile/${encodeURIComponent(profile.saveCode)}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return { ok: false, error: data.error || 'Could not sync cloud save.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Offline — progress saved locally.' };
  }
}

export async function pullCloudProfile(saveCode: string): Promise<{ profile?: PlayerProfile; error?: string }> {
  try {
    const res = await fetch(apiUrl(`/api/profile/${encodeURIComponent(saveCode.trim().toUpperCase())}`));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { error: data.error || 'Save code not found.' };
    }
    return { profile: data.profile as PlayerProfile };
  } catch {
    return { error: 'Could not reach cloud save server.' };
  }
}

export async function fetchLeaderboards(params: {
  trackId?: TrackId;
  weatherId?: WeatherId;
  tournamentId?: string;
}): Promise<LeaderboardEntry[]> {
  try {
    const qs = new URLSearchParams();
    if (params.tournamentId) qs.set('tournamentId', params.tournamentId);
    if (params.trackId) qs.set('trackId', params.trackId);
    if (params.weatherId) qs.set('weatherId', params.weatherId);
    const res = await fetch(apiUrl(`/api/leaderboards?${qs.toString()}`));
    if (!res.ok) return [];
    const data = await res.json();
    return (data.entries || []) as LeaderboardEntry[];
  } catch {
    return [];
  }
}

export async function submitLeaderboardEntry(payload: {
  driverName: string;
  carId: CarId;
  trackId: TrackId;
  weatherId: WeatherId;
  bestLapMs: number;
  totalTimeMs: number;
  platform: PlatformKind;
  tournamentId?: string;
}): Promise<void> {
  try {
    await fetch(apiUrl('/api/leaderboards'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // ignore offline submit errors
  }
}

export function formatLapTime(ms: number | null | undefined): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return '--:--.---';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const millis = Math.floor(ms % 1000);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}
