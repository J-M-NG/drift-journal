import { describe, expect, it } from 'vitest';
import { createEmptySignals, describeSignalsPlainly, normaliseSignals } from '../src/services/signals.js';

describe('signal snapshot schema', () => {
  it('creates empty signals with sensible defaults', () => {
    const empty = createEmptySignals('2026-11-26');
    expect(empty.date).toBe('2026-11-26');
    expect(empty.google.meetingsCount).toBe(0);
    expect(empty.health.sleepHours).toBe(7.5);
  });

  it('normalises comma-separated strings and clamps sleep hours', () => {
    const normalised = normaliseSignals({
      date: '2026-11-26',
      google: { meetingsCount: -2, bookings: 'Pottery, Dentist' },
      health: { sleepHours: 30, steps: 8420.6 }
    });

    expect(normalised.google.meetingsCount).toBe(0);
    expect(normalised.google.bookings).toEqual(['Pottery', 'Dentist']);
    expect(normalised.health.sleepHours).toBe(24);
    expect(normalised.health.steps).toBe(8421);
  });

  it('describes signals in plain British English', () => {
    const text = describeSignalsPlainly({
      date: '2026-11-26',
      google: { meetingsCount: 1, meetingHours: 0.5, bookings: ['Dinner at 19:30'] },
      spotify: { listeningMinutes: 40, topVibe: 'jazz' },
      health: { workout: 'Morning run' }
    });

    expect(text).toContain('1 meeting (0.5h)');
    expect(text).toContain('Dinner at 19:30');
    expect(text).toContain('morning run');
  });
});
