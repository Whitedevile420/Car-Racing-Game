import type { CarId, LeaderboardEntry, PlatformKind, PlayerProfile, TrackId, WeatherId } from './types';

const STORAGE_KEY = 'apex_vortex_profile_v1';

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
    const res = await fetch(`/api/profile/${encodeURIComponent(profile.saveCode)}`, {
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
    const res = await fetch(`/api/profile/${encodeURIComponent(saveCode.trim().toUpperCase())}`);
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
  const qs = new URLSearchParams();
  if (params.tournamentId) qs.set('tournamentId', params.tournamentId);
  if (params.trackId) qs.set('trackId', params.trackId);
  if (params.weatherId) qs.set('weatherId', params.weatherId);
  const res = await fetch(`/api/leaderboards?${qs.toString()}`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.entries || []) as LeaderboardEntry[];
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
    await fetch('/api/leaderboards', {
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
