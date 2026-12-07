import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { reply, stubApi } from '../../test/api';
import { renderRoute } from '../../test/render';
import { type ListingDetail } from './listing-query';

// The map's chunk fails to download (a deploy replaced it, or the network dropped).
vi.mock('./listing-map', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

const LISTING: ListingDetail = {
  id: '9d1f3a57-2c8e-4b64-a0f7-5e3b9c2d1a48',
  title: 'One-bedroom apartment in Uptown',
  description: 'Bright one-bedroom above a bakery.',
  type: 'ENTIRE_PLACE',
  propertyKind: 'APARTMENT',
  bedrooms: 1,
  bathrooms: 1,
  rentCents: 145_000,
  depositCents: 145_000,
  availableFrom: '2027-05-01',
  leaseMonths: 12,
  furnished: false,
  petsAllowed: true,
  utilitiesIncluded: false,
  parking: false,
  laundry: 'IN_BUILDING',
  neighbourhood: { id: 'uptown', name: 'Uptown', city: 'Waterloo' },
  street: 'King St S near Erb St',
  location: { lat: 43.4651, lng: -80.5225 },
  distances: [
    { km: 0.2, walkMinutes: 3, landmark: { id: 'UPTOWN_WATERLOO', name: 'Uptown Waterloo' } },
  ],
  status: 'PUBLISHED',
  availability: 'AVAILABLE',
  landlord: { id: '0b8e5d34-91a2-4f6c-8d17-5e3c9a2b7f22', name: 'Mei-Lin Chen', avatarUrl: null },
  isMine: false,
  publishedAt: '2026-10-02T14:00:00.000Z',
};

describe('listing page map', () => {
  it('says the map couldn’t load and keeps the rest of the page', async () => {
    // React reports the error it caught; that's expected here.
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    stubApi({ ListingPage: reply.data({ listing: LISTING }) });
    renderRoute(`/listings/${LISTING.id}`);

    const main = within(screen.getByRole('main'));
    const location = within(await main.findByRole('region', { name: 'Location' }));
    expect(await location.findByText('The map couldn’t load.')).toBeVisible();
    expect(location.getByRole('figure')).toHaveTextContent(
      'The shaded circle is the approximate area, not the exact address.',
    );
    expect(location.getByText('King St S near Erb St')).toBeVisible();
    expect(location.getByRole('list', { name: 'Distances' })).toHaveTextContent('Uptown Waterloo');
    expect(
      main.getByRole('heading', { level: 1, name: 'One-bedroom apartment in Uptown' }),
    ).toBeVisible();
    expect(main.queryByRole('alert')).not.toBeInTheDocument();

    consoleError.mockRestore();
  });
});
