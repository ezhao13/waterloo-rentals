/**
 * Calendar-date helpers on ISO `YYYY-MM-DD` strings. Dates are handled as UTC calendar days so a
 * lease that starts "Jan 1" never shifts a day because of the viewer's or server's time zone.
 */
export type IsoDate = string;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isIsoDate(value: string): boolean {
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function toUtc(date: IsoDate): Date {
  if (!isIsoDate(date)) throw new RangeError(`Invalid ISO date: ${date}`);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUtc(dt: Date): IsoDate {
  return dt.toISOString().slice(0, 10);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const dt = toUtc(date);
  dt.setUTCDate(dt.getUTCDate() + days);
  return fromUtc(dt);
}

/** Adds calendar months, clamping the day (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(date: IsoDate, months: number): IsoDate {
  const dt = toUtc(date);
  const day = dt.getUTCDate();
  dt.setUTCDate(1);
  dt.setUTCMonth(dt.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  dt.setUTCDate(Math.min(day, lastDay));
  return fromUtc(dt);
}

/** Exclusive end of a lease: [availableFrom, leaseEnd). */
export function leaseEndExclusive(availableFrom: IsoDate, leaseMonths: number): IsoDate {
  return addMonths(availableFrom, leaseMonths);
}

/** Last occupied day of a lease (inclusive), for display. */
export function leaseLastDay(availableFrom: IsoDate, leaseMonths: number): IsoDate {
  return addDays(leaseEndExclusive(availableFrom, leaseMonths), -1);
}

/** Today's calendar date in Waterloo (America/Toronto). */
export function todayInWaterloo(now: Date = new Date()): IsoDate {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** The next `count` academic-term start dates (Jan 1, May 1, Sep 1) on or after `today`. */
export function nextTermStarts(today: IsoDate, count: number): IsoDate[] {
  const out: IsoDate[] = [];
  const year = Number(today.slice(0, 4));
  for (let y = year; out.length < count; y++) {
    for (const month of ['01', '05', '09']) {
      const start = `${y}-${month}-01`;
      if (start >= today && out.length < count) out.push(start);
    }
  }
  return out;
}

const MONTH_DAY = new Intl.DateTimeFormat('en-CA', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const MONTH_DAY_YEAR = new Intl.DateTimeFormat('en-CA', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatDate(date: IsoDate): string {
  return MONTH_DAY_YEAR.format(toUtc(date));
}

/** "Jan 1 – Apr 30, 2027" or "Sep 1, 2027 – Aug 31, 2028". */
export function formatTerm(availableFrom: IsoDate, leaseMonths: number): string {
  const start = toUtc(availableFrom);
  const last = toUtc(leaseLastDay(availableFrom, leaseMonths));
  const sameYear = start.getUTCFullYear() === last.getUTCFullYear();
  const left = sameYear ? MONTH_DAY.format(start) : MONTH_DAY_YEAR.format(start);
  return `${left} – ${MONTH_DAY_YEAR.format(last)}`;
}
