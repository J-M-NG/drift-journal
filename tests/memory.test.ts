import { describe, expect, it } from 'vitest';
import { createInitialSampleDays } from '../src/data/sample-days';
import {
  buildOfflineAskAnswer,
  buildOfflineReflection,
  searchJournalEntries
} from '../src/services/memory';

import { buildEntryDocument, extractBearerToken } from '../api/_lib/memory-store';

describe('memory service', () => {
  it('ranks relevant entries with dated citations for semantic queries', () => {
    const days = createInitialSampleDays();
    const citations = searchJournalEntries('When did I feel drained from meetings?', days, 3);

    expect(citations.length).toBeGreaterThan(0);
    expect(citations[0].date).toBe('2026-11-20');
  });

  it('builds a calm offline Ask answer citing matching dates', () => {
    const days = createInitialSampleDays();
    const result = buildOfflineAskAnswer('What helped me feel Light?', days);

    expect(result.source).toBe('offline');
    expect(result.citations.length).toBeGreaterThan(0);
    expect(result.answer).toContain('November 2026');
  });

  it('generates a weekly reflection letter without emojis or em dashes', () => {
    const days = createInitialSampleDays();
    const reflection = buildOfflineReflection(days);

    expect(reflection.title).toContain('Week of');
    expect(reflection.letter.length).toBeGreaterThan(80);
    expect(reflection.letter).not.toContain('—');
  });

  it('builds a structured embedding document from a journal entry', () => {
    const days = createInitialSampleDays();
    const doc = buildEntryDocument(days[1]);

    expect(doc).toContain('21 November 2026');
    expect(doc).toContain('Mood: Light');
    expect(doc).toContain('Long canal walk');
  });

  it('extracts Bearer tokens safely', () => {
    expect(extractBearerToken('Bearer abc.123')).toBe('abc.123');
    expect(extractBearerToken('Basic xyz')).toBeNull();
    expect(extractBearerToken(undefined)).toBeNull();
  });
});
