import type { SearchFilters } from '@wr/shared';

import type { ListingParent } from '../listings/types.js';

export type SearchMode = 'AI' | 'KEYWORD';

export interface SearchHitParent {
  listing: ListingParent;
  similarity: number | null;
  distanceKm: number | null;
}

export interface SearchResultParent {
  mode: SearchMode;
  filters: SearchFilters;
  hits: SearchHitParent[];
  notice: string | null;
  cached: boolean;
  tookMs: number;
}
