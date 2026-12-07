import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { type ListingStatus } from '@wr/shared';

import { reply, type StubHandler, stubApi } from '../../test/api';
import { renderRoute } from '../../test/render';
import { LANDLORD, signedInAs } from '../../test/viewers';
import { landlordNotice } from './landlord-notice';
// Loaded up front so the lazy route resolves at once in these tests.
import './landlord-page';
import { type LandlordListing } from './landlord-queries';

const DRAFT: LandlordListing = {
  id: '7d0c2f1e-3b4a-4c5d-8e6f-1a2b3c4d5e01',
  title: 'Bright room in a 5-bedroom house near Laurier',
  status: 'DRAFT',
  availability: 'AVAILABLE',
  type: 'PRIVATE_ROOM',
  propertyKind: 'HOUSE',
  bedrooms: 5,
  bathrooms: 2,
  laundry: 'IN_UNIT',
  rentCents: 98_000,
  availableFrom: '2027-09-01',
  leaseMonths: 12,
  neighbourhood: { id: 'northdale', name: 'Northdale' },
};

const PUBLISHED: LandlordListing = {
  id: '7d0c2f1e-3b4a-4c5d-8e6f-1a2b3c4d5e02',
  title: 'Two-bedroom apartment above a bakery',
  status: 'PUBLISHED',
  availability: 'ON_HOLD',
  type: 'ENTIRE_PLACE',
  propertyKind: 'APARTMENT',
  bedrooms: 2,
  bathrooms: 1,
  laundry: 'IN_BUILDING',
  rentCents: 165_000,
  availableFrom: '2027-01-01',
  leaseMonths: 4,
  neighbourhood: { id: 'uptown', name: 'Uptown Waterloo' },
};

const ARCHIVED: LandlordListing = {
  id: '7d0c2f1e-3b4a-4c5d-8e6f-1a2b3c4d5e03',
  title: 'Basement studio off Erb Street',
  status: 'ARCHIVED',
  availability: 'AVAILABLE',
  type: 'ENTIRE_PLACE',
  propertyKind: 'BASEMENT',
  bedrooms: 0,
  bathrooms: 1,
  laundry: 'NONE',
  rentCents: 85_050,
  availableFrom: '2027-05-01',
  leaseMonths: 8,
  neighbourhood: { id: 'westvale', name: 'Westvale' },
};

/** A small fake of the server: the listings live here, and status changes really change them. */
function landlordApi(initial: LandlordListing[], handlers: Record<string, StubHandler> = {}) {
  let rows = initial;
  return stubApi({
    Viewer: signedInAs(LANDLORD),
    LandlordListings: () => reply.data({ myListings: rows }),
    SetListingStatus: ({ id, status }) => {
      rows = rows.map((row) => (row.id === id ? { ...row, status: status as ListingStatus } : row));
      return reply.data({ setListingStatus: rows.find((row) => row.id === id) });
    },
    ...handlers,
  });
}

function main() {
  return within(screen.getByRole('main'));
}

/** The ledger row for a listing, found by its title. */
function row(listing: LandlordListing) {
  const heading = main().getByRole('heading', { level: 2, name: listing.title });
  const item = heading.closest('li');
  if (!item) throw new Error(`no row for ${listing.title}`);
  return within(item);
}

describe('landlord dashboard', () => {
  it('lists the landlord’s listings as ledger rows', async () => {
    landlordApi([DRAFT, PUBLISHED, ARCHIVED]);
    renderRoute('/landlord');

    expect(await main().findByRole('heading', { level: 1, name: 'Your listings' })).toBeVisible();
    expect(document.title).toBe('Your listings · Waterloo Rentals');
    expect(main().getByRole('link', { name: 'New listing' })).toHaveAttribute(
      'href',
      '/landlord/listings/new',
    );
    await main().findByRole('heading', { level: 2, name: DRAFT.title });
    expect(main().getByText('3 listings: 1 published, 1 draft, 1 archived')).toBeVisible();
    expect(
      main()
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent),
    ).toEqual([DRAFT.title, PUBLISHED.title, ARCHIVED.title]);

    // Owners can open their own drafts.
    const draft = row(DRAFT);
    expect(draft.getByRole('link', { name: DRAFT.title })).toHaveAttribute(
      'href',
      `/listings/${DRAFT.id}`,
    );
    expect(draft.getByText('Northdale · Private room in a 5-bedroom house')).toBeVisible();
    const facts = draft.getAllByRole('term').map((term) => term.textContent);
    expect(facts).toEqual(['Rent', 'Term', 'Status']);
    const values = draft.getAllByRole('definition').map((value) => value.textContent);
    expect(values).toEqual([
      '$980 a month',
      'Sep 1, 2027 – Aug 31, 2028' + '12-month lease',
      'Draft' + 'Only you can see it',
    ]);
    expect(draft.getByRole('link', { name: `Edit “${DRAFT.title}”` })).toHaveAttribute(
      'href',
      `/landlord/listings/${DRAFT.id}/edit`,
    );
    expect(draft.getAllByRole('button').map((b) => b.textContent)).toEqual([
      `Publish “${DRAFT.title}”`,
      `Archive “${DRAFT.title}”`,
    ]);

    // Published listings say whether the term is still free.
    const published = row(PUBLISHED);
    expect(published.getByText('Uptown Waterloo · 2-bedroom apartment')).toBeVisible();
    expect(published.getAllByRole('definition').map((value) => value.textContent)).toEqual([
      '$1,650 a month',
      'Jan 1 – Apr 30, 2027' + '4-month lease',
      'Published' + 'On hold',
    ]);
    expect(published.getAllByRole('button').map((b) => b.textContent)).toEqual([
      `Unpublish “${PUBLISHED.title}”`,
      `Archive “${PUBLISHED.title}”`,
    ]);

    const archived = row(ARCHIVED);
    expect(archived.getByText('Westvale · Basement studio')).toBeVisible();
    expect(archived.getAllByRole('definition').map((value) => value.textContent)).toEqual([
      '$850.50 a month',
      'May 1 – Dec 31, 2027' + '8-month lease',
      'Archived' + 'Only you can see it',
    ]);
    expect(archived.getAllByRole('button').map((b) => b.textContent)).toEqual([
      `Restore “${ARCHIVED.title}”`,
    ]);
  });

  it('publishes a draft, keeps focus on the button and refreshes the list', async () => {
    const user = userEvent.setup();
    const api = landlordApi([DRAFT]);
    renderRoute('/landlord');

    const publish = await main().findByRole('button', { name: `Publish “${DRAFT.title}”` });
    const loads = api.calls('LandlordListings').length;
    await user.click(publish);

    expect(await row(DRAFT).findByText('Published')).toBeVisible();
    expect(api.calls('SetListingStatus')).toEqual([{ id: DRAFT.id, status: 'PUBLISHED' }]);
    await waitFor(() => expect(api.calls('LandlordListings').length).toBeGreaterThan(loads));
    expect(row(DRAFT).getByText('Available')).toBeVisible();
    expect(main().getByText('1 listing: 1 published')).toBeVisible();

    // The same button, still focused, now offers the way back.
    expect(publish).toHaveAccessibleName(`Unpublish “${DRAFT.title}”`);
    expect(publish).toHaveFocus();
    expect(screen.getByText(`Published “${DRAFT.title}”. Anyone can see it now.`)).toHaveAttribute(
      'role',
      'status',
    );

    await user.click(publish);
    expect(await row(DRAFT).findByText('Draft')).toBeVisible();
    expect(api.calls('SetListingStatus')).toEqual([
      { id: DRAFT.id, status: 'PUBLISHED' },
      { id: DRAFT.id, status: 'DRAFT' },
    ]);
    expect(
      screen.getByText(`Unpublished “${DRAFT.title}”. It’s a draft again, so only you can see it.`),
    ).toBeInTheDocument();
  });

  it('archives and restores, moving focus to the action that is left', async () => {
    const user = userEvent.setup();
    const api = landlordApi([PUBLISHED]);
    renderRoute('/landlord');

    await user.click(await main().findByRole('button', { name: `Archive “${PUBLISHED.title}”` }));

    const restore = await main().findByRole('button', { name: `Restore “${PUBLISHED.title}”` });
    await waitFor(() => expect(restore).toHaveFocus());
    expect(row(PUBLISHED).getByText('Archived')).toBeVisible();
    expect(
      screen.getByText(`Archived “${PUBLISHED.title}”. Only you can see it now.`),
    ).toBeInTheDocument();

    await user.click(restore);
    expect(await row(PUBLISHED).findByText('Draft')).toBeVisible();
    expect(restore).toHaveAccessibleName(`Publish “${PUBLISHED.title}”`);
    expect(restore).toHaveFocus();
    expect(screen.getByText(`Restored “${PUBLISHED.title}” to your drafts.`)).toBeInTheDocument();
    expect(api.calls('SetListingStatus')).toEqual([
      { id: PUBLISHED.id, status: 'ARCHIVED' },
      { id: PUBLISHED.id, status: 'DRAFT' },
    ]);
  });

  it('shows a pending button while the change is saving', async () => {
    const user = userEvent.setup();
    landlordApi([DRAFT], { SetListingStatus: reply.hang() });
    renderRoute('/landlord');

    const publish = await main().findByRole('button', { name: `Publish “${DRAFT.title}”` });
    await user.click(publish);

    expect(publish).toHaveAccessibleName(`Publishing… “${DRAFT.title}”`);
    expect(publish).toHaveAttribute('aria-disabled', 'true');
    // The row's other change waits too.
    expect(row(DRAFT).getByRole('button', { name: `Archive “${DRAFT.title}”` })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('explains a change that failed next to its row', async () => {
    const user = userEvent.setup();
    landlordApi([DRAFT, PUBLISHED], {
      SetListingStatus: ({ id }) =>
        id === DRAFT.id
          ? reply.error('FORBIDDEN', 'Only the listing’s landlord can change it.')
          : reply.error('NOT_FOUND', 'Listing not found.'),
    });
    renderRoute('/landlord');

    const publish = await main().findByRole('button', { name: `Publish “${DRAFT.title}”` });
    await user.click(publish);

    expect(await row(DRAFT).findByRole('alert')).toHaveTextContent(
      `Couldn’t publish “${DRAFT.title}”. Only the listing’s landlord can change it.`,
    );
    expect(row(DRAFT).getByText('Draft')).toBeVisible();
    expect(publish).toHaveFocus();
    expect(publish).not.toHaveAttribute('aria-disabled');
    expect(row(PUBLISHED).queryByRole('alert')).not.toBeInTheDocument();

    await user.click(row(PUBLISHED).getByRole('button', { name: /^Archive/ }));
    expect(await row(PUBLISHED).findByRole('alert')).toHaveTextContent(
      `Couldn’t archive “${PUBLISHED.title}”. This listing doesn’t exist any more, or it isn’t one of yours.`,
    );
  });

  it('says so when the network is down', async () => {
    const user = userEvent.setup();
    landlordApi([ARCHIVED], { SetListingStatus: reply.offline() });
    renderRoute('/landlord');

    await user.click(await main().findByRole('button', { name: /^Restore/ }));

    expect(await row(ARCHIVED).findByRole('alert')).toHaveTextContent(
      `Couldn’t restore “${ARCHIVED.title}”. Couldn’t reach the server. Check your connection and try again.`,
    );
  });

  it('shows a loading skeleton in a status region', async () => {
    landlordApi([], { LandlordListings: reply.hang() });
    renderRoute('/landlord');

    const loading = await main().findByText('Loading your listings…');
    expect(loading.closest('[role="status"]')).not.toBeNull();
    expect(main().getByRole('heading', { level: 1, name: 'Your listings' })).toBeVisible();
  });

  it('explains a failed load and recovers on retry', async () => {
    const user = userEvent.setup();
    const api = landlordApi([DRAFT], {
      LandlordListings: reply.error('RATE_LIMITED', 'Too many requests.', {
        retryAfterSeconds: 20,
      }),
    });
    renderRoute('/landlord');

    const alert = await main().findByRole('alert');
    expect(alert).toHaveTextContent('Your listings didn’t load');
    expect(alert).toHaveTextContent('Try again in 20 seconds.');

    api.set('LandlordListings', reply.data({ myListings: [DRAFT] }));
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));

    expect(await main().findByRole('heading', { level: 2, name: DRAFT.title })).toBeVisible();
    expect(main().queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says what to do when there are no listings yet', async () => {
    landlordApi([]);
    renderRoute('/landlord');

    const empty = await main().findByRole('region', { name: 'You haven’t listed anything yet' });
    expect(within(empty).getByRole('link', { name: 'New listing' })).toHaveAttribute(
      'href',
      '/landlord/listings/new',
    );
    // One way to start, not two.
    expect(main().getAllByRole('link', { name: 'New listing' })).toHaveLength(1);
    expect(main().queryByRole('list')).not.toBeInTheDocument();
  });

  it('shows the editor’s message once, then drops it from history', async () => {
    landlordApi([DRAFT]);
    const { router } = renderRoute('/about');
    await screen.findByRole('heading', { level: 1, name: 'About Waterloo Rentals' });

    const message = `Saved “${DRAFT.title}” as a draft. Publish it when you’re ready.`;
    await act(() => router.navigate('/landlord', { state: landlordNotice(message) }));

    const notice = await main().findByText(message);
    expect(notice.closest('[role="status"]')).not.toBeNull();
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(router.state.location.pathname).toBe('/landlord');
    // Still on screen: only the history entry forgot it.
    expect(main().getByText(message)).toBeVisible();
  });
});
