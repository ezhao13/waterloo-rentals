import { describe, expect, it } from 'vitest';

import { type ListingInput } from '@wr/shared';

import { ApiError } from '../../lib/graphql';
import {
  centsToDollarText,
  EMPTY_LISTING,
  FIELD_ORDER,
  type ListingFormValues,
  parseDollars,
  serverProblems,
  termStartOptions,
  validateListing,
  valuesFromListing,
} from './listing-form-model';

const VALID: ListingFormValues = {
  title: '  Bright room in a 5-bedroom house near Laurier ',
  description: 'A sunny room on a quiet street, ten minutes on foot from Laurier and the LRT.',
  type: 'PRIVATE_ROOM',
  propertyKind: 'HOUSE',
  bedrooms: '5',
  bathrooms: '1.5',
  rent: '$1,050.50',
  deposit: '500',
  availableFrom: '2027-09-01',
  leaseMonths: '8',
  furnished: true,
  petsAllowed: false,
  utilitiesIncluded: true,
  parking: false,
  laundry: 'IN_UNIT',
  neighbourhood: 'northdale',
  street: 'Hazel St near Albert St',
};

const INPUT: ListingInput = {
  title: 'Bright room in a 5-bedroom house near Laurier',
  description: 'A sunny room on a quiet street, ten minutes on foot from Laurier and the LRT.',
  type: 'PRIVATE_ROOM',
  propertyKind: 'HOUSE',
  bedrooms: 5,
  bathrooms: 1.5,
  rentCents: 105_050,
  depositCents: 50_000,
  availableFrom: '2027-09-01',
  leaseMonths: 8,
  furnished: true,
  petsAllowed: false,
  utilitiesIncluded: true,
  parking: false,
  laundry: 'IN_UNIT',
  neighbourhood: 'northdale',
  street: 'Hazel St near Albert St',
};

function errorsFor(values: Partial<ListingFormValues>) {
  const result = validateListing({ ...VALID, ...values });
  if (result.ok) throw new Error('expected the form to be invalid');
  return result.errors;
}

describe('money', () => {
  it('reads dollars as typed into cents', () => {
    expect(parseDollars('950')).toBe(95_000);
    expect(parseDollars(' $1,250 ')).toBe(125_000);
    expect(parseDollars('980.5')).toBe(98_050);
    expect(parseDollars('980.05')).toBe(98_005);
    expect(parseDollars('')).toBeUndefined();
    expect(parseDollars('  ')).toBeUndefined();
    expect(parseDollars('abc')).toBeNaN();
    expect(parseDollars('9.999')).toBeNaN();
    expect(parseDollars('-500')).toBeNaN();
  });

  it('writes cents back as dollars without needless decimals', () => {
    expect(centsToDollarText(98_000)).toBe('980');
    expect(centsToDollarText(98_050)).toBe('980.50');
    expect(centsToDollarText(5)).toBe('0.05');
  });
});

describe('validateListing', () => {
  it('turns a filled-in form into the API input: trimmed, cents, numbers', () => {
    expect(validateListing(VALID)).toEqual({ ok: true, input: INPUT });
  });

  it('round-trips a saved listing through the form unchanged', () => {
    const values = valuesFromListing({ ...INPUT, neighbourhood: { id: INPUT.neighbourhood } });
    expect(values.rent).toBe('1050.50');
    expect(values.bathrooms).toBe('1.5');
    expect(values.leaseMonths).toBe('8');
    expect(validateListing(values)).toEqual({ ok: true, input: INPUT });
  });

  it('asks for every field of an empty form, in the order they appear', () => {
    const result = validateListing(EMPTY_LISTING);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const messages = FIELD_ORDER.flatMap((key) => result.errors[key] ?? []);
    expect(messages).toEqual([
      'Enter a title',
      'Describe the place',
      'Choose whether you’re letting the entire place or a private room',
      'Choose the kind of place',
      'Choose how many bedrooms there are',
      'Choose how many bathrooms there are',
      'Enter the monthly rent',
      'Enter the deposit',
      'Choose when the lease starts',
      'Choose how long the lease is',
      'Choose where tenants can do laundry',
      'Choose a neighbourhood',
      'Enter an approximate street or intersection',
    ]);
    expect(result.problems).toEqual([]);
  });

  it('says what is wrong with text that is too short or too long', () => {
    expect(errorsFor({ title: 'Studio', street: 'Ab' })).toEqual({
      title: 'Use at least 8 characters for the title',
      street: 'Use at least 3 characters for the street',
    });
    expect(errorsFor({ title: 'x'.repeat(121), description: 'Too short.' })).toEqual({
      title: 'Keep the title to 120 characters or fewer',
      description: 'Write at least 40 characters about the place',
    });
    expect(errorsFor({ description: 'x'.repeat(4001) })).toEqual({
      description: 'Keep the description to 4,000 characters or fewer',
    });
    // Spaces alone count as blank, as they do on the server (it trims first).
    expect(errorsFor({ title: '    ' })).toEqual({ title: 'Enter a title' });
  });

  it('says what is wrong with money', () => {
    expect(errorsFor({ rent: 'about 900' })).toEqual({
      rentCents: 'Enter the monthly rent in dollars, like 950',
    });
    expect(errorsFor({ rent: '150', deposit: '50' })).toEqual({
      rentCents: 'The rent must be at least $200 a month',
    });
    expect(errorsFor({ rent: '12000', deposit: '2500' })).toEqual({
      rentCents: 'The rent can’t be more than $10,000 a month',
      depositCents: 'The deposit can’t be more than $2,000',
    });
    expect(errorsFor({ deposit: '20' })).toEqual({
      depositCents: 'The deposit must be at least $50',
    });
  });

  it('keeps the schema’s own words for its cross-field rules', () => {
    expect(errorsFor({ rent: '900', deposit: '900.01' })).toEqual({
      depositCents: 'A deposit can’t be more than one month’s rent',
    });
    expect(errorsFor({ type: 'PRIVATE_ROOM', bedrooms: '0' })).toEqual({
      bedrooms: 'A private room needs a unit with at least one bedroom',
    });
    // A studio is fine for an entire place.
    expect(validateListing({ ...VALID, type: 'ENTIRE_PLACE', bedrooms: '0' }).ok).toBe(true);
  });
});

describe('serverProblems', () => {
  it('puts BAD_USER_INPUT field errors on their fields, and the rest in the summary', () => {
    const error = new ApiError('Some fields need attention.', 'BAD_USER_INPUT', {
      title: ['Too small: expected string to have >=8 characters'],
      depositCents: ['A deposit can’t be more than one month’s rent', 'Another'],
      _: ['Unrecognized key: "photos"'],
    });
    expect(serverProblems(error)).toEqual({
      errors: {
        title: 'Too small: expected string to have >=8 characters',
        depositCents: 'A deposit can’t be more than one month’s rent',
      },
      problems: ['Unrecognized key: "photos"'],
    });
  });

  it('falls back to the error’s own message when it names no field', () => {
    const error = new ApiError('Some fields need attention.', 'BAD_USER_INPUT');
    expect(serverProblems(error)).toEqual({
      errors: {},
      problems: ['Some fields need attention.'],
    });
  });

  it('explains other failures in plain words', () => {
    expect(serverProblems(new ApiError('Listing not found.', 'NOT_FOUND'))).toEqual({
      errors: {},
      problems: ['This listing doesn’t exist any more, or it isn’t one of yours.'],
    });
    expect(
      serverProblems(new ApiError('Too many requests.', 'RATE_LIMITED', {}, 12)).problems,
    ).toEqual(['Too many requests in a short time. Try again in 12 seconds.']);
    expect(serverProblems(new TypeError('boom')).problems).toEqual([
      'Something went wrong on our side. Try again in a moment.',
    ]);
  });
});

describe('termStartOptions', () => {
  it('offers the next six term starts, by month and first day', () => {
    expect(termStartOptions('2026-12-03')).toEqual([
      { value: '2027-01-01', label: 'January 2027 (starts Jan 1)' },
      { value: '2027-05-01', label: 'May 2027 (starts May 1)' },
      { value: '2027-09-01', label: 'September 2027 (starts Sep 1)' },
      { value: '2028-01-01', label: 'January 2028 (starts Jan 1)' },
      { value: '2028-05-01', label: 'May 2028 (starts May 1)' },
      { value: '2028-09-01', label: 'September 2028 (starts Sep 1)' },
    ]);
  });

  it('keeps a listing’s own date when it isn’t one of them', () => {
    const options = termStartOptions('2026-12-03', '2027-02-15');
    expect(options).toHaveLength(7);
    expect(options[1]).toEqual({
      value: '2027-02-15',
      label: 'February 2027 (starts Feb 15, the current date)',
    });
    expect(termStartOptions('2026-12-03', '2027-05-01')).toHaveLength(6);
  });
});
