import { normaliseSignals } from './signals.js';

/**
 * Deterministic offline prompt generator so Demo Mode always works
 * with zero API key and zero login.
 */
export function buildOfflinePrompts(rawSignals) {
  const s = normaliseSignals(rawSignals);
  const summaryParts = [];

  if (s.health.sleepHours < 6.5) {
    summaryParts.push(`You started on ${s.health.sleepHours}h of sleep`);
  } else if (s.health.sleepHours >= 8) {
    summaryParts.push(`You had a solid ${s.health.sleepHours}h of sleep`);
  } else {
    summaryParts.push(`You slept ${s.health.sleepHours}h`);
  }

  if (s.google.meetingsCount >= 4) {
    summaryParts.push(`moved through ${s.google.meetingsCount} meetings (${s.google.meetingHours}h)`);
  } else if (s.google.meetingsCount > 0) {
    const label = s.google.meetingsCount === 1 ? '1 meeting' : `${s.google.meetingsCount} meetings`;
    summaryParts.push(`had ${label}`);
  } else {
    summaryParts.push('kept the calendar clear of meetings');
  }

  if (s.health.workout) {
    summaryParts.push(`fit in ${s.health.workout.toLowerCase()}`);
  } else if (s.health.steps >= 8000) {
    summaryParts.push(`walked ${s.health.steps.toLocaleString('en-GB')} steps`);
  }

  if (s.spotify.listeningMinutes >= 45) {
    summaryParts.push(`and spent ${s.spotify.listeningMinutes} min with ${s.spotify.topVibe} tracks`);
  }

  const daySnapshot = `${summaryParts.join(', ')}.`;

  const energyQuestion =
    s.health.sleepHours < 6.5
      ? 'Running on a shorter night, how did your energy hold up?'
      : s.google.meetingsCount >= 4
        ? 'After a meeting-heavy stretch, how is your headspace now?'
        : 'How did today feel overall?';

  const paceOptions =
    s.google.meetingsCount >= 3
      ? ['Steady', 'A bit stretched', 'Surprisingly calm', 'Ready to switch off']
      : ['Unrushed', 'Focused', 'Scattered', 'Restorative'];

  const anchorLabel =
    s.google.bookings[0] ||
    s.google.events[0] ||
    s.health.workout ||
    (s.spotify.artists[0] ? `Listening to ${s.spotify.artists[0]}` : 'A quiet pocket of time');

  const prompts = [
    {
      id: 'energy',
      question: energyQuestion,
      mode: 'single',
      options: ['Light', 'Steady', 'Tired', 'Drained']
    },
    {
      id: 'pace',
      question: 'Which word fits the pace of today?',
      mode: 'single',
      options: paceOptions
    },
    {
      id: 'highlights',
      question: `Anything worth keeping from today (around ${anchorLabel})?`,
      mode: 'multi',
      options: [
        anchorLabel,
        s.health.steps >= 7000 ? 'Got outside for a walk' : 'Took a proper break',
        s.spotify.listeningMinutes > 0 ? `${capFirst(s.spotify.topVibe)} soundtrack helped` : 'Quiet background',
        'Finished on time'
      ]
    }
  ];

  return {
    source: 'offline',
    daySnapshot,
    prompts
  };
}

/**
 * Calls POST /api/prompts and falls back cleanly to deterministic prompts
 * when offline, static-hosted, or when no GEMINI_API_KEY is configured.
 */
export async function generatePromptsForSignals(signals) {
  const normalised = normaliseSignals(signals);
  try {
    const response = await fetch('/api/prompts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ signals: normalised })
    });

    if (!response.ok) {
      return buildOfflinePrompts(normalised);
    }

    const data = await response.json();
    if (!data || !data.daySnapshot || !Array.isArray(data.prompts) || data.prompts.length === 0) {
      return buildOfflinePrompts(normalised);
    }

    return {
      source: data.source || 'offline',
      model: data.model || null,
      daySnapshot: String(data.daySnapshot),
      prompts: data.prompts.slice(0, 3)
    };
  } catch {
    return buildOfflinePrompts(normalised);
  }
}

function capFirst(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}
