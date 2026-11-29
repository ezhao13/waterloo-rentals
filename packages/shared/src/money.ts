/** Money is integer cents everywhere; these helpers only format for display. */

const WHOLE = new Intl.NumberFormat('en-CA', {
  style: 'currency',
  currency: 'CAD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const EXACT = new Intl.NumberFormat('en-CA', {
  style: 'currency',
  currency: 'CAD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** `formatCad(98_000)` → "$980"; `formatCad(98_050)` → "$980.50". */
export function formatCad(cents: number): string {
  if (!Number.isInteger(cents)) throw new RangeError('cents must be an integer');
  return cents % 100 === 0 ? WHOLE.format(cents / 100) : EXACT.format(cents / 100);
}

export function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100);
}
