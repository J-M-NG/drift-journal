import { describe, expect, it } from 'vitest';
import { allEntriesToMarkdown, entryToMarkdown } from '../src/services/export';
import { shiftDay } from '../src/utils/dates';
import type { JournalEntry, SignalSnapshot } from '../src/types';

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

describe('Markdown export and day shifting', () => {
  it('exports a single day entry with YAML frontmatter and sections', () => {
    const md = entryToMarkdown(
      makeEntry({
        date: '2026-11-26',
        mood: 'Light',
        eveningTags: ['Got outside'],
        pingTime: '15:42',
        signals: {
          date: '2026-11-26',
          google: { meetingsCount: 2, meetingHours: 1.5, events: [], bookings: ['Pottery class'] },
          spotify: { listeningMinutes: 30, topVibe: 'jazz', artists: [] },
          health: { sleepHours: 7.5, workout: 'Walk', steps: 8000 }
        },
        prompts: [{ id: 'energy', question: 'How did today feel overall?', mode: 'single', options: ['Light'] }],
        answers: { energy: ['Light'] },
        note: 'Good quiet evening.',
        photo: { dataUrl: '', capturedAt: '15:44', caption: 'Window light' }
      })
    );

    expect(md).toContain('date: 2026-11-26');
    expect(md).toContain('mood: Light');
    expect(md).toContain('# Thursday 26 November 2026');
    expect(md).toContain('Pottery class');
    expect(md).toContain('Good quiet evening.');
  });

  it('exports only logged days in reverse chronological order', () => {
    const md = allEntriesToMarkdown([
      makeEntry({ date: '2026-11-24', mood: 'Steady', savedAt: '2026-11-24T20:00:00Z' }),
      makeEntry({ date: '2026-11-25', mood: '', savedAt: null }),
      makeEntry({ date: '2026-11-26', mood: 'Light', savedAt: '2026-11-26T20:00:00Z' })
    ]);

    expect(md.indexOf('2026-11-26')).toBeLessThan(md.indexOf('2026-11-24'));
    expect(md).not.toContain('2026-11-25');
  });

  it('shifts ISO dates forward and backward across month boundaries', () => {
    expect(shiftDay('2026-11-01', -1)).toBe('2026-10-31');
    expect(shiftDay('2026-11-30', 1)).toBe('2026-12-01');
  });
});
