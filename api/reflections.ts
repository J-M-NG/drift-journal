import { buildOfflineReflection } from '../src/services/memory';
import { normaliseSignals } from '../src/services/signals';
import {
  extractBearerToken,
  getAuthenticatedUserId,
  saveWeeklyReflectionToSupabase
} from './_lib/memory-store';
import type { ApiRequest, ApiResponse, JournalEntry } from '../src/types';

const DEFAULT_MODEL = 'gemini-2.5-flash-lite';
const MAX_PAYLOAD_CHARS = 24_000;
const REQUEST_TIMEOUT_MS = 8_000;

export interface ReflectionsRequestBody {
  entries?: Partial<JournalEntry>[];
}

function normaliseEntries(rawEntries: Partial<JournalEntry>[] | undefined): JournalEntry[] {
  if (!Array.isArray(rawEntries)) return [];
  return rawEntries.slice(0, 7).map((entry) => {
    const date = typeof entry.date === 'string' ? entry.date.slice(0, 10) : '';
    return {
      date,
      signals: normaliseSignals(entry.signals || {}, date),
      daySnapshot: String(entry.daySnapshot || '').slice(0, 200),
      prompts: [],
      promptSource: 'offline',
      mood: String(entry.mood || '').slice(0, 40),
      answers: entry.answers || {},
      eveningTags: Array.isArray(entry.eveningTags) ? entry.eveningTags.slice(0, 8).map(String) : [],
      note: String(entry.note || '').slice(0, 500),
      pingTime: String(entry.pingTime || '15:42'),
      photo: null,
      savedAt: entry.savedAt || date || null
    };
  });
}

async function persistIfAuthenticated(
  req: ApiRequest<ReflectionsRequestBody>,
  reflection: {
    weekStart: string;
    weekEnd: string;
    title: string;
    letter: string;
    source: string;
    generatedAt: string;
  }
): Promise<void> {
  const token = extractBearerToken(req.headers?.authorization);
  if (!token) return;
  const userId = await getAuthenticatedUserId(token);
  if (!userId) return;
  await saveWeeklyReflectionToSupabase(token, userId, reflection);
}

export default async function handler(
  req: ApiRequest<ReflectionsRequestBody>,
  res: ApiResponse
): Promise<unknown> {
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawBody = JSON.stringify(req.body || {});
  if (rawBody.length > MAX_PAYLOAD_CHARS) {
    return res.status(413).json({ error: 'Request payload too large' });
  }

  const entries = normaliseEntries(req.body?.entries);
  const offline = buildOfflineReflection(entries);
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;

  if (!apiKey || entries.length === 0) {
    await persistIfAuthenticated(req, offline);
    return res.status(200).json(offline);
  }

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: [
                'Write a calm, observant weekly reflection letter in British English in second person ("you").',
                'Never use emojis or em dashes. Keep 24-hour times.',
                'Return JSON with { title, letter } where letter is 3 short paragraphs separated by double newlines.'
              ].join(' ')
            }
          ]
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Week entries:\n${JSON.stringify(
                  entries.map((e) => ({
                    date: e.date,
                    mood: e.mood,
                    tags: e.eveningTags,
                    note: e.note,
                    signals: e.signals
                  }))
                )}`
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.5,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!response.ok) {
      await persistIfAuthenticated(req, offline);
      return res.status(200).json(offline);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      await persistIfAuthenticated(req, offline);
      return res.status(200).json(offline);
    }

    const parsed = JSON.parse(text) as { title?: string; letter?: string };
    if (!parsed?.letter) {
      await persistIfAuthenticated(req, offline);
      return res.status(200).json(offline);
    }

    const result = {
      ...offline,
      title: parsed.title ? String(parsed.title) : offline.title,
      letter: String(parsed.letter),
      source: 'gemini',
      generatedAt: new Date().toISOString()
    };
    await persistIfAuthenticated(req, result);
    return res.status(200).json(result);
  } catch {
    await persistIfAuthenticated(req, offline);
    return res.status(200).json(offline);
  }
}
