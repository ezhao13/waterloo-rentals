import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { type HomeNeighbourhoodsQuery } from '../../gql/graphql';
import { reply, stubApi } from '../../test/api';
import { renderRoute } from '../../test/render';

function neighbourhood(id: string, name: string, uwKm: number, uwMinutes: number) {
  return {
    id,
    name,
    city: 'Waterloo',
    distances: [
      { km: uwKm, walkMinutes: uwMinutes, landmark: { id: 'UWATERLOO' as const } },
      { km: 1.25, walkMinutes: 16, landmark: { id: 'LAURIER' as const } },
      { km: 2, walkMinutes: 25, landmark: { id: 'UPTOWN_WATERLOO' as const } },
    ],
  };
}

/** The newest-listings section shares the page; it has nothing to show here. */
const NO_LISTINGS = reply.data({
  listings: { edges: [], pageInfo: { hasNextPage: false, endCursor: null } },
});

const DATA: HomeNeighbourhoodsQuery = {
  neighbourhoods: [
    neighbourhood('doon', 'Doon', 14.94, 187),
    neighbourhood('northdale', 'Northdale', 0.95, 12),
    neighbourhood('beechwood', 'Beechwood', 1.6, 20),
  ],
};

describe('home page neighbourhood distances', () => {
  it('shows a loading state, then rows ordered by distance to UW', async () => {
    stubApi({ HomeNeighbourhoods: reply.data(DATA), HomeListings: NO_LISTINGS });
    renderRoute('/');

    const section = screen.getByRole('region', {
      name: 'How far each neighbourhood is from campus',
    });
    expect(within(section).getByRole('status')).toHaveTextContent('Loading neighbourhoods');

    const table = await screen.findByRole('table', {
      name: 'How far each neighbourhood is from campus',
    });
    const rowHeaders = within(table)
      .getAllByRole('rowheader')
      .map((cell) => cell.textContent);
    expect(rowHeaders).toEqual(['NorthdaleWaterloo', 'BeechwoodWaterloo', 'DoonWaterloo']);

    const northdale = within(table).getByRole('row', { name: /Northdale/ });
    expect(northdale).toHaveTextContent('1.0 km');
    expect(northdale).toHaveTextContent('12 min walk');
    expect(within(table).getByRole('row', { name: /Doon/ })).toHaveTextContent('60+ min walk');
  });

  it('explains a failure and recovers on retry', async () => {
    // Every request fails until the "server" recovers (StrictMode may send the first twice).
    const api = stubApi({
      HomeNeighbourhoods: reply.error(
        'RATE_LIMITED',
        'Too many requests.',
        { retryAfterSeconds: 30 },
        429,
      ),
      HomeListings: NO_LISTINGS,
    });
    renderRoute('/');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The neighbourhood list didn’t load');
    expect(alert).toHaveTextContent('Try again in 30 seconds.');

    const failedAttempts = api.calls('HomeNeighbourhoods').length;
    api.set('HomeNeighbourhoods', reply.data(DATA));
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    await screen.findByRole('table');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(api.calls('HomeNeighbourhoods')).toHaveLength(failedAttempts + 1);
  });
});
