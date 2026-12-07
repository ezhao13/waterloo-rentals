import { type UseMutationResult } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';

import {
  formatCad,
  LIMITS,
  type ListingInput,
  type ListingType,
  NEIGHBOURHOODS,
  type PropertyKind,
  PROPERTY_KINDS,
  todayInWaterloo,
} from '@wr/shared';

import { Button } from '../../components/button/button';
import { type Choice, ChoiceList } from '../../components/choice-list/choice-list';
import { ErrorSummary, type ErrorSummaryItem } from '../../components/error-summary/error-summary';
import { CheckboxField, SelectField, TextArea, TextField } from '../../components/field/field';
import { cx } from '../../lib/cx';
import { type LandlordListing } from './landlord-queries';
import styles from './listing-form.module.css';
import {
  BATHROOM_CHOICES,
  BEDROOM_CHOICES,
  FIELD_IDS,
  FIELD_ORDER,
  type FieldErrors,
  type LeaseChoice,
  type ListingFormValues,
  serverProblems,
  termStartOptions,
  validateListing,
} from './listing-form-model';

const TYPE_CHOICES: readonly Choice<ListingType>[] = [
  {
    value: 'ENTIRE_PLACE',
    label: 'Entire place',
    description: 'The tenant has the whole unit to themselves.',
  },
  {
    value: 'PRIVATE_ROOM',
    label: 'Private room',
    description: 'A bedroom of their own. The kitchen and other rooms are shared.',
  },
];

const LEASE_CHOICES: readonly Choice<LeaseChoice>[] = [
  { value: '4', label: '4 months', description: 'One term: a sublet, or a co-op work term.' },
  { value: '8', label: '8 months', description: 'Two terms, such as September to April.' },
  { value: '12', label: '12 months', description: 'A full year.' },
];

const KIND_LABELS: Record<PropertyKind, string> = {
  APARTMENT: 'Apartment',
  HOUSE: 'House',
  TOWNHOUSE: 'Townhouse',
  CONDO: 'Condo',
  BASEMENT: 'Basement apartment',
};

const LAUNDRY_CHOICES = [
  { value: 'IN_UNIT', label: 'In-suite' },
  { value: 'IN_BUILDING', label: 'In the building' },
  { value: 'NONE', label: 'None' },
] as const;

/** Neighbourhoods grouped by city, in the order the list gives them. */
const CITIES = [...new Set(NEIGHBOURHOODS.map((n) => n.city))].map((city) => ({
  city,
  neighbourhoods: NEIGHBOURHOODS.filter((n) => n.city === city),
}));

const HEADINGS = {
  place: 'listing-place-heading',
  rent: 'listing-rent-heading',
  included: 'listing-included-heading',
  where: 'listing-where-heading',
} as const;

/**
 * Every field of a listing, for both new and existing listings. Validation is the server's own
 * schema, run on submit: problems are listed in a summary at the top (which takes focus) and
 * shown on each field. Problems the server finds land in the same places.
 */
export function ListingForm({
  initial,
  save,
  submitLabel,
  onSaved,
}: {
  initial: ListingFormValues;
  save: UseMutationResult<LandlordListing, Error, ListingInput>;
  submitLabel: string;
  onSaved: (listing: LandlordListing) => void;
}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problems, setProblems] = useState<string[]>([]);
  const [attempt, setAttempt] = useState(0);
  // Fixed for the life of the form, so the choices don't move while someone is filling it in.
  const [today] = useState(todayInWaterloo);
  const termStarts = termStartOptions(today, initial.availableFrom);

  const set = <K extends keyof ListingFormValues>(key: K, value: ListingFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const fail = (next: { errors: FieldErrors; problems: string[] }) => {
    setErrors(next.errors);
    setProblems(next.problems);
    setAttempt((n) => n + 1);
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending) return;
    const result = validateListing(values);
    if (!result.ok) {
      fail(result);
      return;
    }
    setErrors({});
    setProblems([]);
    save.mutate(result.input, {
      onSuccess: (listing) => onSaved(listing),
      onError: (error) => fail(serverProblems(error)),
    });
  };

  const summary: ErrorSummaryItem[] = [
    ...FIELD_ORDER.flatMap((key) => {
      const message = errors[key];
      return message ? [{ message, target: FIELD_IDS[key] }] : [];
    }),
    ...problems.map((message) => ({ message })),
  ];

  return (
    <form className={styles.form} onSubmit={onSubmit} noValidate>
      {summary.length > 0 ? <ErrorSummary items={summary} focusKey={attempt} /> : null}

      <section className={styles.section} aria-labelledby={HEADINGS.place}>
        <h2 id={HEADINGS.place} className={styles.heading}>
          The place
        </h2>
        <TextField
          id={FIELD_IDS.title}
          label="Title"
          hint={`What it is and where, in ${LIMITS.titleMin} to ${LIMITS.titleMax} characters. For example, “Bright room in a 5-bedroom house near Laurier”.`}
          autoComplete="off"
          value={values.title}
          onChange={(event) => set('title', event.target.value)}
          error={errors.title}
        />
        <TextArea
          id={FIELD_IDS.description}
          label="Description"
          hint={`At least ${LIMITS.descriptionMin} characters. What the place is like, what’s nearby, and who it would suit.`}
          rows={8}
          countLimit={LIMITS.descriptionMax}
          value={values.description}
          onChange={(event) => set('description', event.target.value)}
          error={errors.description}
        />
        <div
          id={FIELD_IDS.type}
          className={cx(styles.choices, errors.type && styles.invalid)}
          data-field=""
        >
          <ChoiceList
            legend="What you’re letting"
            name="type"
            choices={TYPE_CHOICES}
            value={values.type}
            onChange={(value) => set('type', value)}
            error={errors.type}
            announceError={false}
          />
        </div>
        <SelectField
          id={FIELD_IDS.propertyKind}
          label="Kind of place"
          placeholder="Choose…"
          width="medium"
          value={values.propertyKind}
          onChange={(event) => set('propertyKind', event.target.value)}
          error={errors.propertyKind}
        >
          {PROPERTY_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {KIND_LABELS[kind]}
            </option>
          ))}
        </SelectField>
        <SelectField
          id={FIELD_IDS.bedrooms}
          label="Bedrooms"
          hint={
            values.type === 'PRIVATE_ROOM'
              ? 'Every bedroom in the unit, including the one you’re letting.'
              : 'Choose “Studio” when the bed is in the living space.'
          }
          placeholder="Choose…"
          width="short"
          value={values.bedrooms}
          onChange={(event) => set('bedrooms', event.target.value)}
          error={errors.bedrooms}
        >
          {BEDROOM_CHOICES.map((n) => (
            <option key={n} value={String(n)}>
              {n === 0 ? 'Studio' : n}
            </option>
          ))}
        </SelectField>
        <SelectField
          id={FIELD_IDS.bathrooms}
          label="Bathrooms"
          hint="A half bathroom has a toilet and sink but no shower or bath."
          placeholder="Choose…"
          width="short"
          value={values.bathrooms}
          onChange={(event) => set('bathrooms', event.target.value)}
          error={errors.bathrooms}
        >
          {BATHROOM_CHOICES.map((n) => (
            <option key={n} value={String(n)}>
              {n}
            </option>
          ))}
        </SelectField>
      </section>

      <section className={styles.section} aria-labelledby={HEADINGS.rent}>
        <h2 id={HEADINGS.rent} className={styles.heading}>
          Rent and lease
        </h2>
        <TextField
          id={FIELD_IDS.rentCents}
          label="Rent per month"
          hint={`In dollars, from ${formatCad(LIMITS.rentCentsMin)} to ${formatCad(LIMITS.rentCentsMax)}.`}
          prefix="$"
          inputMode="decimal"
          autoComplete="off"
          width="short"
          value={values.rent}
          onChange={(event) => set('rent', event.target.value)}
          error={errors.rentCents}
        />
        <TextField
          id={FIELD_IDS.depositCents}
          label="Deposit"
          hint={`No more than one month’s rent (Ontario’s limit on rent deposits), and from ${formatCad(LIMITS.depositCentsMin)} to ${formatCad(LIMITS.depositCentsMax)}.`}
          prefix="$"
          inputMode="decimal"
          autoComplete="off"
          width="short"
          value={values.deposit}
          onChange={(event) => set('deposit', event.target.value)}
          error={errors.depositCents}
        />
        <SelectField
          id={FIELD_IDS.availableFrom}
          label="Lease starts"
          hint="Waterloo leases follow the academic terms, which start in January, May and September."
          placeholder="Choose a start date"
          width="medium"
          value={values.availableFrom}
          onChange={(event) => set('availableFrom', event.target.value)}
          error={errors.availableFrom}
        >
          {termStarts.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
        <div
          id={FIELD_IDS.leaseMonths}
          className={cx(styles.choices, errors.leaseMonths && styles.invalid)}
          data-field=""
        >
          <ChoiceList
            legend="Lease length"
            name="leaseMonths"
            choices={LEASE_CHOICES}
            value={values.leaseMonths}
            onChange={(value) => set('leaseMonths', value)}
            error={errors.leaseMonths}
            announceError={false}
          />
        </div>
      </section>

      <section className={styles.section} aria-labelledby={HEADINGS.included}>
        <h2 id={HEADINGS.included} className={styles.heading}>
          What’s included
        </h2>
        <div className={styles.checks}>
          <CheckboxField
            id={FIELD_IDS.furnished}
            label="Furnished"
            checked={values.furnished}
            onChange={(event) => set('furnished', event.target.checked)}
            error={errors.furnished}
          />
          <CheckboxField
            id={FIELD_IDS.utilitiesIncluded}
            label="Utilities included"
            hint="Heat, hydro and water are part of the rent, with no separate bills."
            checked={values.utilitiesIncluded}
            onChange={(event) => set('utilitiesIncluded', event.target.checked)}
            error={errors.utilitiesIncluded}
          />
          <CheckboxField
            id={FIELD_IDS.petsAllowed}
            label="Pets allowed"
            checked={values.petsAllowed}
            onChange={(event) => set('petsAllowed', event.target.checked)}
            error={errors.petsAllowed}
          />
          <CheckboxField
            id={FIELD_IDS.parking}
            label="Parking"
            checked={values.parking}
            onChange={(event) => set('parking', event.target.checked)}
            error={errors.parking}
          />
        </div>
        <SelectField
          id={FIELD_IDS.laundry}
          label="Laundry"
          placeholder="Choose…"
          width="medium"
          value={values.laundry}
          onChange={(event) => set('laundry', event.target.value)}
          error={errors.laundry}
        >
          {LAUNDRY_CHOICES.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </SelectField>
      </section>

      <section className={styles.section} aria-labelledby={HEADINGS.where}>
        <h2 id={HEADINGS.where} className={styles.heading}>
          Where it is
        </h2>
        <SelectField
          id={FIELD_IDS.neighbourhood}
          label="Neighbourhood"
          hint="The listing’s map shows an approximate spot in this neighbourhood, never the address."
          placeholder="Choose a neighbourhood"
          width="medium"
          value={values.neighbourhood}
          onChange={(event) => set('neighbourhood', event.target.value)}
          error={errors.neighbourhood}
        >
          {CITIES.map(({ city, neighbourhoods }) => (
            <optgroup key={city} label={city}>
              {neighbourhoods.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </optgroup>
          ))}
        </SelectField>
        <TextField
          id={FIELD_IDS.street}
          label="Street"
          hint="An approximate street or intersection only, like “Lester St near Columbia St W”. Never a unit number or a full address."
          autoComplete="off"
          value={values.street}
          onChange={(event) => set('street', event.target.value)}
          error={errors.street}
        />
      </section>

      <div className={styles.actions}>
        <Button type="submit" size="lg" pending={save.isPending}>
          {save.isPending ? 'Saving…' : submitLabel}
        </Button>
        <Link to="/landlord" className={styles.cancel}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
