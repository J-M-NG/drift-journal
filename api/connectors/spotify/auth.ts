import { extractBearerToken, getAuthenticatedUserId } from '../../_lib/memory-store';
import { buildSpotifyAuthorizeUrl, getSpotifyConfig, signOAuthState } from '../../_lib/spotify';
import type { ApiRequest, ApiResponse } from '../../../src/types';

export interface SpotifyAuthRequestBody {
  origin?: string;
}

export default async function handler(
  req: ApiRequest<SpotifyAuthRequestBody>,
  res: ApiResponse
): Promise<unknown> {
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cfg = getSpotifyConfig();
  if (!cfg) {
    return res.status(200).json({ configured: false });
  }

  const token = extractBearerToken(req.headers?.authorization);
  if (!token) {
    return res.status(401).json({ error: 'Sign in with Supabase first to connect Spotify.' });
  }

  const userId = await getAuthenticatedUserId(token);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorised' });
  }

  const origin = String(req.body?.origin || '').replace(/\/$/, '');
  const redirectUri = cfg.redirectUri || (origin ? `${origin}/api/connectors/spotify/callback` : '');
  if (!redirectUri) {
    return res.status(400).json({ error: 'Missing Spotify redirect URI' });
  }

  const state = signOAuthState(userId, cfg.stateSecret);
  const url = buildSpotifyAuthorizeUrl({
    clientId: cfg.clientId,
    redirectUri,
    state
  });

  return res.status(200).json({ configured: true, url });
}
