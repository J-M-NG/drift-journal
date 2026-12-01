import { formatLongDate } from '../../src/utils/dates';
import type { JournalEntry, SignalSnapshot } from '../../src/types';

const EMBED_MODEL = 'text-embedding-004';
const REQUEST_TIMEOUT_MS = 8_000;

export interface VectorMatchedEntry {
  entry_date: string;
  mood: string;
  note: string;
  day_snapshot: string;
  evening_tags: string[];
  signals: SignalSnapshot;
  similarity: number;
}

export function getSupabaseServerConfig(): { url: string; anonKey: string } | null {
  const url = String(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const anonKey = String(process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function extractBearerToken(authHeader: string | string[] | undefined): string | null {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!raw || !raw.startsWith('Bearer ')) return null;
  const token = raw.slice('Bearer '.length).trim();
  return token || null;
}

export function buildEntryDocument(entry: Partial<JournalEntry>): string {
  const parts: string[] = [];
  if (entry.date) parts.push(`Date: ${formatLongDate(entry.date)} (${entry.date})`);
  if (entry.mood) parts.push(`Mood: ${entry.mood}`);
  if (entry.eveningTags?.length) parts.push(`Tags: ${entry.eveningTags.join(', ')}`);
  if (entry.note?.trim()) parts.push(`Note: ${entry.note.trim()}`);
  if (entry.daySnapshot?.trim()) parts.push(`Snapshot: ${entry.daySnapshot.trim()}`);

  const s = entry.signals;
  if (s) {
    const signalBits: string[] = [];
    if (s.google?.meetingsCount) {
      signalBits.push(`${s.google.meetingsCount} meetings (${s.google.meetingHours}h)`);
    }
    if (s.google?.events?.length) signalBits.push(`Events: ${s.google.events.join(', ')}`);
    if (s.google?.bookings?.length) signalBits.push(`Plans: ${s.google.bookings.join(', ')}`);
    if (s.spotify?.topVibe) signalBits.push(`Music vibe: ${s.spotify.topVibe}`);
    if (s.spotify?.artists?.length) signalBits.push(`Artists: ${s.spotify.artists.join(', ')}`);
    if (s.health?.sleepHours) signalBits.push(`Sleep: ${s.health.sleepHours}h`);
    if (s.health?.workout) signalBits.push(`Workout: ${s.health.workout}`);
    if (s.health?.steps) signalBits.push(`Steps: ${s.health.steps}`);
    if (signalBits.length > 0) parts.push(`Signals: ${signalBits.join('; ')}`);
  }

  return parts.join('\n').slice(0, 3_000);
}

export async function embedText(text: string): Promise<number[] | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  const clean = text.trim();
  if (!apiKey || !clean) return null;

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${EMBED_MODEL}:embedContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        model: `models/${EMBED_MODEL}`,
        content: { parts: [{ text: clean }] },
        outputDimensionality: 768
      })
    });

    if (!response.ok) return null;
    const payload = (await response.json()) as { embedding?: { values?: number[] } };
    const values = payload?.embedding?.values;
    if (!Array.isArray(values) || values.length !== 768) return null;
    return values;
  } catch {
    return null;
  }
}

export async function getAuthenticatedUserId(accessToken: string): Promise<string | null> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.url}/auth/v1/user`, {
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${accessToken}`
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string };
    return data?.id || null;
  } catch {
    return null;
  }
}

export async function upsertEntryEmbedding(
  accessToken: string,
  userId: string,
  entryDate: string,
  embedding: number[]
): Promise<boolean> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) return false;
  try {
    const vectorLiteral = `[${embedding.join(',')}]`;
    const res = await fetch(
      `${cfg.url}/rest/v1/entries?user_id=eq.${encodeURIComponent(userId)}&entry_date=eq.${encodeURIComponent(entryDate)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.anonKey,
          Authorization: `Bearer ${accessToken}`
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        body: JSON.stringify({
          embedding: vectorLiteral,
          embedded_at: new Date().toISOString()
        })
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function matchEntriesByVector(
  accessToken: string,
  queryEmbedding: number[],
  matchCount = 4
): Promise<VectorMatchedEntry[]> {
  const cfg = getSupabaseServerConfig();
  if (!cfg) return [];
  try {
    const res = await fetch(`${cfg.url}/rest/v1/rpc/match_entries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.anonKey,
        Authorization: `Bearer ${accessToken}`
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        query_embedding: `[${queryEmbedding.join(',')}]`,
        match_count: matchCount,
        match_threshold: 0.3
      })
    });
    if (!res.ok) return [];
    const data = (await res.json()) as VectorMatchedEntry[];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function saveWeeklyReflectionToSupabase(
  accessToken: string,
  userId: string,
  reflection: {
    weekStart: string;
    weekEnd: string;
    title: string;
    letter: string;
    source: string;
    generatedAt: string;
  }
): Promise<boolean> {
  const cfg = getSupabaseServerConfig();
  if (!cfg || !reflection.weekStart) return false;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/weekly_reflections?on_conflict=user_id,week_start`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg.anonKey,
          Authorization: `Bearer ${accessToken}`,
          Prefer: 'resolution=merge-duplicates'
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        body: JSON.stringify({
          user_id: userId,
          week_start: reflection.weekStart,
          week_end: reflection.weekEnd,
          title: reflection.title,
          letter: reflection.letter,
          source: reflection.source,
          generated_at: reflection.generatedAt
        })
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}
