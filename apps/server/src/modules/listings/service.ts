import { randomUUID } from 'node:crypto';

import {
  LIMITS,
  ListingInputSchema,
  normalizeFilters,
  SearchFiltersSchema,
  type ListingInput,
  type ListingStatus,
} from '@wr/shared';
import { z } from 'zod';

import type { UserRow } from '../../db/types.js';
import type { AppDeps } from '../../deps.js';
import { forbidden, invalidField, notFound, parseInput } from '../../graphql/errors.js';
import { cursorAt, decodeCursor, encodeCursor, listingOrder, UUID, type Cursor } from './cursor.js';
import { approximateLocation } from './location.js';
import {
  findListing,
  insertListing,
  listListingsByLandlord,
  listPublishedListings,
  setOwnedListingStatus,
  updateOwnedListing,
} from './repository.js';
import type { ListingParent } from './types.js';

/** Cache version bumped on every listing change; search results are cached under it. */
export const LISTINGS_VERSION = 'listings';

type Deps = Pick<AppDeps, 'db' | 'cache' | 'now'>;
type Viewer = Pick<UserRow, 'id'> | null;

/** Published listings are public; drafts and archived listings only to their owner. */
const canSee = (listing: ListingParent, viewer: Viewer) =>
  listing.status === 'PUBLISHED' || listing.landlord_id === viewer?.id;

/** The listing if the viewer may see it, else null. An id that isn't a uuid finds nothing. */
export async function getListing(
  deps: Deps,
  viewer: Viewer,
  id: string,
): Promise<ListingParent | null> {
  if (!UUID.test(id)) return null;
  const listing = await findListing(deps.db, id, deps.now());
  return listing && canSee(listing, viewer) ? listing : null;
}

const PageArgsSchema = z.object({
  filters: SearchFiltersSchema.nullish(),
  first: z.int().min(1).max(LIMITS.pageSizeMax).nullish(),
  after: z.string().nullish(),
});

export interface ListingPage {
  edges: { cursor: string; node: ListingParent }[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
}

/** One page of published listings. No total count: it would cost a second scan. */
export async function listListings(
  deps: Deps,
  args: { filters?: unknown; first?: number | null; after?: string | null },
): Promise<ListingPage> {
  const parsed = parseInput(PageArgsSchema, args);
  const filters = normalizeFilters(parsed.filters ?? {});
  const first = parsed.first ?? LIMITS.pageSizeDefault;
  const order = listingOrder(filters);

  let cursor: Cursor | null = null;
  if (parsed.after != null) {
    cursor = decodeCursor(parsed.after, filters);
    if (!cursor) {
      throw invalidField('after', 'This page link has expired. Start again from the first page.');
    }
  }

  const rows = await listPublishedListings(deps.db, {
    filters,
    order,
    cursor,
    limit: first + 1,
    now: deps.now(),
  });
  const edges = rows.slice(0, first).map(({ listing, key }) => ({
    cursor: encodeCursor(cursorAt(order, filters, key, listing.id)),
    node: listing,
  }));
  return {
    edges,
    pageInfo: { hasNextPage: rows.length > first, endCursor: edges.at(-1)?.cursor ?? null },
  };
}

export function listMyListings(deps: Deps, viewer: Pick<UserRow, 'id'>): Promise<ListingParent[]> {
  return listListingsByLandlord(deps.db, viewer.id, deps.now());
}

function toColumns(input: ListingInput) {
  return {
    title: input.title,
    description: input.description,
    listing_type: input.type,
    property_kind: input.propertyKind,
    bedrooms: input.bedrooms,
    bathrooms: input.bathrooms,
    rent_cents: input.rentCents,
    deposit_cents: input.depositCents,
    available_from: input.availableFrom,
    lease_months: input.leaseMonths,
    furnished: input.furnished,
    pets_allowed: input.petsAllowed,
    utilities_included: input.utilitiesIncluded,
    parking: input.parking,
    laundry: input.laundry,
    neighbourhood: input.neighbourhood,
    street: input.street,
  };
}

async function reload(deps: Deps, id: string): Promise<ListingParent> {
  const listing = await findListing(deps.db, id, deps.now());
  if (!listing) throw new Error(`listing ${id} vanished after a write`);
  return listing;
}

/**
 * Why a write to someone else's listing failed: a listing the caller can't see
 * doesn't exist as far as they know; a published one they can see isn't theirs.
 */
async function writeRefusal(deps: Deps, viewer: Viewer, id: string) {
  const listing = await getListing(deps, viewer, id);
  return listing ? forbidden('Only the listing’s landlord can change it.') : notFound('Listing');
}

/** New listings start as drafts; the pin is placed from the neighbourhood, never typed in. */
export async function createListing(
  deps: Deps,
  viewer: Pick<UserRow, 'id'>,
  input: unknown,
): Promise<ListingParent> {
  const parsed = parseInput(ListingInputSchema, input);
  const id = randomUUID();
  await insertListing(deps.db, {
    id,
    landlord_id: viewer.id,
    ...toColumns(parsed),
    ...approximateLocation(parsed.neighbourhood, id),
    status: 'DRAFT',
  });
  await deps.cache.bumpVersion(LISTINGS_VERSION);
  return reload(deps, id);
}

/**
 * Replaces every editable field. Moving `availableFrom` is how a landlord
 * relists for a new term; bookings keep their own dates, and the exclusion
 * constraint keeps terms from colliding.
 */
export async function updateListing(
  deps: Deps,
  viewer: Pick<UserRow, 'id'>,
  id: string,
  input: unknown,
): Promise<ListingParent> {
  const parsed = parseInput(ListingInputSchema, input);
  if (!UUID.test(id)) throw notFound('Listing');
  const updated = await updateOwnedListing(deps.db, id, viewer.id, {
    ...toColumns(parsed),
    ...approximateLocation(parsed.neighbourhood, id),
  });
  if (!updated) throw await writeRefusal(deps, viewer, id);
  await deps.cache.bumpVersion(LISTINGS_VERSION);
  return reload(deps, id);
}

export async function setListingStatus(
  deps: Deps,
  viewer: Pick<UserRow, 'id'>,
  id: string,
  status: ListingStatus,
): Promise<ListingParent> {
  if (!UUID.test(id)) throw notFound('Listing');
  const updated = await setOwnedListingStatus(deps.db, id, viewer.id, status, deps.now());
  if (!updated) throw await writeRefusal(deps, viewer, id);
  await deps.cache.bumpVersion(LISTINGS_VERSION);
  return reload(deps, id);
}
