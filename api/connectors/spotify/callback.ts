import { getSupabaseServerConfig } from '../../_lib/memory-store';
import { exchangeSpotifyCode, getSpotifyConfig, verifyOAuthState } from '../../_lib/spotify';
import type { ApiRequest, ApiResponse } from '../../../src/types';

function readQueryParam(req: ApiRequest, key: string): string {
  const val = req.query?.[key];
  return Array.isArray(val) ? String(val[0] || '') : String(val || '');
}

function redirectToApp(res: ApiResponse, statusParam: string): unknown {
  const target = `/?spotify=${encodeURIComponent(statusParam)}#today`;
  if (typeof res.redirect === 'function') {
    return res.redirect(302, target);
  }
  return res.status(200).json({ ok: statusParam === 'connected', redirect: target });
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<unknown> {
  if (req.method && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cfg = getSpotifyConfig();
  const supa = getSupabaseServerConfig();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!cfg || !supa || !serviceKey) {
    return redirectToApp(res, 'unconfigured');
  }

  const code = readQueryParam(req, 'code');
  const state = readQueryParam(req, 'state');
  const oauthError = readQueryParam(req, 'error');
  if (oauthError || !code || !state) {
    return redirectToApp(res, 'cancelled');
  }

  const verified = verifyOAuthState(state, cfg.stateSecret);
  if (!verified) {
    return redirectToApp(res, 'invalid_state');
  }

  const host = Array.isArray(req.headers?.host) ? req.headers.host[0] : req.headers?.host;
  const proto = String(req.headers?.['x-forwarded-proto'] || 'https');
  const redirectUri = cfg.redirectUri || (host ? `${proto}://${host}/api/connectors/spotify/callback` : '');
  if (!redirectUri) {
    return redirectToApp(res, 'error');
  }

  const tokens = await exchangeSpotifyCode({
    code,
    redirectUri,
    clientId: cfg.clientId,
    clientSecret: cfg.clientSecret
  });
  if (!tokens) {
    return redirectToApp(res, 'error');
  }

  const upsertRes = await fetch(
    `${supa.url}/rest/v1/user_connectors?on_conflict=user_id,provider`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: 'resolution=merge-duplicates'
      },
      body: JSON.stringify({
        user_id: verified.uid,
        provider: 'spotify',
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        expires_at: tokens.expires_at,
        scope: tokens.scope
      })
    }
  );

  return redirectToApp(res, upsertRes.ok ? 'connected' : 'error');
}
