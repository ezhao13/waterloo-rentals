import type { ListingRow, UserRow } from '../../db/types.js';

/** Derived from bookings on every read; never stored (SPEC §5). */
export type Availability = 'AVAILABLE' | 'ON_HOLD' | 'RESERVED';

/** The public face of a listing's owner: no email, no role. */
export type LandlordParent = Pick<UserRow, 'id' | 'name' | 'avatar_url'>;

/** Listing columns the API reads. The embedding is search's business, and large. */
export type ListingFields = Omit<
  ListingRow,
  'embedding' | 'embedding_model' | 'embedding_hash' | 'search_tsv'
>;

/** What the GraphQL `Listing` type resolves from. */
export interface ListingParent extends ListingFields {
  availability: Availability;
  landlord: LandlordParent;
}
