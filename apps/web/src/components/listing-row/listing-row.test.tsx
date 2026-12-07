import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { type ListingRowFragment } from '../../gql/graphql';
import { ListingRow, ListingRowSkeleton } from './listing-row';

const ROOM: ListingRowFragment = {
  id: '2b7e9c41-6d3a-4f58-9e12-7c4a1b8d3f60',
  title: 'Furnished room in a quiet house on Hazel Street',
  type: 'PRIVATE_ROOM',
  propertyKind: 'HOUSE',
  bedrooms: 5,
  bathrooms: 2,
  rentCents: 98_000,
  availableFrom: '2027-09-01',
  leaseMonths: 12,
  furnished: true,
  utilitiesIncluded: true,
  laundry: 'IN_UNIT',
  parking: true,
  petsAllowed: false,
  availability: 'AVAILABLE',
  neighbourhood: { id: 'northdale', name: 'Northdale', city: 'Waterloo' },
  distances: [
    { km: 0.94, walkMinutes: 12, landmark: { id: 'UWATERLOO', shortName: 'UW' } },
    { km: 1.38, walkMinutes: 17, landmark: { id: 'LAURIER', shortName: 'Laurier' } },
    { km: 2.1, walkMinutes: 26, landmark: { id: 'UPTOWN_WATERLOO', shortName: 'Uptown' } },
  ],
};

function renderRow(props: Partial<Parameters<typeof ListingRow>[0]> = {}) {
  return render(
    <MemoryRouter>
      <ul>
        <li>
          <ListingRow listing={ROOM} {...props} />
        </li>
      </ul>
    </MemoryRouter>,
  );
}

describe('ListingRow', () => {
  it('says where, what, when and how much', () => {
    renderRow();

    const row = screen.getByRole('article', { name: ROOM.title });
    expect(within(row).getByRole('heading', { level: 3 })).toHaveTextContent(ROOM.title);
    expect(row).toHaveTextContent('Northdale · 0.9 km to UW');
    // Two features at most: parking and in-suite laundry wait for the listing page.
    expect(row).toHaveTextContent(
      'Private room in a 5-bedroom house · 2 baths · Furnished · Utilities included',
    );
    expect(row).not.toHaveTextContent('Parking');
    expect(row).toHaveTextContent('Sep 1, 2027 – Aug 31, 2028 · 12-month lease');
    expect(row).toHaveTextContent('$980 a month');
  });

  it('is one link to the listing, named by its title', () => {
    renderRow();

    const row = screen.getByRole('article', { name: ROOM.title });
    const [link, ...others] = within(row).getAllByRole('link');
    expect(others).toHaveLength(0);
    expect(link).toHaveAccessibleName(ROOM.title);
    expect(link).toHaveAttribute('href', `/listings/${ROOM.id}`);
  });

  it('marks nothing on an available row', () => {
    renderRow();

    const row = screen.getByRole('article');
    expect(row).not.toHaveTextContent('Available');
    expect(row).not.toHaveTextContent('On hold');
    expect(row).not.toHaveTextContent('Reserved');
  });

  it.each([
    ['ON_HOLD', 'On hold'],
    ['RESERVED', 'Reserved'],
  ] as const)('marks a %s term in words', (availability, label) => {
    renderRow({ listing: { ...ROOM, availability } });

    expect(within(screen.getByRole('article')).getByText(label)).toBeInTheDocument();
  });

  it('takes the heading level of the list it sits in', () => {
    renderRow({ headingLevel: 2 });

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(ROOM.title);
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
  });

  it('can say how far it is from somewhere else', () => {
    renderRow({ distanceNote: '1.4 km from Laurier' });

    const row = screen.getByRole('article');
    expect(row).toHaveTextContent('Northdale · 1.4 km from Laurier');
    expect(row).not.toHaveTextContent('to UW');
  });

  it('names just the neighbourhood when there are no distances', () => {
    renderRow({ listing: { ...ROOM, distances: [] } });

    const row = screen.getByRole('article');
    expect(row).toHaveTextContent(`${ROOM.title}Northdale`);
    expect(row).not.toHaveTextContent('km');
  });
});

describe('ListingRowSkeleton', () => {
  it('is hidden from assistive technology', () => {
    const { container } = render(<ListingRowSkeleton />);

    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(container).toHaveTextContent('');
  });
});
