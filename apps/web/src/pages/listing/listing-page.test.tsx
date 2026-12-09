import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { type Availability } from '@wr/shared';

import { reply, stubApi } from '../../test/api';
import { renderRoute } from '../../test/render';
import { LANDLORD, signedInAs, TENANT } from '../../test/viewers';
import { type ListingDetail } from './listing-query';

// jsdom can't run Leaflet; the real map is checked in the browser.
vi.mock('./listing-map', () => ({
  default: ({ lat, lng }: { lat: number; lng: number }) => (
    <p>
      Map centred on {lat}, {lng}
    </p>
  ),
}));

const ID = '2b7e9c41-6d3a-4f58-9e12-7c4a1b8d3f60';

function listing(overrides: Partial<ListingDetail> = {}): ListingDetail {
  return {
    id: ID,
    title: 'Furnished room in a five-bedroom house on Lester',
    description:
      'A furnished bedroom with a desk, bed and closet.\n\nThe kitchen was redone last year.\nTwo full bathrooms between five people.',
    type: 'PRIVATE_ROOM',
    propertyKind: 'HOUSE',
    bedrooms: 5,
    bathrooms: 2,
    rentCents: 89_500,
    depositCents: 50_000,
    availableFrom: '2027-09-01',
    leaseMonths: 8,
    furnished: true,
    petsAllowed: false,
    utilitiesIncluded: true,
    parking: false,
    laundry: 'IN_UNIT',
    neighbourhood: { id: 'northdale', name: 'Northdale', city: 'Waterloo' },
    street: 'Lester St near Columbia St W',
    location: { lat: 43.4762, lng: -80.5301 },
    distances: [
      {
        km: 0.62,
        walkMinutes: 8,
        landmark: { id: 'LAURIER', name: 'Wilfrid Laurier University' },
      },
      {
        km: 1.13,
        walkMinutes: 14,
        landmark: { id: 'UWATERLOO', name: 'University of Waterloo' },
      },
      {
        km: 14.94,
        walkMinutes: 187,
        landmark: { id: 'CONESTOGA_DOON', name: 'Conestoga College (Doon)' },
      },
    ],
    status: 'PUBLISHED',
    availability: 'AVAILABLE',
    landlord: { id: LANDLORD.id, name: 'Daniel Okafor', avatarUrl: null },
    isMine: false,
    publishedAt: '2026-11-12T15:00:00.000Z',
    ...overrides,
  };
}

function main() {
  return within(screen.getByRole('main'));
}

async function findTitle(name = 'Furnished room in a five-bedroom house on Lester') {
  return main().findByRole('heading', { level: 1, name });
}

function region(name: string) {
  return within(main().getByRole('region', { name }));
}

function leasePanel() {
  return within(main().getByRole('complementary', { name: 'Rent and lease' }));
}

/** The <dd> that answers a <dt> in the lease panel. */
function leaseTerm(term: string) {
  return leasePanel().getByText(term, { selector: 'dt' }).nextElementSibling;
}

describe('listing page', () => {
  it('shows a loading state, then the listing', async () => {
    const api = stubApi({ ListingPage: reply.data({ listing: listing() }) });
    renderRoute(`/listings/${ID}`);

    expect(main().getByRole('status')).toHaveTextContent('Loading the listing…');

    expect(await findTitle()).toBeVisible();
    expect(document.title).toBe(
      'Furnished room in a five-bedroom house on Lester · Waterloo Rentals',
    );
    expect(api.calls('ListingPage')[0]).toEqual({ id: ID });
    expect(main().getByText('Northdale, Waterloo', { selector: 'header p' })).toBeVisible();
    expect(main().getByText('Private room in a 5-bedroom house · 2 baths')).toBeVisible();

    const panel = leasePanel();
    expect(panel.getByText('$895').parentElement).toHaveTextContent('$895 a month');
    expect(leaseTerm('Lease')).toHaveTextContent('Sep 1, 2027 – Apr 30, 2028 8-month lease');
    expect(leaseTerm('Moves in')).toHaveTextContent('Sep 1, 2027');
    expect(leaseTerm('Deposit')).toHaveTextContent('$500 paid when you reserve');
    expect(panel.getByText('Daniel Okafor')).toBeVisible();
    expect(panel.getByText('Listed')).toHaveTextContent('Listed Nov 12, 2026');
    // The one place the site says its listings aren't real offers: next to the price.
    expect(panel.getByText('Sample listing.').parentElement).toHaveTextContent(
      'Sample listing. Places on Waterloo Rentals can’t actually be rented, and no real money changes hands.',
    );

    // Signed-out visitors sign in before starting a hold.
    expect(main().queryByRole('button')).not.toBeInTheDocument();
    expect(main().getByRole('link', { name: /sign in to reserve/i })).toHaveAttribute(
      'href',
      '/sign-in?returnTo=' + encodeURIComponent('/listings/' + ID),
    );
  });

  it('shows the description as text, in paragraphs and lines', async () => {
    stubApi({
      ListingPage: reply.data({
        listing: listing({
          description: 'First line\nsecond line\r\n\r\n\r\n<b>Not bold</b>\n\n  Third  ',
        }),
      }),
    });
    renderRoute(`/listings/${ID}`);
    await findTitle();

    const about = region('About this place');
    const paragraphs = about.getAllByText(/./, { selector: 'p' });
    expect(paragraphs.map((p) => p.innerHTML)).toEqual([
      'First line<br>second line',
      '&lt;b&gt;Not bold&lt;/b&gt;',
      'Third',
    ]);
  });

  it('says what’s included in plain words', async () => {
    stubApi({ ListingPage: reply.data({ listing: listing() }) });
    renderRoute(`/listings/${ID}`);
    await findTitle();

    const rows = region('What’s included')
      .getAllByRole('term')
      .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
    expect(rows).toEqual([
      ['Furniture', 'Furnished'],
      ['Utilities', 'Included in the rent'],
      ['Laundry', 'In-suite laundry'],
      ['Parking', 'No parking spot'],
      ['Pets', 'Not allowed'],
    ]);
  });

  it('says the opposite when the listing has none of the extras', async () => {
    stubApi({
      ListingPage: reply.data({
        listing: listing({
          furnished: false,
          utilitiesIncluded: false,
          laundry: 'NONE',
          parking: true,
          petsAllowed: true,
        }),
      }),
    });
    renderRoute(`/listings/${ID}`);
    await findTitle();

    const included = region('What’s included');
    expect(included.getByText('Unfurnished')).toBeVisible();
    expect(included.getByText('Paid by the tenant')).toBeVisible();
    expect(included.getByText('No laundry on site')).toBeVisible();
    expect(included.getByText('A spot comes with the place')).toBeVisible();
    expect(included.getByText('Allowed')).toBeVisible();
  });

  it('shows where it is: street, map and distances', async () => {
    stubApi({ ListingPage: reply.data({ listing: listing() }) });
    renderRoute(`/listings/${ID}`);
    await findTitle();

    const location = region('Location');
    expect(location.getByText('Lester St near Columbia St W')).toBeVisible();
    expect(location.getByRole('figure')).toHaveTextContent(
      'The shaded circle is the approximate area, not the exact address.',
    );
    expect(await location.findByText('Map centred on 43.4762, -80.5301')).toBeVisible();

    const distances = within(location.getByRole('list', { name: 'Distances' }))
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(distances).toEqual([
      'Wilfrid Laurier University0.6 km8 min walk',
      'University of Waterloo1.1 km14 min walk',
      // More than an hour on foot: no walking time.
      'Conestoga College (Doon)15 km',
    ]);
    expect(location.getByText(/straight line/)).toHaveTextContent('not the exact address');
  });

  it.each<[Availability, string, RegExp]>([
    ['AVAILABLE', 'Available', /No one has reserved this term yet/],
    ['ON_HOLD', 'On hold', /Someone is paying the deposit right now/],
    ['RESERVED', 'Reserved', /A tenant has paid the deposit for this term/],
  ])('says when the term is %s', async (availability, label, detail) => {
    stubApi({ ListingPage: reply.data({ listing: listing({ availability }) }) });
    renderRoute(`/listings/${ID}`);
    await findTitle();

    const panel = leasePanel();
    expect(panel.getByText(label)).toHaveTextContent(`Availability: ${label}`);
    expect(panel.getByText(detail)).toBeVisible();
  });

  it('shades the room for rent in a private-room listing', async () => {
    stubApi({ ListingPage: reply.data({ listing: listing() }) });
    renderRoute(`/listings/${ID}`);
    await findTitle();

    expect(region('Layout').getByRole('figure')).toHaveTextContent(
      'The shaded room is the one for rent.',
    );
  });

  it('shades nothing when the whole place is for rent', async () => {
    stubApi({
      ListingPage: reply.data({
        listing: listing({
          title: 'Two-bedroom apartment off King',
          type: 'ENTIRE_PLACE',
          propertyKind: 'APARTMENT',
          bedrooms: 2,
          bathrooms: 1,
        }),
      }),
    });
    renderRoute(`/listings/${ID}`);
    await findTitle('Two-bedroom apartment off King');

    expect(main().getByText('2-bedroom apartment · 1 bath')).toBeVisible();
    expect(region('Layout').getByRole('figure')).not.toHaveTextContent('shaded');
  });

  it('leaves out the listing date when there isn’t one', async () => {
    stubApi({ ListingPage: reply.data({ listing: listing({ publishedAt: null }) }) });
    renderRoute(`/listings/${ID}`);
    await findTitle();

    expect(leasePanel().getByText('Daniel Okafor')).toBeVisible();
    expect(leasePanel().queryByText('Listed')).not.toBeInTheDocument();
  });

  it('says so when there is no such listing', async () => {
    stubApi({ ListingPage: reply.data({ listing: null }) });
    renderRoute('/listings/not-a-listing');

    expect(
      await main().findByRole('heading', { level: 1, name: 'This listing isn’t available' }),
    ).toBeVisible();
    expect(main().getByText(/taken it down, or the link may be wrong/)).toBeVisible();
    expect(main().getByRole('link', { name: 'See the newest listings' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(document.title).toBe('Listing not found · Waterloo Rentals');
  });

  it('explains a failure and recovers on retry', async () => {
    const user = userEvent.setup();
    const api = stubApi({ ListingPage: reply.offline() });
    renderRoute(`/listings/${ID}`);

    const alert = await main().findByRole('alert');
    expect(alert).toHaveTextContent(
      'Couldn’t reach the server. Check your connection and try again.',
    );
    expect(
      main().getByRole('heading', { level: 1, name: 'We couldn’t load this listing' }),
    ).toBeVisible();

    const failedAttempts = api.calls('ListingPage').length;
    api.set('ListingPage', reply.data({ listing: listing() }));
    await user.click(main().getByRole('button', { name: 'Try again' }));

    expect(await findTitle()).toBeVisible();
    expect(main().queryByRole('alert')).not.toBeInTheDocument();
    expect(api.calls('ListingPage')).toHaveLength(failedAttempts + 1);
  });

  it('shows its owner the draft notice and the way to edit', async () => {
    stubApi({
      Viewer: signedInAs(LANDLORD),
      ListingPage: reply.data({ listing: listing({ isMine: true, status: 'DRAFT' }) }),
    });
    renderRoute(`/listings/${ID}`);
    await findTitle();

    expect(main().getByText('This listing is a draft')).toBeVisible();
    expect(
      main().getByText('Only you can see it. Tenants see it once it’s published.'),
    ).toBeVisible();
    expect(main().getByRole('link', { name: 'Edit listing' })).toHaveAttribute(
      'href',
      `/landlord/listings/${ID}/edit`,
    );
  });

  it('tells its owner an archived listing is hidden', async () => {
    stubApi({
      Viewer: signedInAs(LANDLORD),
      ListingPage: reply.data({ listing: listing({ isMine: true, status: 'ARCHIVED' }) }),
    });
    renderRoute(`/listings/${ID}`);
    await findTitle();

    expect(main().getByText('This listing is archived')).toBeVisible();
    expect(main().getByRole('link', { name: 'Edit listing' })).toBeVisible();
  });

  it('gives its owner only the edit link once it’s published', async () => {
    stubApi({
      Viewer: signedInAs(LANDLORD),
      ListingPage: reply.data({ listing: listing({ isMine: true }) }),
    });
    renderRoute(`/listings/${ID}`);
    await findTitle();

    expect(main().getByRole('link', { name: 'Edit listing' })).toBeVisible();
    expect(main().queryByText(/Only you can see it/)).not.toBeInTheDocument();
  });

  it('shows anyone else neither the notice nor the edit link', async () => {
    stubApi({
      Viewer: signedInAs(TENANT),
      ListingPage: reply.data({ listing: listing({ isMine: false }) }),
    });
    renderRoute(`/listings/${ID}`);
    await findTitle();

    expect(main().queryByRole('link', { name: 'Edit listing' })).not.toBeInTheDocument();
    expect(main().queryByText(/Only you can see it/)).not.toBeInTheDocument();
  });
});
