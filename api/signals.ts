import { buildOfflinePrompts } from '../src/services/prompts';
import { normaliseSignals } from '../src/services/signals';
import type {
  ApiRequest,
  ApiResponse,
  RawGoogleSignals,
  RawHealthSignals,
  RawSpotifySignals
} from '../src/types';

export interface SignalsRequestBody {
  date?: unknown;
  google?: RawGoogleSignals;
  spotify?: RawSpotifySignals;
  health?: RawHealthSignals;
  sleepHours?: number | string | null;
  steps?: number | string | null;
  workout?: string | null;
}

/**
 * Phase 2 ingestion endpoint (e.g. Apple Health via iOS Shortcuts).
 * Expects Authorization: Bearer <DRIFT_SYNC_TOKEN> when DRIFT_SYNC_TOKEN is set.
 */
export default async function handler(
  req: ApiRequest<SignalsRequestBody>,
  res: ApiResponse
): Promise<unknown> {
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const expectedToken = process.env.DRIFT_SYNC_TOKEN;
  if (expectedToken) {
    const auth = req.headers?.authorization || '';
    if (auth !== `Bearer ${expectedToken}`) {
      return res.status(401).json({ error: 'Unauthorised' });
    }
  }

  const body: SignalsRequestBody = req.body || {};
  const today = new Date().toISOString().slice(0, 10);
  const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : today;

  const signals = normaliseSignals(
    {
      date,
      google: body.google || {},
      spotify: body.spotify || {},
      health: {
        sleepHours: body.sleepHours ?? body.health?.sleepHours,
        steps: body.steps ?? body.health?.steps,
        workout: body.workout ?? body.health?.workout
      }
    },
    date
  );

  const generated = buildOfflinePrompts(signals);

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const userId = process.env.DRIFT_SYNC_USER_ID;

  let persisted = false;
  if (supabaseUrl && serviceKey && userId) {
    const endpoint = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/entries?on_conflict=user_id,entry_date`;
    const upsertRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: 'resolution=merge-duplicates'
      },
      body: JSON.stringify({
        user_id: userId,
        entry_date: date,
        signals,
        day_snapshot: generated.daySnapshot,
        prompts: generated.prompts,
        prompt_source: generated.source
      })
    });
    persisted = upsertRes.ok;
  }

  return res.status(200).json({
    ok: true,
    date,
    persisted,
    signals,
    prompts: generated.prompts
  });
}
