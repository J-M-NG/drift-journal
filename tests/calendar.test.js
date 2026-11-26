import { describe, expect, it } from 'vitest';
import { buildMonthGrid, formatDayHeading, formatLongDate, shiftMonth } from '../src/utils/dates.js';

describe('calendar and date helpers', () => {
  it('builds a Monday-to-Sunday 42-cell grid for November 2026', () => {
    const grid = buildMonthGrid('2026-11');
    expect(grid).toHaveLength(42);
    // 1 November 2026 is a Sunday, so Monday-first grid starts on 2026-10-26
    expect(grid[0]).toEqual({ date: '2026-10-26', dayNumber: 26, inMonth: false });
    expect(grid[6]).toEqual({ date: '2026-11-01', dayNumber: 1, inMonth: true });
    expect(grid[35]).toEqual({ date: '2026-11-30', dayNumber: 30, inMonth: true });
  });

  it('shifts months across year boundaries', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });

  it('formats British English dates without em dashes', () => {
    expect(formatLongDate('2026-11-26')).toBe('26 November 2026');
    expect(formatDayHeading('2026-11-26')).toBe('Thursday 26 November 2026');
  });
});
