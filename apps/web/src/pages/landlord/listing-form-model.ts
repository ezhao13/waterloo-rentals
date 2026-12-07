import { type z } from 'zod';

import {
  dollarsToCents,
  formatCad,
  LEASE_TERMS,
  LIMITS,
  type ListingInput,
  ListingInputSchema,
  type ListingType,
  nextTermStarts,
} from '@wr/shared';

import { describeError } from '../../lib/errors';
import { ApiError } from '../../lib/graphql';

/**
 * The listing editor's form, as plain data and pure functions: what the fields hold, how that
 * becomes a `ListingInput` (validated by the same schema as the server), and the words for
 * every problem, from the browser or from the server.
 */

export type FieldKey = keyof ListingInput;
export type FieldErrors = Partial<Record<FieldKey, string>>;
export type LeaseChoice = `${(typeof LEASE_TERMS)[number]}`;

/** What the inputs hold. Selects and money are text until submitted. */
export interface ListingFormValues {
  title: string;
  description: string;
  type: ListingType | null;
  propertyKind: string;
  bedrooms: string;
  bathrooms: string;
  /** Dollars, as typed. */
  rent: string;
  /** Dollars, as typed. */
  deposit: string;
  availableFrom: string;
  leaseMonths: LeaseChoice | null;
  furnished: boolean;
  petsAllowed: boolean;
  utilitiesIncluded: boolean;
  parking: boolean;
  laundry: string;
  neighbourhood: string;
  street: string;
}

export const EMPTY_LISTING: ListingFormValues = {
  title: '',
  description: '',
  type: null,
  propertyKind: '',
  bedrooms: '',
  bathrooms: '',
  rent: '',
  deposit: '',
  availableFrom: '',
  leaseMonths: null,
  furnished: false,
  petsAllowed: false,
  utilitiesIncluded: false,
  parking: false,
  laundry: '',
  neighbourhood: '',
  street: '',
};

/**
 * Element id of each field's control (or group), in the order the form shows them, which is
 * also the order of the error summary. A Record, so a new ListingInput field can't be missed.
 */
export const FIELD_IDS: Record<FieldKey, string> = {
  title: 'listing-title',
  description: 'listing-description',
  type: 'listing-type',
  propertyKind: 'listing-property-kind',
  bedrooms: 'listing-bedrooms',
  bathrooms: 'listing-bathrooms',
  rentCents: 'listing-rent',
  depositCents: 'listing-deposit',
  availableFrom: 'listing-available-from',
  leaseMonths: 'listing-lease-months',
  furnished: 'listing-furnished',
  utilitiesIncluded: 'listing-utilities-included',
  petsAllowed: 'listing-pets-allowed',
  parking: 'listing-parking',
  laundry: 'listing-laundry',
  neighbourhood: 'listing-neighbourhood',
  street: 'listing-street',
};

export const FIELD_ORDER = Object.keys(FIELD_IDS) as FieldKey[];

function isFieldKey(key: string): key is FieldKey {
  return Object.hasOwn(FIELD_IDS, key);
}

/** The listing as the editor needs it (a subset of what the listing query returns). */
export interface EditableListing {
  title: string;
  description: string;
  type: ListingType;
  propertyKind: string;
  bedrooms: number;
  bathrooms: number;
  rentCents: number;
  depositCents: number;
  availableFrom: string;
  leaseMonths: number;
  furnished: boolean;
  petsAllowed: boolean;
  utilitiesIncluded: boolean;
  parking: boolean;
  laundry: string;
  neighbourhood: { id: string };
  street: string;
}

/** 98_000 → "980"; 98_050 → "980.50". */
export function centsToDollarText(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

function isLeaseChoice(value: string): value is LeaseChoice {
  return (LEASE_TERMS as readonly number[]).map(String).includes(value);
}

export function valuesFromListing(listing: EditableListing): ListingFormValues {
  const lease = String(listing.leaseMonths);
  return {
    title: listing.title,
    description: listing.description,
    type: listing.type,
    propertyKind: listing.propertyKind,
    bedrooms: String(listing.bedrooms),
    bathrooms: String(listing.bathrooms),
    rent: centsToDollarText(listing.rentCents),
    deposit: centsToDollarText(listing.depositCents),
    availableFrom: listing.availableFrom,
    leaseMonths: isLeaseChoice(lease) ? lease : null,
    furnished: listing.furnished,
    petsAllowed: listing.petsAllowed,
    utilitiesIncluded: listing.utilitiesIncluded,
    parking: listing.parking,
    laundry: listing.laundry,
    neighbourhood: listing.neighbourhood.id,
    street: listing.street,
  };
}

const DOLLARS = /^\d+(\.\d{1,2})?$/;

/**
 * "950", "$1,250", "980.5" → cents. Blank → undefined (missing); anything else that isn't an
 * amount → NaN. Both fail the schema; the messages tell them apart.
 */
export function parseDollars(text: string): number | undefined {
  const cleaned = text.replace(/[\s$,]/g, '');
  if (cleaned === '') return undefined;
  return DOLLARS.test(cleaned) ? dollarsToCents(Number(cleaned)) : Number.NaN;
}

function optional(text: string): string | undefined {
  return text === '' ? undefined : text;
}

function optionalNumber(text: string): number | undefined {
  return text === '' ? undefined : Number(text);
}

/** The form as the API's input, before validation (missing choices are left undefined). */
export function toCandidate(values: ListingFormValues): Record<FieldKey, unknown> {
  return {
    title: values.title,
    description: values.description,
    type: values.type ?? undefined,
    propertyKind: optional(values.propertyKind),
    bedrooms: optionalNumber(values.bedrooms),
    bathrooms: optionalNumber(values.bathrooms),
    rentCents: parseDollars(values.rent),
    depositCents: parseDollars(values.deposit),
    availableFrom: values.availableFrom,
    leaseMonths: values.leaseMonths === null ? undefined : Number(values.leaseMonths),
    furnished: values.furnished,
    petsAllowed: values.petsAllowed,
    utilitiesIncluded: values.utilitiesIncluded,
    parking: values.parking,
    laundry: optional(values.laundry),
    neighbourhood: optional(values.neighbourhood),
    street: values.street,
  };
}

const NUMBER = new Intl.NumberFormat('en-CA');

/** Words for a text field's length problem. */
function lengthMessage(
  issue: z.core.$ZodIssue,
  { blank, min, max }: { blank: string; min: (n: string) => string; max: (n: string) => string },
  text: string,
): string {
  if (text.trim() === '') return blank;
  if (issue.code === 'too_big') return max(NUMBER.format(Number(issue.maximum)));
  if (issue.code === 'too_small') return min(NUMBER.format(Number(issue.minimum)));
  return issue.message;
}

/** Words for a money field's problem. */
function moneyMessage(
  issue: z.core.$ZodIssue,
  text: string,
  { name, example, min, max }: { name: string; example: string; min: string; max: string },
): string {
  // The schema's own rule (deposit no more than the rent) already reads well.
  if (issue.code === 'custom') return issue.message;
  const cents = parseDollars(text);
  if (cents === undefined) return `Enter the ${name}`;
  if (Number.isNaN(cents)) return `Enter the ${name} in dollars, like ${example}`;
  if (issue.code === 'too_small') return min;
  if (issue.code === 'too_big') return max;
  return issue.message;
}

/**
 * The message a person sees for one schema issue: what to do, in the GOV.UK style (no full
 * stop, so they read as items in the error summary). Custom rules keep the schema's wording.
 */
export function messageFor(
  key: FieldKey,
  issue: z.core.$ZodIssue,
  values: ListingFormValues,
): string {
  switch (key) {
    case 'title':
      return lengthMessage(
        issue,
        {
          blank: 'Enter a title',
          min: (n) => `Use at least ${n} characters for the title`,
          max: (n) => `Keep the title to ${n} characters or fewer`,
        },
        values.title,
      );
    case 'description':
      return lengthMessage(
        issue,
        {
          blank: 'Describe the place',
          min: (n) => `Write at least ${n} characters about the place`,
          max: (n) => `Keep the description to ${n} characters or fewer`,
        },
        values.description,
      );
    case 'street':
      return lengthMessage(
        issue,
        {
          blank: 'Enter an approximate street or intersection',
          min: (n) => `Use at least ${n} characters for the street`,
          max: (n) => `Keep the street to ${n} characters or fewer`,
        },
        values.street,
      );
    case 'type':
      return 'Choose whether you’re letting the entire place or a private room';
    case 'propertyKind':
      return 'Choose the kind of place';
    case 'bedrooms':
      return issue.code === 'custom' ? issue.message : 'Choose how many bedrooms there are';
    case 'bathrooms':
      return 'Choose how many bathrooms there are';
    case 'rentCents':
      return moneyMessage(issue, values.rent, {
        name: 'monthly rent',
        example: '950',
        min: `The rent must be at least ${formatCad(LIMITS.rentCentsMin)} a month`,
        max: `The rent can’t be more than ${formatCad(LIMITS.rentCentsMax)} a month`,
      });
    case 'depositCents':
      return moneyMessage(issue, values.deposit, {
        name: 'deposit',
        example: '500',
        min: `The deposit must be at least ${formatCad(LIMITS.depositCentsMin)}`,
        max: `The deposit can’t be more than ${formatCad(LIMITS.depositCentsMax)}`,
      });
    case 'availableFrom':
      return 'Choose when the lease starts';
    case 'leaseMonths':
      return 'Choose how long the lease is';
    case 'laundry':
      return 'Choose where tenants can do laundry';
    case 'neighbourhood':
      return 'Choose a neighbourhood';
    case 'furnished':
    case 'petsAllowed':
    case 'utilitiesIncluded':
    case 'parking':
      return issue.message;
  }
}

export type Validation =
  { ok: true; input: ListingInput } | { ok: false; errors: FieldErrors; problems: string[] };

/** The server's own schema, run in the browser; the first problem per field is shown. */
export function validateListing(values: ListingFormValues): Validation {
  const result = ListingInputSchema.safeParse(toCandidate(values));
  if (result.success) return { ok: true, input: result.data };
  const errors: FieldErrors = {};
  const problems: string[] = [];
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? '');
    if (isFieldKey(key)) errors[key] ??= messageFor(key, issue, values);
    else problems.push(issue.message);
  }
  return { ok: false, errors, problems };
}

/** Why a write to a listing failed, in words for the landlord. */
export function describeWriteError(error: unknown): string {
  if (error instanceof ApiError && error.code === 'NOT_FOUND') {
    return 'This listing doesn’t exist any more, or it isn’t one of yours.';
  }
  return describeError(error);
}

/**
 * A failed save as form errors: BAD_USER_INPUT `fieldErrors` (keyed by ListingInput field, e.g.
 * `rentCents`) land on their fields; anything else is a form-wide problem.
 */
export function serverProblems(error: unknown): { errors: FieldErrors; problems: string[] } {
  if (!(error instanceof ApiError && error.code === 'BAD_USER_INPUT')) {
    return { errors: {}, problems: [describeWriteError(error)] };
  }
  const errors: FieldErrors = {};
  const problems: string[] = [];
  for (const [key, messages] of Object.entries(error.fieldErrors)) {
    const message = messages[0] ?? error.message;
    if (isFieldKey(key)) errors[key] ??= message;
    else problems.push(message);
  }
  if (Object.keys(errors).length === 0 && problems.length === 0) problems.push(error.message);
  return { errors, problems };
}

const MONTH_YEAR = new Intl.DateTimeFormat('en-CA', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const MONTH_DAY = new Intl.DateTimeFormat('en-CA', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

/** "2027-09-01" → "September 2027 (starts Sep 1)"; with a note, "(starts Sep 1, note)". */
export function termStartLabel(date: string, note?: string): string {
  const at = new Date(`${date}T00:00:00Z`);
  return `${MONTH_YEAR.format(at)} (starts ${MONTH_DAY.format(at)}${note ? `, ${note}` : ''})`;
}

/**
 * Start dates to offer: the next six academic-term starts, plus the listing's current date if
 * it isn't one of them (so saving an edit never moves it by accident), in date order.
 */
export function termStartOptions(today: string, current = ''): { value: string; label: string }[] {
  const starts = nextTermStarts(today, 6);
  const options = starts.map((date) => ({ value: date, label: termStartLabel(date) }));
  if (current === '' || starts.includes(current)) return options;
  return [...options, { value: current, label: termStartLabel(current, 'the current date') }].sort(
    (a, b) => a.value.localeCompare(b.value),
  );
}

/** 0.5, 1, 1.5 … 6. */
export const BATHROOM_CHOICES: readonly number[] = Array.from(
  { length: (LIMITS.bathroomsMax - LIMITS.bathroomsMin) / 0.5 + 1 },
  (_, i) => LIMITS.bathroomsMin + i * 0.5,
);

/** 0 (studio) … 8. */
export const BEDROOM_CHOICES: readonly number[] = Array.from(
  { length: LIMITS.bedroomsMax + 1 },
  (_, i) => i,
);
