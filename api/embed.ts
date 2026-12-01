import {
  buildEntryDocument,
  embedText,
  extractBearerToken,
  getAuthenticatedUserId,
  upsertEntryEmbedding
} from './_lib/memory-store';
import type { ApiRequest, ApiResponse, JournalEntry } from '../src/types';

export interface EmbedRequestBody {
  entry?: Partial<JournalEntry>;
}

const MAX_PAYLOAD_CHARS = 16_000;

export default async function handler(
  req: ApiRequest<EmbedRequestBody>,
  res: ApiResponse
): Promise<unknown> {
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawBody = JSON.stringify(req.body || {});
  if (rawBody.length > MAX_PAYLOAD_CHARS) {
    return res.status(413).json({ error: 'Request payload too large' });
  }

  const entry = req.body?.entry;
  if (!entry?.date) {
    return res.status(400).json({ error: 'Entry with date is required' });
  }

  const token = extractBearerToken(req.headers?.authorization);
  if (!token) {
    return res.status(200).json({ ok: true, embedded: false, reason: 'no_session' });
  }

  const userId = await getAuthenticatedUserId(token);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorised' });
  }

  const doc = buildEntryDocument(entry);
  const embedding = await embedText(doc);
  if (!embedding) {
    return res.status(200).json({ ok: true, embedded: false, reason: 'embedding_unavailable' });
  }

  const persisted = await upsertEntryEmbedding(token, userId, entry.date, embedding);
  return res.status(200).json({ ok: true, embedded: persisted });
}
