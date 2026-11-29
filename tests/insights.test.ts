import { describe, expect, it } from 'vitest';
import { buildWeeklyDigestMarkdown, computePersonalInsights } from '../src/services/insights';
import { hashPin } from '../src/services/pin-lock';
import signalsHandler from '../api/signals';
import type { ApiResponse, JournalEntry, SignalSnapshot } from '../src/types';

interface SignalsApiResponseBody {
  ok: boolean;
  signals: SignalSnapshot;
}

function isSignalsApiResponseBody(value: unknown): value is SignalsApiResponseBody {
  return typeof value === 'object' && value !== null && 'ok' in value && 'signals' in value;
}

function makeSignals(date: string): SignalSnapshot {
  return {
    date,
    google: { meetingsCount: 0, meetingHours: 0, events: [], bookings: [] },
    spotify: { listeningMinutes: 0, topVibe: 'quiet', artists: [] },
    health: { sleepHours: 7.5, workout: '', steps: 4000 }
  };
}

function makeEntry(overrides: Partial<JournalEntry> & { date: string }): JournalEntry {
  return {
    signals: makeSignals(overrides.date),
    daySnapshot: '',
    prompts: [],
    promptSource: 'offline',
    mood: '',
    answers: {},
    eveningTags: [],
    note: '',
    pingTime: '',
    photo: null,
    savedAt: null,
    ...overrides
  };
}

describe('insights, PIN hashing, and /api/signals ingestion', () => {
  it('computes plain-English pattern insights from logged days', () => {
    const insights = computePersonalInsights([
      makeEntry({
        date: '2026-11-24',
        mood: 'Light',
        savedAt: '2026-11-24T21:00:00Z',
        signals: {
          date: '2026-11-24',
          google: { meetingsCount: 3, meetingHours: 2.5, events: [], bookings: [] },
          spotify: { listeningMinutes: 40, topVibe: 'jazz', artists: [] },
          health: { sleepHours: 7.8, workout: 'Run', steps: 9500 }
        }
      })
    ]);

    expect(insights.length).toBeGreaterThanOrEqual(3);
    expect(insights[0]).toContain('1 out of 1');
  });

  it('builds a weekly digest markdown note', () => {
    const md = buildWeeklyDigestMarkdown([
      makeEntry({ date: '2026-11-24', mood: 'Light', note: 'Great walk.', savedAt: '2026-11-24T21:00:00Z' }),
      makeEntry({ date: '2026-11-25', mood: 'Steady', note: 'Quiet evening.', savedAt: '2026-11-25T21:00:00Z' })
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
    let body: unknown = null;
    const res: ApiResponse = {
      status(code: number): ApiResponse {
        statusCode = code;
        return res;
      },
      json(payload: unknown): ApiResponse {
        body = payload;
        return res;
      }
    };

    await signalsHandler(
      {
        method: 'POST',
        body: { date: '2026-11-26', sleepHours: 7.8, steps: 9100, workout: 'Evening walk' }
      },
      res
    );

    if (prev !== undefined) process.env.DRIFT_SYNC_TOKEN = prev;
    expect(statusCode).toBe(200);
    expect(isSignalsApiResponseBody(body)).toBe(true);
    if (isSignalsApiResponseBody(body)) {
      expect(body.ok).toBe(true);
      expect(body.signals.health.sleepHours).toBe(7.8);
      expect(body.signals.health.workout).toBe('Evening walk');
    }
  });
});
