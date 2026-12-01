import {
  extractBearerToken,
  getAuthenticatedUserId,
  getSupabaseServerConfig
} from '../_lib/memory-store';
import type { ApiRequest, ApiResponse, ConnectorStatus } from '../../src/types';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<unknown> {
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const spotifyConfigured = Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);
  let spotifyConnected = false;

  const token = extractBearerToken(req.headers?.authorization);
  const supa = getSupabaseServerConfig();
  if (spotifyConfigured && token && supa) {
    const userId = await getAuthenticatedUserId(token);
    if (userId) {
      const checkRes = await fetch(
        `${supa.url}/rest/v1/user_connectors?user_id=eq.${encodeURIComponent(userId)}&provider=eq.spotify&select=provider`,
        {
          headers: {
            apikey: supa.anonKey,
            Authorization: `Bearer ${token}`
          }
        }
      );
      if (checkRes.ok) {
        const rows = (await checkRes.json()) as Array<{ provider?: string }>;
        spotifyConnected = rows.length > 0;
      }
    }
  }

  const status: ConnectorStatus = {
    appleHealthShortcut: Boolean(process.env.DRIFT_SYNC_TOKEN),
    googleCalendar: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    spotify: spotifyConfigured,
    spotifyConnected,
    webPush: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
  };

  return res.status(200).json(status);
}
