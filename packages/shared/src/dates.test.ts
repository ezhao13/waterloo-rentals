import { describe, expect, it } from 'vitest';

import {
  addDays,
  addMonths,
  formatTerm,
  isIsoDate,
  leaseEndExclusive,
  leaseLastDay,
  nextTermStarts,
  todayInWaterloo,
} from './dates.js';
import { formatCad } from './money.js';

describe('dates', () => {
  it('validates real calendar dates only', () => {
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2027-02-29')).toBe(false);
    expect(isIsoDate('2027-13-01')).toBe(false);
    expect(isIsoDate('27-01-01')).toBe(false);
  });

  it('adds months with day clamping and days across year ends', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2027-09-01', 4)).toBe('2028-01-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('computes lease boundaries', () => {
    expect(leaseEndExclusive('2027-01-01', 4)).toBe('2027-05-01');
    expect(leaseLastDay('2027-01-01', 4)).toBe('2027-04-30');
    expect(formatTerm('2027-01-01', 4)).toBe('Jan 1 – Apr 30, 2027');
    expect(formatTerm('2027-09-01', 12)).toBe('Sep 1, 2027 – Aug 31, 2028');
  });

  it('lists upcoming academic term starts', () => {
    expect(nextTermStarts('2026-11-29', 3)).toEqual(['2027-01-01', '2027-05-01', '2027-09-01']);
    expect(nextTermStarts('2027-05-01', 2)).toEqual(['2027-05-01', '2027-09-01']);
  });

  it("uses Waterloo's calendar day regardless of the server time zone", () => {
    // 2026-12-01T03:00Z is still Nov 30 in Toronto (UTC-5).
    expect(todayInWaterloo(new Date('2026-12-01T03:00:00Z'))).toBe('2026-11-30');
  });
});

describe('formatCad', () => {
  it('formats whole and fractional dollar amounts', () => {
    expect(formatCad(98_000)).toBe('$980');
    expect(formatCad(98_050)).toBe('$980.50');
    expect(formatCad(150_000)).toBe('$1,500');
    expect(() => formatCad(1.5)).toThrow();
  });
});
