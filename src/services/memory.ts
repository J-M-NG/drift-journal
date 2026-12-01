import { getAccessToken } from './supabase';
import { formatLongDate } from '../utils/dates';
import type { AskCitation, AskResult, JournalEntry, WeeklyReflection } from '../types';

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'but', 'by', 'did', 'do', 'does',
  'for', 'from', 'had', 'has', 'have', 'how', 'i', 'in', 'is', 'it', 'last', 'me', 'my',
  'of', 'on', 'or', 'our', 'past', 'recently', 'some', 'that', 'the', 'their', 'them',
  'this', 'to', 'was', 'week', 'weeks', 'what', 'when', 'where', 'which', 'who', 'why',
  'with', 'would', 'you', 'your'
]);

const CONCEPT_EXPANSIONS: Record<string, string[]> = {
  tired: ['drained', 'sleep', 'stretched', 'rushed', 'early', 'screen'],
  sleep: ['sleep', 'night', 'drained', 'light', 'rest', 'hours'],
  energy: ['light', 'steady', 'drained', 'mood', 'sleep', 'workout'],
  exercise: ['workout', 'walk', 'run', 'bouldering', 'steps', 'moved'],
  workout: ['workout', 'walk', 'run', 'bouldering', 'steps', 'moved'],
  music: ['spotify', 'ambient', 'jazz', 'folk', 'electronic', 'lo-fi', 'listening'],
  work: ['meetings', 'planning', 'review', 'stand-up', 'sync', 'triage', 'focus'],
  meetings: ['meetings', 'calls', 'planning', 'review', 'sync', 'triage'],
  friends: ['social', 'dinner', 'sam', 'family', 'roast', 'coffee'],
  calm: ['quiet', 'unrushed', 'light', 'steady', 'ambient', 'walk']
};

function tokenise(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word));
}

function expandTerms(terms: string[]): string[] {
  const expanded = new Set(terms);
  for (const term of terms) {
    const related = CONCEPT_EXPANSIONS[term];
    if (related) {
      for (const rel of related) expanded.add(rel);
    }
  }
  return [...expanded];
}

function buildEntrySearchText(day: JournalEntry): string {
  const answerValues = Object.values(day.answers || {}).flat();
  return [
    day.date,
    formatLongDate(day.date),
    day.mood,
    day.note,
    day.daySnapshot,
    ...(day.eveningTags || []),
    ...answerValues,
    ...(day.signals?.google?.events || []),
    ...(day.signals?.google?.bookings || []),
    day.signals?.spotify?.topVibe || '',
    ...(day.signals?.spotify?.artists || []),
    day.signals?.health?.workout || '',
    day.signals?.health?.sleepHours ? `${day.signals.health.sleepHours}h sleep` : '',
    day.signals?.google?.meetingsCount ? `${day.signals.google.meetingsCount} meetings` : ''
  ]
    .filter(Boolean)
    .join(' ');
}

function buildSnippet(day: JournalEntry): string {
  if (day.note && day.note.trim()) {
    return day.note.trim();
  }
  if (day.daySnapshot && day.daySnapshot.trim()) {
    return day.daySnapshot.trim();
  }
  const bits: string[] = [];
  if (day.mood) bits.push(`Felt ${day.mood.toLowerCase()}`);
  if (day.signals?.health?.workout) bits.push(day.signals.health.workout);
  if (day.signals?.google?.bookings?.length) bits.push(day.signals.google.bookings[0]);
  return bits.join('. ') || 'Logged check-in';
}

export function searchJournalEntries(query: string, days: JournalEntry[], limit = 4): AskCitation[] {
  const logged = (days || []).filter((d) => d.savedAt || d.mood || d.note || d.photo);
  if (logged.length === 0) return [];

  const baseTerms = tokenise(query);
  const terms = expandTerms(baseTerms);

  const scored = logged.map((day) => {
    const haystack = buildEntrySearchText(day).toLowerCase();
    let score = 0;
    for (const term of baseTerms) {
      if (haystack.includes(term)) score += 3;
    }
    for (const term of terms) {
      if (!baseTerms.includes(term) && haystack.includes(term)) score += 1;
    }
    if (day.note && day.note.trim()) score += 0.5;
    return { day, score };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.day.date.localeCompare(a.day.date);
  });

  const matching = scored.filter((item) => item.score > 0.5);
  const chosen = (matching.length > 0 ? matching : scored).slice(0, limit);

  return chosen.map(({ day, score }) => ({
    date: day.date,
    mood: day.mood || 'Unmarked',
    snippet: buildSnippet(day),
    score: Math.round(score * 10) / 10
  }));
}

export function buildOfflineAskAnswer(query: string, days: JournalEntry[]): AskResult {
  const cleanQuery = query.trim();
  const logged = (days || []).filter((d) => d.savedAt || d.mood || d.note || d.photo);

  if (logged.length === 0) {
    return {
      query: cleanQuery,
      answer: 'There are no saved journal pages yet. Log a couple of days first, then come back to ask across your entries.',
      source: 'offline',
      citations: []
    };
  }

  const citations = searchJournalEntries(cleanQuery, logged, 3);
  if (citations.length === 0) {
    return {
      query: cleanQuery,
      answer: 'Nothing in your saved pages stood out for that question yet.',
      source: 'offline',
      citations: []
    };
  }

  const lines = citations.map((c) => {
    const moodBit = c.mood && c.mood !== 'Unmarked' ? ` (${c.mood})` : '';
    return `On ${formatLongDate(c.date)}${moodBit}: ${c.snippet}`;
  });

  return {
    query: cleanQuery,
    answer: `Across your recent pages, here is what stands out:\n\n${lines.join('\n')}`,
    source: 'offline',
    citations
  };
}

export function buildOfflineReflection(days: JournalEntry[]): WeeklyReflection {
  const sorted = [...(days || [])]
    .filter((d) => d.savedAt || d.mood || d.note || d.photo)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-7);

  if (sorted.length === 0) {
    return {
      weekStart: '',
      weekEnd: '',
      title: 'Weekly reflection',
      letter: 'Log a few days to generate a quiet weekly reflection letter from your entries and signals.',
      source: 'offline',
      generatedAt: new Date().toISOString()
    };
  }

  const weekStart = sorted[0].date;
  const weekEnd = sorted[sorted.length - 1].date;
  const avgSleep = (
    sorted.reduce((sum, d) => sum + (Number(d.signals?.health?.sleepHours) || 0), 0) / sorted.length
  ).toFixed(1);
  const lightDays = sorted.filter((d) => d.mood === 'Light');
  const drainedDays = sorted.filter((d) => d.mood === 'Drained');
  const workouts = sorted.map((d) => d.signals?.health?.workout).filter(Boolean);
  const vibes = [...new Set(sorted.map((d) => d.signals?.spotify?.topVibe).filter(Boolean))];

  const paragraphs: string[] = [];
  paragraphs.push(
    `Between ${formatLongDate(weekStart)} and ${formatLongDate(weekEnd)}, you checked in on ${sorted.length} ${sorted.length === 1 ? 'day' : 'days'}, averaging ${avgSleep}h of sleep.`
  );

  if (lightDays.length > 0 && drainedDays.length > 0) {
    paragraphs.push(
      `Your energy shifted clearly with your schedule: ${formatLongDate(lightDays[0].date)} felt Light, while heavier meeting days like ${formatLongDate(drainedDays[0].date)} left less room to unwind.`
    );
  } else if (lightDays.length > 0) {
    paragraphs.push(
      `The overall tone leaned Light, especially on days with space away from screens and time outside.`
    );
  } else {
    paragraphs.push(
      `Your pace stayed mostly Steady through the week, with quieter evenings helping balance busier stretches.`
    );
  }

  const detailBits: string[] = [];
  if (workouts.length > 0) {
    detailBits.push(`movement included ${workouts.slice(0, 2).join(' and ')}`);
  }
  if (vibes.length > 0) {
    detailBits.push(`listening leaned toward ${vibes.slice(0, 3).join(', ')}`);
  }
  if (detailBits.length > 0) {
    paragraphs.push(`Across your signals, ${detailBits.join(', while ')}.`);
  }

  paragraphs.push(
    'For the week ahead, protecting one meeting-free evening and getting outside early seems to reliably lift your mood.'
  );

  return {
    weekStart,
    weekEnd,
    title: `Week of ${formatLongDate(weekStart)}`,
    letter: paragraphs.join('\n\n'),
    source: 'offline',
    generatedAt: new Date().toISOString()
  };
}

function sanitiseEntriesForApi(days: JournalEntry[]) {
  return [...days]
    .filter((d) => d.savedAt || d.mood || d.note)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 21)
    .map((d) => ({
      date: d.date,
      mood: d.mood,
      note: (d.note || '').slice(0, 400),
      eveningTags: (d.eveningTags || []).slice(0, 6),
      signals: d.signals
    }));
}

export async function askJournal(query: string, days: JournalEntry[]): Promise<AskResult> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return buildOfflineAskAnswer('', days);
  }

  try {
    const token = await getAccessToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch('/api/ask', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query: cleanQuery,
        entries: sanitiseEntriesForApi(days)
      })
    });
    if (!response.ok) {
      return buildOfflineAskAnswer(cleanQuery, days);
    }
    const payload = (await response.json()) as Partial<AskResult>;
    if (!payload?.answer) {
      return buildOfflineAskAnswer(cleanQuery, days);
    }
    return {
      query: cleanQuery,
      answer: payload.answer,
      source: payload.source || 'offline',
      citations: Array.isArray(payload.citations) ? payload.citations : searchJournalEntries(cleanQuery, days, 3)
    };
  } catch {
    return buildOfflineAskAnswer(cleanQuery, days);
  }
}

export async function generateWeeklyReflection(days: JournalEntry[]): Promise<WeeklyReflection> {
  try {
    const token = await getAccessToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch('/api/reflections', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        entries: sanitiseEntriesForApi(days).slice(0, 7)
      })
    });
    if (!response.ok) {
      return buildOfflineReflection(days);
    }
    const payload = (await response.json()) as Partial<WeeklyReflection>;
    if (!payload?.letter) {
      return buildOfflineReflection(days);
    }
    return {
      weekStart: payload.weekStart || '',
      weekEnd: payload.weekEnd || '',
      title: payload.title || 'Weekly reflection',
      letter: payload.letter,
      source: payload.source || 'offline',
      generatedAt: payload.generatedAt || new Date().toISOString()
    };
  } catch {
    return buildOfflineReflection(days);
  }
}
