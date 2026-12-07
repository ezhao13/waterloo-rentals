import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { type HomeListingsQuery, type ListingRowFragment } from '../../gql/graphql';
import { reply, stubApi } from '../../test/api';
import { renderRoute } from '../../test/render';

const NO_NEIGHBOURHOODS = reply.data({ neighbourhoods: [] });

function listing(
  id: string,
  title: string,
  neighbourhood: string,
  rentCents: number,
  overrides: Partial<ListingRowFragment> = {},
): ListingRowFragment {
  return {
    id,
    title,
    type: 'ENTIRE_PLACE',
    propertyKind: 'APARTMENT',
    bedrooms: 2,
    bathrooms: 1,
    rentCents,
    availableFrom: '2027-05-01',
    leaseMonths: 4,
    furnished: false,
    utilitiesIncluded: false,
    laundry: 'IN_BUILDING',
    parking: false,
    petsAllowed: false,
    availability: 'AVAILABLE',
    neighbourhood: { id: neighbourhood.toLowerCase(), name: neighbourhood, city: 'Waterloo' },
    distances: [{ km: 0.82, walkMinutes: 10, landmark: { id: 'UWATERLOO', shortName: 'UW' } }],
    ...overrides,
  };
}

const FIRST_PAGE = [
  listing(
    '5f0c9a12-0001-4c1e-9a53-0d2e8f7b1c01',
    'Bright room steps from Phillip Street',
    'Northdale',
    89_500,
    {
      type: 'PRIVATE_ROOM',
      propertyKind: 'HOUSE',
      bedrooms: 5,
    },
  ),
  listing(
    '5f0c9a12-0002-4c1e-9a53-0d2e8f7b1c02',
    'Two bedrooms over a King Street shop',
    'Uptown Waterloo',
    184_000,
  ),
  listing(
    '5f0c9a12-0003-4c1e-9a53-0d2e8f7b1c03',
    'Quiet basement studio by Waterloo Park',
    'Mary–Allen',
    112_500,
    {
      propertyKind: 'BASEMENT',
      bedrooms: 0,
      availability: 'ON_HOLD',
    },
  ),
];

const SECOND_PAGE = [
  listing(
    '5f0c9a12-0004-4c1e-9a53-0d2e8f7b1c04',
    'Townhouse room near Laurier',
    'MacGregor–Albert',
    92_000,
    {
      type: 'PRIVATE_ROOM',
      propertyKind: 'TOWNHOUSE',
      bedrooms: 4,
    },
  ),
  listing(
    '5f0c9a12-0005-4c1e-9a53-0d2e8f7b1c05',
    'Lakeshore condo with parking',
    'Lakeshore',
    215_000,
    {
      propertyKind: 'CONDO',
      parking: true,
    },
  ),
];

function page(listings: ListingRowFragment[], hasNextPage = false): HomeListingsQuery {
  const edges = listings.map((node) => ({ cursor: `cursor:${node.id}`, node }));
  return {
    listings: { edges, pageInfo: { hasNextPage, endCursor: edges.at(-1)?.cursor ?? null } },
  };
}

const END_OF_FIRST_PAGE = `cursor:${FIRST_PAGE.at(-1)!.id}`;

function section() {
  return within(screen.getByRole('region', { name: 'Newest listings' }));
}

function titles(list: HTMLElement) {
  return within(list)
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent);
}

describe('home page newest listings', () => {
  it('shows a loading state, then the newest listings in order', async () => {
    const api = stubApi({
      HomeListings: reply.data(page(FIRST_PAGE)),
      HomeNeighbourhoods: NO_NEIGHBOURHOODS,
    });
    renderRoute('/');

    expect(section().getByRole('status')).toHaveTextContent('Loading listings…');

    const list = await section().findByRole('list', { name: 'Newest listings' });
    expect(titles(list)).toEqual(FIRST_PAGE.map((l) => l.title));
    expect(within(list).getByRole('link', { name: FIRST_PAGE[0]!.title })).toHaveAttribute(
      'href',
      `/listings/${FIRST_PAGE[0]!.id}`,
    );
    expect(within(list).getByRole('article', { name: FIRST_PAGE[2]!.title })).toHaveTextContent(
      'On hold',
    );
    expect(section().queryByRole('button', { name: 'Show more listings' })).not.toBeInTheDocument();
    expect(api.calls('HomeListings')[0]).toEqual({ first: 12, after: null });
  });

  it('loads the next page after the last cursor, then carries on from the first new row', async () => {
    const user = userEvent.setup();
    const api = stubApi({
      HomeListings: ({ after }) =>
        reply.data(after === END_OF_FIRST_PAGE ? page(SECOND_PAGE) : page(FIRST_PAGE, true)),
      HomeNeighbourhoods: NO_NEIGHBOURHOODS,
    });
    renderRoute('/');

    await user.click(await section().findByRole('button', { name: 'Show more listings' }));

    const firstNew = await section().findByRole('link', { name: SECOND_PAGE[0]!.title });
    await waitFor(() => expect(firstNew).toHaveFocus());
    expect(api.calls('HomeListings').at(-1)).toEqual({ first: 12, after: END_OF_FIRST_PAGE });
    const list = section().getByRole('list', { name: 'Newest listings' });
    expect(titles(list)).toEqual([...FIRST_PAGE, ...SECOND_PAGE].map((l) => l.title));
    expect(section().getByRole('status')).toHaveTextContent('Showing 5 listings.');
    // That was the last page.
    expect(section().queryByRole('button', { name: /Show more/ })).not.toBeInTheDocument();
  });

  it('says why the list is empty', async () => {
    stubApi({ HomeListings: reply.data(page([])), HomeNeighbourhoods: NO_NEIGHBOURHOODS });
    renderRoute('/');

    expect(await section().findByText('Nothing is listed right now.')).toBeInTheDocument();
    expect(
      section().getByText('Landlords’ listings appear here as soon as they publish them.'),
    ).toBeInTheDocument();
    expect(section().queryByRole('list')).not.toBeInTheDocument();
  });

  it('explains a failure and recovers on retry', async () => {
    const user = userEvent.setup();
    const api = stubApi({ HomeListings: reply.offline(), HomeNeighbourhoods: NO_NEIGHBOURHOODS });
    renderRoute('/');

    const alert = await section().findByRole('alert');
    expect(alert).toHaveTextContent('The newest listings didn’t load');
    expect(alert).toHaveTextContent(
      'Couldn’t reach the server. Check your connection and try again.',
    );

    api.set('HomeListings', reply.data(page(FIRST_PAGE)));
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));

    const list = await section().findByRole('list', { name: 'Newest listings' });
    expect(titles(list)).toEqual(FIRST_PAGE.map((l) => l.title));
    expect(section().queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps the rows when more fail to load, and tries again from the same button', async () => {
    const user = userEvent.setup();
    const api = stubApi({
      HomeListings: ({ after }) => (after ? reply.offline() : reply.data(page(FIRST_PAGE, true))),
      HomeNeighbourhoods: NO_NEIGHBOURHOODS,
    });
    renderRoute('/');

    await user.click(await section().findByRole('button', { name: 'Show more listings' }));

    const alert = await section().findByRole('alert');
    expect(alert).toHaveTextContent('More listings didn’t load');
    expect(alert).toHaveTextContent(
      'Couldn’t reach the server. Check your connection and try again.',
    );
    const list = section().getByRole('list', { name: 'Newest listings' });
    expect(titles(list)).toEqual(FIRST_PAGE.map((l) => l.title));
    const retry = section().getByRole('button', { name: 'Try again' });
    expect(retry).toHaveFocus();

    api.set('HomeListings', ({ after }) =>
      reply.data(after === END_OF_FIRST_PAGE ? page(SECOND_PAGE) : page(FIRST_PAGE, true)),
    );
    await user.click(retry);

    const firstNew = await section().findByRole('link', { name: SECOND_PAGE[0]!.title });
    await waitFor(() => expect(firstNew).toHaveFocus());
    expect(section().queryByRole('alert')).not.toBeInTheDocument();
    expect(titles(list)).toEqual([...FIRST_PAGE, ...SECOND_PAGE].map((l) => l.title));
  });
});
