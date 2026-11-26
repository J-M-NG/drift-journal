import { describe, expect, it } from 'vitest';
import { buildOfflinePrompts } from '../src/services/prompts.js';
import handler from '../api/prompts.js';

describe('prompt generation and fallback', () => {
  it('builds 3 structured tap prompts offline from daily signals', () => {
    const result = buildOfflinePrompts({
      date: '2026-11-26',
      google: { meetingsCount: 4, meetingHours: 3, events: [], bookings: ['Pottery class at 19:00'] },
      spotify: { listeningMinutes: 50, topVibe: 'lo-fi', artists: ['Four Tet'] },
      health: { sleepHours: 6.0, workout: 'Lunchtime walk', steps: 8500 }
    });

    expect(result.source).toBe('offline');
    expect(result.daySnapshot).toContain('6h of sleep');
    expect(result.prompts).toHaveLength(3);
    expect(result.prompts[2].question).toBe('How did Pottery class at 19:00 go?');
    expect(result.prompts[2].options).toContain('Loved it');
  });

  it('respects custom questionCount and questionTypes preferences up to 8', () => {
    const result = buildOfflinePrompts(
      { date: '2026-11-26' },
      { questionCount: 8, questionTypes: ['gratitude', 'tomorrow'] }
    );

    expect(result.prompts).toHaveLength(8);
    expect(result.prompts[0].id).toBe('gratitude');
    expect(result.prompts[1].id).toBe('tomorrow');
  });

  it('returns offline fallback from /api/prompts when GEMINI_API_KEY is unset', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    let statusCode = 0;
    let body = null;
    const req = { method: 'POST', body: { signals: { date: '2026-11-26' } } };
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(payload) {
        body = payload;
        return this;
      }
    };

    await handler(req, res);

    if (prevKey !== undefined) {
      process.env.GEMINI_API_KEY = prevKey;
    }

    expect(statusCode).toBe(200);
    expect(body.source).toBe('offline');
    expect(body.prompts).toHaveLength(3);
  });

  it('rejects oversized payloads on /api/prompts with 413', async () => {
    let statusCode = 0;
    let body = null;
    const req = { method: 'POST', body: { padding: 'x'.repeat(20_000) } };
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(payload) {
        body = payload;
        return this;
      }
    };

    await handler(req, res);
    expect(statusCode).toBe(413);
    expect(body.error).toContain('too large');
  });
});
