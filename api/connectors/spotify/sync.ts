import {
  extractBearerToken,
  getAuthenticatedUserId,
  getSupabaseServerConfig
} from '../../_lib/memory-store';
import {
  getSpotifyConfig,
  refreshSpotifyToken,
  summariseSpotifyRecentPlays,
  type SpotifyRecentPlayItem,
  type SpotifyTokenRecord
} from '../../_lib/spotify';
import type { ApiRequest, ApiResponse } from '../../../src/types';

export interface SpotifySyncRequestBody {
  date?: string;
}

export default async function handler(
  req: ApiRequest<SpotifySyncRequestBody>,
  res: ApiResponse
): Promise<unknown> {
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cfg = getSpotifyConfig();
  const supa = getSupabaseServerConfig();
  if (!cfg || !supa) {
    return res.status(200).json({ ok: false, reason: 'unconfigured' });
  }

  const token = extractBearerToken(req.headers?.authorization);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorised' });
  }

  const userId = await getAuthenticatedUserId(token);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorised' });
  }

  const rowRes = await fetch(
    `${supa.url}/rest/v1/user_connectors?user_id=eq.${encodeURIComponent(userId)}&provider=eq.spotify&select=access_token,refresh_token,expires_at,scope`,
    {
      headers: {
        apikey: supa.anonKey,
        Authorization: `Bearer ${token}`
      }
    }
  );
  if (!rowRes.ok) {
    return res.status(200).json({ ok: false, reason: 'not_connected' });
  }

  const rows = (await rowRes.json()) as SpotifyTokenRecord[];
  let record = rows[0];
  if (!record?.access_token) {
    return res.status(200).json({ ok: false, reason: 'not_connected' });
  }

  const isExpired =
    record.expires_at && new Date(record.expires_at).getTime() <= Date.now() + 60_000;
  if (isExpired && record.refresh_token) {
    const refreshed = await refreshSpotifyToken({
      refreshToken: record.refresh_token,
      clientId: cfg.clientId,
      clientSecret: cfg.clientSecret
    });
    if (refreshed) {
      record = refreshed;
      await fetch(
        `${supa.url}/rest/v1/user_connectors?user_id=eq.${encodeURIComponent(userId)}&provider=eq.spotify`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            apikey: supa.anonKey,
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            access_token: refreshed.access_token,
            refresh_token: refreshed.refresh_token,
            expires_at: refreshed.expires_at,
            scope: refreshed.scope
          })
        }
      );
    }
  }

  const recentRes = await fetch('https://api.spotify.com/v1/me/player/recently-played?limit=50', {
    headers: { Authorization: `Bearer ${record.access_token}` }
  });
  if (!recentRes.ok) {
    return res.status(502).json({ error: 'Unable to fetch recent Spotify tracks' });
  }

  const recentPayload = (await recentRes.json()) as { items?: SpotifyRecentPlayItem[] };
  const items = recentPayload.items || [];

  const artistIds = [
    ...new Set(
      items
        .flatMap((i) => i.track?.artists || [])
        .map((a) => a.id)
        .filter((id): id is string => Boolean(id))
    )
  ].slice(0, 5);

  const genres: string[] = [];
  if (artistIds.length > 0) {
    const artistsRes = await fetch(
      `https://api.spotify.com/v1/artists?ids=${encodeURIComponent(artistIds.join(','))}`,
      { headers: { Authorization: `Bearer ${record.access_token}` } }
    );
    if (artistsRes.ok) {
      const artistsData = (await artistsRes.json()) as {
        artists?: Array<{ genres?: string[] }>;
      };
      for (const a of artistsData.artists || []) {
        if (Array.isArray(a.genres)) genres.push(...a.genres);
      }
    }
  }

  const targetDate =
    typeof req.body?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)
      ? req.body.date
      : new Date().toISOString().slice(0, 10);

  const spotify = summariseSpotifyRecentPlays(items, targetDate, genres);
  return res.status(200).json({
    ok: true,
    date: targetDate,
    tracksCount: items.length,
    spotify
  });
}
