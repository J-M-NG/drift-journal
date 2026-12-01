import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { SpotifySignals } from '../../src/types';

export interface SpotifyRecentPlayItem {
  played_at: string;
  track?: {
    duration_ms?: number;
    name?: string;
    artists?: Array<{ id?: string; name?: string }>;
  };
}

export interface SpotifyTokenRecord {
  access_token: string;
  refresh_token: string | null;
  expires_at: string | null;
  scope: string | null;
}

const STATE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8_000;

export function getSpotifyConfig() {
  const clientId = String(process.env.SPOTIFY_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.SPOTIFY_CLIENT_SECRET || '').trim();
  const redirectUri = String(process.env.SPOTIFY_REDIRECT_URI || '').trim();
  const stateSecret = String(process.env.DRIFT_OAUTH_STATE_SECRET || clientSecret).trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret, redirectUri, stateSecret };
}

export function signOAuthState(userId: string, secret: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      nonce: randomBytes(12).toString('hex'),
      exp: Date.now() + STATE_TTL_MS
    }),
    'utf8'
  ).toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyOAuthState(stateToken: string, secret: string): { uid: string } | null {
  const parts = stateToken.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    return { uid: parsed.uid };
  } catch {
    return null;
  }
}

export function buildSpotifyAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL('https://accounts.spotify.com/authorize');
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('scope', 'user-read-recently-played user-top-read');
  url.searchParams.set('state', params.state);
  return url.toString();
}

export async function exchangeSpotifyCode(params: {
  code: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
}): Promise<SpotifyTokenRecord | null> {
  const basic = Buffer.from(`${params.clientId}:${params.clientSecret}`).toString('base64');
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: params.code,
    redirect_uri: params.redirectUri
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    body
  });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
  };
  if (!data.access_token) return null;

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token || null,
    expires_at: data.expires_in ? new Date(Date.now() + data.expires_in * 1000).toISOString() : null,
    scope: data.scope || null
  };
}

export async function refreshSpotifyToken(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<SpotifyTokenRecord | null> {
  const basic = Buffer.from(`${params.clientId}:${params.clientSecret}`).toString('base64');
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: params.refreshToken
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    body
  });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
  };
  if (!data.access_token) return null;

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token || params.refreshToken,
    expires_at: data.expires_in ? new Date(Date.now() + data.expires_in * 1000).toISOString() : null,
    scope: data.scope || null
  };
}

export function summariseSpotifyRecentPlays(
  items: SpotifyRecentPlayItem[],
  targetDate: string,
  genres: string[] = []
): SpotifySignals {
  const list = Array.isArray(items) ? items : [];
  const sameDay = list.filter((item) => item.played_at?.slice(0, 10) === targetDate);
  const pool = sameDay.length > 0 ? sameDay : list;

  if (pool.length === 0) {
    return { listeningMinutes: 0, topVibe: '', artists: [] };
  }

  let totalMs = 0;
  const artistCounts = new Map<string, number>();

  for (const item of pool) {
    totalMs += Number(item.track?.duration_ms) || 0;
    for (const artist of item.track?.artists || []) {
      const name = String(artist?.name || '').trim();
      if (name) {
        artistCounts.set(name, (artistCounts.get(name) || 0) + 1);
      }
    }
  }

  const topArtists = [...artistCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name]) => name);

  const genreCounts = new Map<string, number>();
  for (const g of genres) {
    const clean = g.trim().toLowerCase();
    if (clean) genreCounts.set(clean, (genreCounts.get(clean) || 0) + 1);
  }
  const topGenre = [...genreCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';

  let topVibe = topGenre;
  if (!topVibe) {
    const hours = pool
      .map((item) => new Date(item.played_at).getUTCHours())
      .filter((h) => !Number.isNaN(h));
    const avgHour = hours.length > 0 ? hours.reduce((s, h) => s + h, 0) / hours.length : 14;
    if (avgHour >= 21 || avgHour < 6) topVibe = 'late-night';
    else if (avgHour < 12) topVibe = 'morning focus';
    else topVibe = 'daytime mix';
  }

  return {
    listeningMinutes: Math.max(1, Math.round(totalMs / 60_000)),
    topVibe,
    artists: topArtists
  };
}
