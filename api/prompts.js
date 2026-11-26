import { buildOfflinePrompts, normaliseQuestionPrefs } from '../src/services/prompts.js';
import { normaliseSignals } from '../src/services/signals.js';

const DEFAULT_MODEL = 'gemini-2.5-flash-lite';

function buildSystemPrompt(prefs) {
  return [
    'You write calm, low-effort daily journal check-ins in British English.',
    'Never use emojis or em dashes. Keep 24-hour times.',
    `Given a JSON snapshot of passive daily signals (Google, Spotify, Health), return JSON with:`,
    `- daySnapshot: 1 short, gentle sentence summarising the day in second person ("You...").`,
    `- prompts: an array of exactly ${prefs.questionCount} tap-first prompts focusing on [${prefs.questionTypes.join(', ')}], each with { id, question, mode ("single" or "multi"), options (3 to 4 short chip labels) }.`
  ].join(' ');
}

export default async function handler(req, res) {
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const signals = normaliseSignals(req.body?.signals || {});
  const prefs = normaliseQuestionPrefs(req.body?.preferences || {});
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;

  if (!apiKey) {
    return res.status(200).json(buildOfflinePrompts(signals, prefs));
  }

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildSystemPrompt(prefs) }]
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: `Daily signal snapshot:\n${JSON.stringify(signals)}` }]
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

    const payload = await response.json();
    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      return res.status(200).json(buildOfflinePrompts(signals, prefs));
    }

    const parsed = JSON.parse(text);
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
