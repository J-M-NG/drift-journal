import type { RawSignalInput, SignalMoment, SignalSnapshot } from '../types';

/**
 * Provider-agnostic daily signal snapshot schema and helpers.
 * Phase 1 uses mock/editable snapshots; Phase 2 plugs in live OAuth/sync adapters.
 */

export function createEmptySignals(date: string): SignalSnapshot {
  return {
    date,
    google: {
      meetingsCount: 0,
      meetingHours: 0,
      events: [],
      bookings: []
    },
    spotify: {
      listeningMinutes: 0,
      topVibe: 'quiet',
      artists: []
    },
    health: {
      sleepHours: 7.5,
      workout: '',
      steps: 4000
    }
  };
}

export function normaliseSignals(
  raw?: RawSignalInput | null,
  fallbackDate = '2026-11-26'
): SignalSnapshot {
  const base = createEmptySignals(raw?.date || fallbackDate);
  const google = raw?.google || {};
  const spotify = raw?.spotify || {};
  const health = raw?.health || {};

  return {
    date: String(raw?.date || base.date),
    google: {
      meetingsCount: Math.max(0, Number(google.meetingsCount) || 0),
      meetingHours: Math.max(0, Number(google.meetingHours) || 0),
      events: toStringList(google.events),
      bookings: toStringList(google.bookings)
    },
    spotify: {
      listeningMinutes: Math.max(0, Number(spotify.listeningMinutes) || 0),
      topVibe: String(spotify.topVibe || 'quiet').trim() || 'quiet',
      artists: toStringList(spotify.artists)
    },
    health: {
      sleepHours: clampNumber(Number(health.sleepHours), 0, 24, 7.5),
      workout: String(health.workout || '').trim(),
      steps: Math.max(0, Math.round(Number(health.steps) || 0))
    }
  };
}

export function describeSignalsPlainly(signals?: RawSignalInput | null): string {
  const s = normaliseSignals(signals);
  const parts: string[] = [];

  if (s.google.meetingsCount > 0) {
    const meetingLabel =
      s.google.meetingsCount === 1 ? '1 meeting' : `${s.google.meetingsCount} meetings`;
    parts.push(`${meetingLabel} (${s.google.meetingHours}h)`);
  } else {
    parts.push('a meeting-free calendar');
  }

  if (s.google.bookings.length > 0) {
    parts.push(s.google.bookings[0]);
  } else if (s.google.events.length > 0) {
    parts.push(s.google.events[0]);
  }

  if (s.health.workout) {
    parts.push(s.health.workout.toLowerCase());
  }

  if (s.spotify.listeningMinutes > 0) {
    parts.push(`${s.spotify.listeningMinutes} min of ${s.spotify.topVibe} listening`);
  }

  return parts.join(', ');
}

export function listSignalBullets(signals?: RawSignalInput | null): string[] {
  const s = normaliseSignals(signals);
  const bullets: string[] = [];

  if (s.google.meetingsCount > 0) {
    const meetingLabel =
      s.google.meetingsCount === 1 ? '1 meeting' : `${s.google.meetingsCount} meetings`;
    bullets.push(`${meetingLabel} (${s.google.meetingHours}h)`);
  } else {
    bullets.push('Meeting-free calendar');
  }

  for (const booking of s.google.bookings) {
    bullets.push(booking);
  }
  if (s.google.bookings.length === 0 && s.google.events.length > 0) {
    bullets.push(s.google.events[0]);
  }

  if (s.health.workout) {
    bullets.push(s.health.workout);
  } else if (s.health.steps > 0) {
    bullets.push(`${s.health.steps.toLocaleString('en-GB')} steps`);
  }

  if (s.spotify.listeningMinutes > 0) {
    bullets.push(`${s.spotify.listeningMinutes} min of ${s.spotify.topVibe} listening`);
  }

  return bullets;
}

export function listSignalMoments(signals?: RawSignalInput | null): SignalMoment[] {
  const s = normaliseSignals(signals);
  const moments: SignalMoment[] = [];

  if (s.health.sleepHours > 0) {
    moments.push({ kind: 'sleep', label: `${s.health.sleepHours}h sleep` });
  }

  if (s.google.meetingsCount > 0) {
    const meetingLabel =
      s.google.meetingsCount === 1 ? '1 meeting' : `${s.google.meetingsCount} meetings`;
    moments.push({ kind: 'calendar', label: `${meetingLabel} (${s.google.meetingHours}h)` });
  } else {
    moments.push({ kind: 'calendar', label: 'No meetings' });
  }

  const booking = s.google.bookings[0] || s.google.events[0];
  if (booking) {
    moments.push({ kind: 'event', label: booking });
  }

  if (s.health.workout) {
    moments.push({ kind: 'activity', label: s.health.workout });
  } else if (s.health.steps > 0) {
    moments.push({ kind: 'activity', label: `${s.health.steps.toLocaleString('en-GB')} steps` });
  }

  if (s.spotify.listeningMinutes > 0) {
    moments.push({
      kind: 'music',
      label: `${s.spotify.listeningMinutes} min ${s.spotify.topVibe}`
    });
  }

  return moments;
}

function toStringList(value: string[] | string | null | undefined): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (Number.isNaN(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}
