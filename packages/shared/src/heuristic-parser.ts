/**
 * Deterministic, rule-based query parser. Used (1) as the server's KEYWORD fallback when the
 * model is unavailable, rate-limited or over budget, and (2) by the fake OpenAI server in E2E
 * tests. It deliberately handles only common phrasings; the model handles the long tail.
 */
import { addDays, addMonths, type IsoDate } from './dates.js';
import { LANDMARKS, type LandmarkId } from './landmarks.js';
import { emptyModelArgs, sanitizeModelArgs, type ModelFilterArgs } from './model-filters.js';

const NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
};

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
] as const;

/** Waterloo terms: winter starts in January, spring/summer in May, fall in September. */
const SEASONS: Record<string, number> = { winter: 0, spring: 4, summer: 4, fall: 8, autumn: 8 };

const DESCRIPTORS = [
  'quiet',
  'bright',
  'sunny',
  'modern',
  'renovated',
  'spacious',
  'cozy',
  'clean',
  'balcony',
  'backyard',
  'gym',
  'dishwasher',
  'air conditioning',
  'study space',
  'grocery',
  'groceries',
  'transit',
  'lrt',
  'bus',
  'trail',
  'park',
  'grad student',
  'professional',
];

/** A rent amount must look like money: "$900", "1.2k", or a plain number of at least 100. */
function money(amount: string | undefined, dollarSign: string | undefined, k: string | undefined) {
  if (!amount) return null;
  const n = Number(amount.replace(/,/g, ''));
  if (!Number.isFinite(n)) return null;
  const dollars = k ? n * 1000 : n;
  if (!dollarSign && !k && dollars < 100) return null;
  return Math.round(dollars);
}

function nextMonthStart(today: IsoDate, monthIndex: number): IsoDate {
  const year = Number(today.slice(0, 4));
  const mm = String(monthIndex + 1).padStart(2, '0');
  const candidate = `${year}-${mm}-01`;
  return candidate >= today ? candidate : `${year + 1}-${mm}-01`;
}

function findMonth(q: string): number {
  for (const [i, name] of MONTHS.entries()) {
    if (name === 'may') {
      // "may" is usually a verb; only treat it as a month in a date context.
      if (/\s(?:in|from|starting|for|by|early|mid|late|after)\s+may\s/.test(q)) return i;
      continue;
    }
    const short = name.slice(0, 3);
    if (
      q.includes(` ${name} `) ||
      q.includes(` ${short} `) ||
      (name === 'september' && q.includes(' sept '))
    ) {
      return i;
    }
  }
  for (const [season, i] of Object.entries(SEASONS)) if (q.includes(` ${season} `)) return i;
  return -1;
}

export function heuristicFilterArgs(query: string, today: IsoDate): ModelFilterArgs {
  const q = ` ${query
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}$.,+\-\s]/gu, ' ')
    // Keep "1,200" and "1.5" intact but split "uw," or "campus." into words.
    .replace(/(?<!\d)[.,]|[.,](?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
  const args: Record<string, unknown> = emptyModelArgs();

  // Bedrooms: "2-bed", "2 bed", "2br", "two bedroom", "3+ bedrooms", "studio".
  const bed =
    /\s(\d|zero|one|two|three|four|five|six)\s*(\+)?\s*-?\s*(?:bed(?:room)?s?|br|bd)\b/.exec(q);
  if (bed?.[1]) {
    const n = bed[1] in NUMBER_WORDS ? NUMBER_WORDS[bed[1]] : Number(bed[1]);
    if (n !== undefined && Number.isInteger(n)) {
      args.minBedrooms = n;
      if (!bed[2]) args.maxBedrooms = n;
    }
  }
  if (/\sstudio\s/.test(q)) {
    args.minBedrooms = 0;
    args.maxBedrooms = 0;
    args.listingType = 'ENTIRE_PLACE';
  }

  // Bathrooms: "2 bath", "1.5 baths", "own bathroom".
  const bath = /\s(\d(?:\.5)?)\s*-?\s*(?:bath(?:room)?s?|ba)\b/.exec(q);
  if (bath?.[1]) args.minBathrooms = Number(bath[1]);
  else if (/\s(?:own|private|ensuite)\s+bath(?:room)?\s/.test(q)) args.minBathrooms = 1;

  // Rent: "$800-$1000", "under $1000", "below 1k", "max 1,200", "at least 700".
  const amount = String.raw`(\$)?\s*(\d{1,2},\d{3}|\d+(?:\.\d+)?)\s*(k)?\b`;
  const range = /(\$)?\s*(\d{3,5})\s*(?:-|to)\s*\$?\s*(\d{3,5})\b/.exec(q);
  const under = new RegExp(
    String.raw`(?:under|below|less than|max(?:imum)?|up to|at most|cheaper than|budget(?: of| is)?|<)\s*${amount}`,
  ).exec(q);
  const over = new RegExp(
    String.raw`(?:over|above|more than|at least|min(?:imum)?|>)\s*${amount}`,
  ).exec(q);
  if (range?.[2] && range[3]) {
    args.minRent = Number(range[2]);
    args.maxRent = Number(range[3]);
  } else {
    args.maxRent = money(under?.[2], under?.[1], under?.[3]);
    args.minRent = money(over?.[2], over?.[1], over?.[3]);
  }

  // Landmarks: aliases such as "campus", "uw", "laurier", "uptown".
  let near: LandmarkId | null = null;
  for (const lm of Object.values(LANDMARKS)) {
    if (lm.aliases.some((alias) => q.includes(` ${alias} `))) {
      near = lm.id;
      break;
    }
  }
  if (near === null && /\swalking distance\s/.test(q)) near = 'UWATERLOO';
  args.near = near;

  // Distance: "within 2 km", "10 min walk", "walking distance".
  if (near !== null) {
    const km = /within\s*(\d+(?:\.\d+)?)\s*km/.exec(q);
    const walk = /(\d+)\s*-?\s*min(?:ute)?s?\s*walk/.exec(q);
    if (km?.[1]) args.maxDistanceKm = Number(km[1]);
    else if (walk?.[1]) args.maxDistanceKm = Math.round((Number(walk[1]) / 60) * 4.8 * 10) / 10;
    else if (/\swalking distance\s/.test(q)) args.maxDistanceKm = 1.5;
  }

  // Unit type.
  if (/\s(?:room|roommates?|shared|housemates?)\s/.test(q)) args.listingType = 'PRIVATE_ROOM';
  if (/\s(?:entire|whole|own place|no roommates|no housemates)\s/.test(q))
    args.listingType = 'ENTIRE_PLACE';

  // Features.
  if (/\sunfurnished\s/.test(q)) args.furnished = false;
  else if (/\sfurnished\s/.test(q)) args.furnished = true;
  if (/\s(?:pets?|cats?|dogs?|pet-friendly)\s/.test(q) || q.includes(' pet friendly '))
    args.petsAllowed = true;
  if (/\s(?:utilities included|all-inclusive|all inclusive|inclusive)\s/.test(q))
    args.utilitiesIncluded = true;
  if (/\sparking\s/.test(q)) args.parking = true;
  if (
    /\s(?:in-suite|in suite|in-unit|in unit|ensuite) laundry\s/.test(q) ||
    q.includes(' washer ')
  ) {
    args.inUnitLaundry = true;
  }

  // Lease length.
  if (/\s(?:sublet|sublease|4-month|4 month|four month|one term|co-op term|coop term)\s/.test(q)) {
    args.leaseMonths = 4;
  } else if (/\s(?:8-month|8 month|eight month|school year)\s/.test(q)) {
    args.leaseMonths = 8;
  } else if (/\s(?:12-month|12 month|1 year|one year|full year|year lease|yearly)\s/.test(q)) {
    args.leaseMonths = 12;
  }

  // Move-in month: the next occurrence on or after today.
  const monthIndex = findMonth(q);
  if (monthIndex >= 0) {
    const start = nextMonthStart(today, monthIndex);
    args.moveInFrom = start;
    args.moveInTo = addDays(addMonths(start, 1), -1);
  }

  // Sort.
  if (/\s(?:cheapest|lowest price|least expensive)\s/.test(q)) args.sort = 'PRICE_ASC';
  else if (/\s(?:closest|nearest)\s/.test(q) && near !== null) args.sort = 'DISTANCE';
  else if (/\s(?:newest|just listed)\s/.test(q)) args.sort = 'NEWEST';

  // Qualitative remainder for semantic ranking.
  const found = DESCRIPTORS.filter((d) => q.includes(` ${d} `));
  args.semanticQuery = found.length > 0 ? found.join(', ') : null;

  return sanitizeModelArgs(args).args;
}
