import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { type ListingInput, nextTermStarts, todayInWaterloo } from '@wr/shared';

import { reply, type StubHandler, stubApi } from '../../test/api';
import { renderRoute } from '../../test/render';
import { LANDLORD, signedInAs } from '../../test/viewers';
// Loaded up front so the lazy routes resolve at once in these tests.
import './landlord-page';
import './listing-editor-page';
import { type LandlordListing } from './landlord-queries';

const ID = '5a1f3c2e-8b7d-4e6f-9a0b-1c2d3e4f5a60';
/** The third term start from today, whatever today is. */
const START = nextTermStarts(todayInWaterloo(), 6)[2]!;

const INPUT: ListingInput = {
  title: 'Bright room in a 5-bedroom house near Laurier',
  description: 'A sunny room on a quiet street, ten minutes on foot from Laurier and the LRT.',
  type: 'PRIVATE_ROOM',
  propertyKind: 'HOUSE',
  bedrooms: 5,
  bathrooms: 1.5,
  rentCents: 105_050,
  depositCents: 50_000,
  availableFrom: START,
  leaseMonths: 8,
  furnished: true,
  petsAllowed: false,
  utilitiesIncluded: true,
  parking: false,
  laundry: 'IN_BUILDING',
  neighbourhood: 'northdale',
  street: 'Lester St near Columbia St W',
};

/** What the API returns for a saved listing (the dashboard's fields). */
function saved(input: ListingInput, status: LandlordListing['status'] = 'DRAFT'): LandlordListing {
  return {
    id: ID,
    title: input.title,
    status,
    availability: 'AVAILABLE',
    type: input.type,
    propertyKind: input.propertyKind,
    bedrooms: input.bedrooms,
    bathrooms: input.bathrooms,
    laundry: input.laundry,
    rentCents: input.rentCents,
    availableFrom: input.availableFrom,
    leaseMonths: input.leaseMonths,
    neighbourhood: { id: input.neighbourhood, name: 'Northdale' },
  };
}

/** The listing as the listing page's query returns it (the editor shares that query). */
const EXISTING = {
  id: ID,
  title: 'Room in a shared house on Hazel Street',
  description: 'A furnished room in a five-bedroom house, two minutes from the Laurier campus.',
  type: 'PRIVATE_ROOM',
  propertyKind: 'HOUSE',
  bedrooms: 5,
  bathrooms: 2,
  rentCents: 98_000,
  depositCents: 49_050,
  // Not one of the next six term starts: the editor must keep it.
  availableFrom: '2026-09-01',
  leaseMonths: 12,
  furnished: true,
  petsAllowed: false,
  utilitiesIncluded: true,
  parking: true,
  laundry: 'IN_UNIT',
  neighbourhood: { id: 'northdale', name: 'Northdale', city: 'Waterloo' },
  street: 'Hazel St near Albert St',
  location: { lat: 43.4757, lng: -80.5333 },
  distances: [],
  status: 'PUBLISHED',
  availability: 'AVAILABLE',
  landlord: { id: LANDLORD.id, name: LANDLORD.name, avatarUrl: null },
  isMine: true,
  publishedAt: '2026-11-20T15:00:00.000Z',
};

function main() {
  return within(screen.getByRole('main'));
}

function editorApi(handlers: Record<string, StubHandler> = {}) {
  return stubApi({
    Viewer: signedInAs(LANDLORD),
    LandlordListings: reply.data({ myListings: [] }),
    ...handlers,
  });
}

async function fill(user: UserEvent, label: string, text: string) {
  const field = screen.getByLabelText(label);
  await user.clear(field);
  await user.click(field);
  await user.paste(text);
}

/** Fills in every field of a new listing with INPUT (title padded, rent typed loosely). */
async function fillForm(user: UserEvent) {
  await fill(user, 'Title', `  ${INPUT.title} `);
  await fill(user, 'Description', INPUT.description);
  await user.click(screen.getByRole('radio', { name: 'Private room' }));
  await user.selectOptions(screen.getByLabelText('Kind of place'), 'House');
  await user.selectOptions(screen.getByLabelText('Bedrooms'), '5');
  await user.selectOptions(screen.getByLabelText('Bathrooms'), '1.5');
  await fill(user, 'Rent per month', '$1,050.50');
  await fill(user, 'Deposit', '500');
  await user.selectOptions(screen.getByLabelText('Lease starts'), START);
  await user.click(screen.getByRole('radio', { name: '8 months' }));
  await user.click(screen.getByLabelText('Furnished'));
  await user.click(screen.getByLabelText('Utilities included'));
  await user.selectOptions(screen.getByLabelText('Laundry'), 'In the building');
  await user.selectOptions(screen.getByLabelText('Neighbourhood'), 'Northdale');
  await fill(user, 'Street', INPUT.street);
}

describe('new listing', () => {
  it('offers every field, with the term starts and neighbourhoods to choose from', async () => {
    editorApi();
    renderRoute('/landlord/listings/new');

    expect(await main().findByRole('heading', { level: 1, name: 'New listing' })).toBeVisible();
    expect(document.title).toBe('New listing · Waterloo Rentals');

    const starts = within(screen.getByLabelText('Lease starts')).getAllByRole('option');
    expect(starts.map((option) => option.textContent)).toEqual([
      'Choose a start date',
      ...nextTermStarts(todayInWaterloo(), 6).map(
        (date) =>
          expect.stringMatching(
            new RegExp(`^\\w+ ${date.slice(0, 4)} \\(starts \\w{3} 1\\)$`),
          ) as unknown as string,
      ),
    ]);
    const bedrooms = within(screen.getByLabelText('Bedrooms')).getAllByRole('option');
    expect(bedrooms.map((option) => option.textContent)).toEqual([
      'Choose…',
      'Studio',
      ...['1', '2', '3', '4', '5', '6', '7', '8'],
    ]);
    expect(within(screen.getByLabelText('Bathrooms')).getAllByRole('option')).toHaveLength(13);
    const neighbourhoods = screen.getByLabelText('Neighbourhood');
    expect(within(neighbourhoods).getByRole('group', { name: 'Waterloo' })).toBeInTheDocument();
    expect(within(neighbourhoods).getByRole('group', { name: 'Kitchener' })).toBeInTheDocument();
    expect(screen.getByLabelText('Rent per month')).toHaveAttribute('inputmode', 'decimal');
    expect(screen.getByLabelText('Deposit')).toHaveAccessibleDescription(
      /No more than one month’s rent/,
    );
    expect(main().getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', '/landlord');
  });

  it('checks the form in the browser first: a focused summary, then each field', async () => {
    const user = userEvent.setup();
    const api = editorApi();
    renderRoute('/landlord/listings/new');

    await user.click(await main().findByRole('button', { name: 'Save draft' }));

    const summary = await main().findByRole('alert', { name: 'There’s a problem' });
    expect(summary).toHaveFocus();
    expect(
      within(summary)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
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

    const title = screen.getByLabelText('Title');
    expect(title).toHaveAttribute('aria-invalid', 'true');
    expect(title).toHaveAccessibleDescription(/Error: Enter a title$/);
    expect(screen.getByLabelText('Rent per month')).toHaveAccessibleDescription(
      /Error: Enter the monthly rent$/,
    );

    // Each problem links to its field.
    await user.click(within(summary).getByRole('link', { name: 'Choose the kind of place' }));
    expect(screen.getByLabelText('Kind of place')).toHaveFocus();
    await user.click(within(summary).getByRole('link', { name: /entire place or a private room/ }));
    expect(screen.getByRole('radio', { name: 'Entire place' })).toHaveFocus();

    // Fixing some fields and trying again narrows the list, and the summary takes focus again.
    await fill(user, 'Title', 'Studio');
    await fill(user, 'Rent per month', 'about 900');
    await user.click(main().getByRole('button', { name: 'Save draft' }));
    expect(summary).toHaveFocus();
    expect(within(summary).getAllByRole('link')[0]).toHaveTextContent(
      'Use at least 8 characters for the title',
    );
    expect(within(summary).getByRole('link', { name: /in dollars, like 950/ })).toHaveTextContent(
      'Enter the monthly rent in dollars, like 950',
    );

    expect(api.calls('CreateListing')).toHaveLength(0);
  });

  it('applies the deposit rule before sending anything', async () => {
    const user = userEvent.setup();
    const api = editorApi();
    renderRoute('/landlord/listings/new');
    await main().findByRole('heading', { level: 1, name: 'New listing' });

    await fillForm(user);
    await fill(user, 'Deposit', '1100');
    await user.click(main().getByRole('button', { name: 'Save draft' }));

    const summary = await main().findByRole('alert', { name: 'There’s a problem' });
    expect(
      within(summary)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['A deposit can’t be more than one month’s rent']);
    expect(screen.getByLabelText('Deposit')).toHaveAttribute('aria-invalid', 'true');
    expect(api.calls('CreateListing')).toHaveLength(0);
  });

  it('saves a draft with the exact input, then shows it on the dashboard', async () => {
    const user = userEvent.setup();
    const api = editorApi({
      CreateListing: ({ input }) => reply.data({ createListing: saved(input as ListingInput) }),
      LandlordListings: reply.data({ myListings: [saved(INPUT)] }),
    });
    const { router } = renderRoute('/landlord/listings/new');
    await main().findByRole('heading', { level: 1, name: 'New listing' });

    await fillForm(user);
    await user.click(main().getByRole('button', { name: 'Save draft' }));

    expect(await main().findByRole('heading', { level: 1, name: 'Your listings' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/landlord');
    // Focus moves to the new page (to <main> if the lazy page was still loading, else its h1).
    expect(screen.getByRole('main')).toContainElement(document.activeElement as HTMLElement);
    expect(api.calls('CreateListing')).toEqual([{ input: INPUT }]);
    expect(
      main().getByText(`Saved “${INPUT.title}” as a draft. Publish it when you’re ready.`),
    ).toBeVisible();
    expect(await main().findByRole('heading', { level: 2, name: INPUT.title })).toBeInTheDocument();
  });

  it('puts the server’s field errors on the same fields', async () => {
    const user = userEvent.setup();
    editorApi({
      CreateListing: reply.error('BAD_USER_INPUT', 'Some fields need attention.', {
        fieldErrors: {
          street: ['Use a street or an intersection, not a full address'],
          depositCents: ['A deposit can’t be more than one month’s rent'],
          _: ['Unrecognized key: "photos"'],
        },
      }),
    });
    const { router } = renderRoute('/landlord/listings/new');
    await main().findByRole('heading', { level: 1, name: 'New listing' });

    await fillForm(user);
    await user.click(main().getByRole('button', { name: 'Save draft' }));

    const summary = await main().findByRole('alert', { name: 'There’s a problem' });
    await waitFor(() => expect(summary).toHaveFocus());
    // In the order of the form, then what belongs to no field.
    expect(
      within(summary)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'A deposit can’t be more than one month’s rent',
      'Use a street or an intersection, not a full address',
      'Unrecognized key: "photos"',
    ]);
    expect(screen.getByLabelText('Street')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Street')).toHaveAccessibleDescription(
      /Error: Use a street or an intersection, not a full address$/,
    );
    expect(screen.getByLabelText('Deposit')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Title')).not.toHaveAttribute('aria-invalid');
    expect(main().getByRole('button', { name: 'Save draft' })).not.toHaveAttribute('aria-disabled');
    expect(router.state.location.pathname).toBe('/landlord/listings/new');
  });

  it('explains other failures in plain words and keeps what was typed', async () => {
    const user = userEvent.setup();
    editorApi({ CreateListing: reply.offline() });
    renderRoute('/landlord/listings/new');
    await main().findByRole('heading', { level: 1, name: 'New listing' });

    await fillForm(user);
    await user.click(main().getByRole('button', { name: 'Save draft' }));

    const summary = await main().findByRole('alert', { name: 'There’s a problem' });
    expect(summary).toHaveTextContent(
      'Couldn’t reach the server. Check your connection and try again.',
    );
    expect(within(summary).queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue(`  ${INPUT.title} `);
  });

  it('sends one request however often Save is pressed', async () => {
    const user = userEvent.setup();
    const api = editorApi({ CreateListing: reply.hang() });
    renderRoute('/landlord/listings/new');
    await main().findByRole('heading', { level: 1, name: 'New listing' });

    await fillForm(user);
    const save = main().getByRole('button', { name: 'Save draft' });
    await user.click(save);
    expect(save).toHaveTextContent('Saving…');
    expect(save).toHaveAttribute('aria-disabled', 'true');
    await user.click(save);
    await user.type(screen.getByLabelText('Street'), '{Enter}');

    expect(api.calls('CreateListing')).toHaveLength(1);
  });
});

describe('edit listing', () => {
  it('loads the listing into the form and saves the changes', async () => {
    const user = userEvent.setup();
    const api = editorApi({
      ListingPage: reply.data({ listing: EXISTING }),
      UpdateListing: ({ input }) =>
        reply.data({ updateListing: saved(input as ListingInput, 'PUBLISHED') }),
    });
    const { router } = renderRoute(`/landlord/listings/${ID}/edit`);

    expect(
      await main().findByRole('heading', { level: 1, name: `Edit “${EXISTING.title}”` }),
    ).toBeVisible();
    expect(document.title).toBe(`Edit ${EXISTING.title} · Waterloo Rentals`);
    expect(main().getByText(/^Published: your changes show to everyone/)).toBeVisible();
    expect(api.calls('ListingPage')[0]).toEqual({ id: ID });

    expect(screen.getByLabelText('Title')).toHaveValue(EXISTING.title);
    expect(screen.getByRole('radio', { name: 'Private room' })).toBeChecked();
    expect(screen.getByLabelText('Kind of place')).toHaveValue('HOUSE');
    expect(screen.getByLabelText('Bedrooms')).toHaveValue('5');
    expect(screen.getByLabelText('Bathrooms')).toHaveValue('2');
    expect(screen.getByLabelText('Rent per month')).toHaveValue('980');
    expect(screen.getByLabelText('Deposit')).toHaveValue('490.50');
    // Its start date isn't one of the next six, so it is offered as it is.
    expect(screen.getByLabelText('Lease starts')).toHaveDisplayValue(
      'September 2026 (starts Sep 1, the current date)',
    );
    expect(screen.getByRole('radio', { name: '12 months' })).toBeChecked();
    expect(screen.getByLabelText('Parking')).toBeChecked();
    expect(screen.getByLabelText('Pets allowed')).not.toBeChecked();
    expect(screen.getByLabelText('Laundry')).toHaveValue('IN_UNIT');
    expect(screen.getByLabelText('Neighbourhood')).toHaveValue('northdale');
    expect(screen.getByLabelText('Street')).toHaveValue(EXISTING.street);

    await fill(user, 'Rent per month', '1000');
    await user.click(screen.getByLabelText('Pets allowed'));
    await user.click(main().getByRole('button', { name: 'Save changes' }));

    expect(await main().findByRole('heading', { level: 1, name: 'Your listings' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/landlord');
    expect(api.calls('UpdateListing')).toEqual([
      {
        id: ID,
        input: {
          title: EXISTING.title,
          description: EXISTING.description,
          type: 'PRIVATE_ROOM',
          propertyKind: 'HOUSE',
          bedrooms: 5,
          bathrooms: 2,
          rentCents: 100_000,
          depositCents: 49_050,
          availableFrom: '2026-09-01',
          leaseMonths: 12,
          furnished: true,
          petsAllowed: true,
          utilitiesIncluded: true,
          parking: true,
          laundry: 'IN_UNIT',
          neighbourhood: 'northdale',
          street: EXISTING.street,
        },
      },
    ]);
    expect(main().getByText(`Saved your changes to “${EXISTING.title}”.`)).toBeVisible();
  });

  it('refuses someone else’s listing', async () => {
    editorApi({ ListingPage: reply.data({ listing: { ...EXISTING, isMine: false } }) });
    renderRoute(`/landlord/listings/${ID}/edit`);

    expect(
      await main().findByRole('heading', { level: 1, name: 'You can’t edit this listing' }),
    ).toBeVisible();
    expect(main().getByText(/It belongs to another landlord/)).toBeVisible();
    expect(main().getByRole('link', { name: 'Back to your listings' })).toHaveAttribute(
      'href',
      '/landlord',
    );
    expect(screen.queryByLabelText('Title')).not.toBeInTheDocument();
  });

  it('says when there is no such listing', async () => {
    editorApi({ ListingPage: reply.data({ listing: null }) });
    renderRoute(`/landlord/listings/${ID}/edit`);

    expect(
      await main().findByRole('heading', { level: 1, name: 'We couldn’t find that listing' }),
    ).toBeVisible();
    expect(document.title).toBe('Listing not found · Waterloo Rentals');
    expect(main().getByRole('link', { name: 'Back to your listings' })).toBeVisible();
  });

  it('shows a skeleton while loading, and a retry when loading fails', async () => {
    const user = userEvent.setup();
    const api = editorApi({ ListingPage: reply.offline() });
    renderRoute(`/landlord/listings/${ID}/edit`);

    expect(await main().findByRole('heading', { level: 1, name: 'Edit listing' })).toBeVisible();
    const alert = await main().findByRole('alert');
    expect(alert).toHaveTextContent('This listing didn’t load');

    api.set('ListingPage', reply.hang());
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await main().findByText('Loading the listing…')).toBeInTheDocument();
  });
});
