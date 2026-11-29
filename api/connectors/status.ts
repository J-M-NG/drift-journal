import type { ApiRequest, ApiResponse, ConnectorStatus } from '../../src/types';

export default function handler(req: ApiRequest, res: ApiResponse): unknown {
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const status: ConnectorStatus = {
    appleHealthShortcut: Boolean(process.env.DRIFT_SYNC_TOKEN),
    googleCalendar: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    spotify: Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET),
    webPush: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY)
  };

  return res.status(200).json(status);
}
