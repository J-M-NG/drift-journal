import { buildOfflinePrompts, normaliseQuestionPrefs } from '../src/services/prompts';
import { normaliseSignals } from '../src/services/signals';
import type {
  ApiRequest,
  ApiResponse,
  PromptItem,
  QuestionPrefs,
  RawQuestionPrefs,
  RawSignalInput,
  SignalSnapshot
} from '../src/types';

export interface RecentContextItem {
  date: string;
  mood?: string;
  eveningTags?: string[];
  note?: string;
}

export interface PromptsRequestBody {
  signals?: RawSignalInput;
  preferences?: RawQuestionPrefs;
  recentContext?: RecentContextItem[];
}

interface GeminiCandidatePart {
  text?: string;
}

interface GeminiResponsePayload {
  candidates?: Array<{
    content?: {
      parts?: GeminiCandidatePart[];
    };
  }>;
}

interface ParsedGeminiPrompts {
  daySnapshot?: unknown;
  prompts?: PromptItem[];
}

const DEFAULT_MODEL = 'gemini-2.5-flash-lite';
const MAX_PAYLOAD_CHARS = 16_000;
const REQUEST_TIMEOUT_MS = 8_000;

function buildSystemPrompt(prefs: QuestionPrefs): string {
  return [
    'You write calm, low-effort daily journal check-ins in British English.',
    'Never use emojis or em dashes. Keep 24-hour times.',
    'Given a JSON snapshot of passive daily signals (Google, Spotify, Health), return JSON with:',
    '- daySnapshot: 1 short, gentle sentence summarising the day in second person ("You...").',
    `- prompts: an array of exactly ${prefs.questionCount} tap-first prompts focusing on [${prefs.questionTypes.join(', ')}], each with { id, question, mode ("single" or "multi"), options (3 to 4 short chip labels) }.`
  ].join(' ');
}

function sanitiseSignalsForApi(signals: SignalSnapshot): SignalSnapshot {
  const clampStr = (s: unknown, max = 80): string => String(s || '').trim().slice(0, max);
  const clampList = (arr: unknown): string[] =>
    Array.isArray(arr) ? arr.slice(0, 6).map((x) => clampStr(x)) : [];
  return {
    date: clampStr(signals.date, 10),
    google: {
      meetingsCount: signals.google.meetingsCount,
      meetingHours: signals.google.meetingHours,
      events: clampList(signals.google.events),
      bookings: clampList(signals.google.bookings)
    },
    spotify: {
      listeningMinutes: signals.spotify.listeningMinutes,
      topVibe: clampStr(signals.spotify.topVibe, 40),
      artists: clampList(signals.spotify.artists)
    },
    health: {
      sleepHours: signals.health.sleepHours,
      workout: clampStr(signals.health.workout, 60),
      steps: signals.health.steps
    }
  };
}

export default async function handler(
  req: ApiRequest<PromptsRequestBody>,
  res: ApiResponse
): Promise<unknown> {
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawBodyStr = JSON.stringify(req.body || {});
  if (rawBodyStr.length > MAX_PAYLOAD_CHARS) {
    return res.status(413).json({ error: 'Request payload too large' });
  }

  const signals = sanitiseSignalsForApi(normaliseSignals(req.body?.signals || {}));
  const prefs = normaliseQuestionPrefs(req.body?.preferences || {});
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;

  if (!apiKey) {
    return res.status(200).json(buildOfflinePrompts(signals, prefs));
  }

  const recentContext = Array.isArray(req.body?.recentContext)
    ? req.body.recentContext.slice(0, 4).map((item) => ({
        date: String(item.date || '').slice(0, 10),
        mood: String(item.mood || '').slice(0, 30),
        eveningTags: Array.isArray(item.eveningTags) ? item.eveningTags.slice(0, 4).map(String) : [],
        note: String(item.note || '').slice(0, 160)
      }))
    : [];

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildSystemPrompt(prefs) }]
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Daily signal snapshot:\n${JSON.stringify(signals)}${
                  recentContext.length > 0
                    ? `\n\nRecent days for gentle continuity (do not repeat yesterday's wording):\n${JSON.stringify(recentContext)}`
                    : ''
                }`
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
      return res.status(200).json(buildOfflinePrompts(signals, prefs));
    }

    const payload = (await response.json()) as GeminiResponsePayload;
    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return res.status(200).json(buildOfflinePrompts(signals, prefs));
    }

    const parsed = JSON.parse(text) as ParsedGeminiPrompts;
    if (!parsed?.daySnapshot || !Array.isArray(parsed?.prompts) || parsed.prompts.length === 0) {
      return res.status(200).json(buildOfflinePrompts(signals, prefs));
    }

    return res.status(200).json({
      source: 'gemini',
      model,
      daySnapshot: String(parsed.daySnapshot),
      prompts: parsed.prompts.slice(0, prefs.questionCount)
    });
  } catch {
    return res.status(200).json(buildOfflinePrompts(signals, prefs));
  }
}
