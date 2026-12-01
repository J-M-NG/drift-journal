import { buildOfflineAskAnswer, searchJournalEntries } from '../src/services/memory';
import { normaliseSignals } from '../src/services/signals';
import {
  embedText,
  extractBearerToken,
  getAuthenticatedUserId,
  matchEntriesByVector
} from './_lib/memory-store';
import type { ApiRequest, ApiResponse, AskCitation, JournalEntry } from '../src/types';

const DEFAULT_MODEL = 'gemini-2.5-flash-lite';
const MAX_PAYLOAD_CHARS = 32_000;
const REQUEST_TIMEOUT_MS = 8_000;

export interface AskRequestBody {
  query?: string;
  entries?: Partial<JournalEntry>[];
}

function normaliseEntries(rawEntries: Partial<JournalEntry>[] | undefined): JournalEntry[] {
  if (!Array.isArray(rawEntries)) return [];
  return rawEntries.slice(0, 21).map((entry) => {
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

export default async function handler(
  req: ApiRequest<AskRequestBody>,
  res: ApiResponse
): Promise<unknown> {
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawBody = JSON.stringify(req.body || {});
  if (rawBody.length > MAX_PAYLOAD_CHARS) {
    return res.status(413).json({ error: 'Request payload too large' });
  }

  const query = String(req.body?.query || '').trim().slice(0, 300);
  let entries = normaliseEntries(req.body?.entries);

  if (!query) {
    return res.status(400).json({ error: 'Query is required' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  let citations: AskCitation[] = [];

  // If authenticated with Supabase + Gemini key, retrieve semantic matches via pgvector
  const token = extractBearerToken(req.headers?.authorization);
  if (token && apiKey) {
    const userId = await getAuthenticatedUserId(token);
    if (userId) {
      const queryEmbedding = await embedText(query);
      if (queryEmbedding) {
        const vectorMatches = await matchEntriesByVector(token, queryEmbedding, 4);
        if (vectorMatches.length > 0) {
          entries = vectorMatches.map((row) => ({
            date: row.entry_date,
            signals: normaliseSignals(row.signals || {}, row.entry_date),
            daySnapshot: row.day_snapshot || '',
            prompts: [],
            promptSource: 'offline',
            mood: row.mood || '',
            answers: {},
            eveningTags: row.evening_tags || [],
            note: row.note || '',
            pingTime: '15:42',
            photo: null,
            savedAt: row.entry_date
          }));
          citations = vectorMatches.map((row) => ({
            date: row.entry_date,
            mood: row.mood || 'Unmarked',
            snippet: row.note?.trim() || row.day_snapshot?.trim() || 'Logged check-in',
            score: Math.round(row.similarity * 100) / 100
          }));
        }
      }
    }
  }

  if (citations.length === 0) {
    citations = searchJournalEntries(query, entries, 3);
  }

  if (!apiKey || entries.length === 0) {
    return res.status(200).json(buildOfflineAskAnswer(query, entries));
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
                'You are Drift, a calm personal journal memory assistant.',
                'Answer in British English using second person ("you").',
                'Never use emojis or em dashes. Keep 24-hour times.',
                'Cite specific dates (e.g. 24 November 2026) grounded strictly in the provided entries.',
                'Keep the answer concise (2 to 4 sentences).'
              ].join(' ')
            }
          ]
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Question: ${query}\n\nJournal entries:\n${JSON.stringify(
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
          temperature: 0.4
        }
      })
    });

    if (!response.ok) {
      return res.status(200).json(buildOfflineAskAnswer(query, entries));
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const answer = payload?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!answer) {
      return res.status(200).json(buildOfflineAskAnswer(query, entries));
    }

    return res.status(200).json({
      query,
      answer,
      source: 'gemini',
      citations
    });
  } catch {
    return res.status(200).json(buildOfflineAskAnswer(query, entries));
  }
}
