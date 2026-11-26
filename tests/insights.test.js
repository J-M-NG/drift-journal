import { describe, expect, it } from 'vitest';
import { buildWeeklyDigestMarkdown, computePersonalInsights } from '../src/services/insights.js';
import { hashPin } from '../src/services/pin-lock.js';
import signalsHandler from '../api/signals.js';

describe('insights, PIN hashing, and /api/signals ingestion', () => {
  it('computes plain-English pattern insights from logged days', () => {
    const insights = computePersonalInsights([
      {
        date: '2026-11-24',
        mood: 'Light',
        savedAt: '2026-11-24T21:00:00Z',
        signals: {
          google: { meetingsCount: 3, meetingHours: 2.5 },
          spotify: { listeningMinutes: 40, topVibe: 'jazz' },
          health: { sleepHours: 7.8, workout: 'Run', steps: 9500 }
        }
      }
    ]);

    expect(insights.length).toBeGreaterThanOrEqual(3);
    expect(insights[0]).toContain('1 out of 1');
  });

  it('builds a weekly digest markdown note', () => {
    const md = buildWeeklyDigestMarkdown([
      { date: '2026-11-24', mood: 'Light', note: 'Great walk.', savedAt: '2026-11-24T21:00:00Z' },
      { date: '2026-11-25', mood: 'Steady', note: 'Quiet evening.', savedAt: '2026-11-25T21:00:00Z' }
    ]);

    expect(md).toContain('type: journal-digest');
    expect(md).toContain('24 November 2026');
    expect(md).toContain('Great walk.');
  });

  it('hashes PINs deterministically with SHA-256', async () => {
    const a = await hashPin('1234');
    const b = await hashPin('1234');
    const c = await hashPin('4321');
    expect(a).toHaveLength(64);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it('accepts Apple Health shortcut payloads on POST /api/signals', async () => {
    const prev = process.env.DRIFT_SYNC_TOKEN;
    delete process.env.DRIFT_SYNC_TOKEN;

    let statusCode = 0;
    let body = null;
    await signalsHandler(
      {
        method: 'POST',
        body: { date: '2026-11-26', sleepHours: 7.8, steps: 9100, workout: 'Evening walk' }
      },
      {
        status(code) {
          statusCode = code;
          return this;
        },
        json(payload) {
          body = payload;
          return this;
        }
      }
    );

    if (prev !== undefined) process.env.DRIFT_SYNC_TOKEN = prev;
    expect(statusCode).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.signals.health.sleepHours).toBe(7.8);
    expect(body.signals.health.workout).toBe('Evening walk');
  });
});
