import { useQuery } from '@tanstack/react-query';
import {
  canonicalFilters,
  formatCad,
  LANDMARKS,
  normalizeFilters,
  SearchFiltersSchema,
  type SearchFilters,
  type SearchFilterKey,
  type SearchSort,
} from '@wr/shared';
import { Link } from 'react-router';
import { ErrorState } from '../../components/error-state/error-state';
import { ListingRow } from '../../components/listing-row/listing-row';
import { graphql } from '../../gql';
import { execute } from '../../lib/graphql';
import styles from './rental-search.module.css';

const SearchDocument = graphql(`
  query SearchRentals($query: String, $filters: SearchFiltersInput) {
    search(query: $query, filters: $filters) {
      notice
      filters {
        minBedrooms
        maxBedrooms
        minBathrooms
        minRentCents
        maxRentCents
        type
        near
        maxDistanceKm
        furnished
        petsAllowed
        utilitiesIncluded
        parking
        inUnitLaundry
        leaseMonths
        moveInFrom
        moveInTo
        semanticQuery
        sort
      }
      hits {
        listing {
          ...ListingRow
        }
      }
    }
  }
`);

type Token = { text: string; keys: SearchFilterKey[] };
function filterTokens(f: SearchFilters): Token[] {
  const tokens: Token[] = [];
  const add = (text: string, ...keys: SearchFilterKey[]) => {
    tokens.push({ text, keys });
  };
  if (f.minBedrooms !== null && f.minBedrooms === f.maxBedrooms)
    add(f.minBedrooms === 0 ? 'Studio' : f.minBedrooms + ' bedrooms', 'minBedrooms', 'maxBedrooms');
  else {
    if (f.minBedrooms !== null) add('At least ' + f.minBedrooms + ' bedrooms', 'minBedrooms');
    if (f.maxBedrooms !== null) add('Up to ' + f.maxBedrooms + ' bedrooms', 'maxBedrooms');
  }
  if (f.minBathrooms !== null) add(f.minBathrooms + '+ baths', 'minBathrooms');
  if (f.minRentCents !== null) add('From ' + formatCad(f.minRentCents), 'minRentCents');
  if (f.maxRentCents !== null) add('Up to ' + formatCad(f.maxRentCents), 'maxRentCents');
  if (f.type) add(f.type === 'PRIVATE_ROOM' ? 'Private room' : 'Entire place', 'type');
  if (f.near)
    add(f.maxDistanceKm + ' km from ' + LANDMARKS[f.near].shortName, 'near', 'maxDistanceKm');
  for (const [key, yes, no] of [
    ['furnished', 'Furnished', 'Unfurnished'],
    ['parking', 'Parking', 'No parking'],
    ['petsAllowed', 'Pets allowed', 'No pets'],
    ['utilitiesIncluded', 'Utilities included', 'Utilities extra'],
    ['inUnitLaundry', 'In-suite laundry', 'No in-suite laundry'],
  ] as const)
    if (f[key] !== null) add(f[key] ? yes : no, key);
  if (f.leaseMonths) add(f.leaseMonths + '-month lease', 'leaseMonths');
  if (f.moveInFrom) add('Starts on or after ' + f.moveInFrom, 'moveInFrom');
  if (f.moveInTo) add('Starts by ' + f.moveInTo, 'moveInTo');
  if (f.semanticQuery) add(f.semanticQuery, 'semanticQuery');
  return tokens;
}

function readFilters(encoded: string | null) {
  if (encoded === null) return undefined;
  try {
    return SearchFiltersSchema.parse(JSON.parse(encoded));
  } catch {
    return null;
  }
}

export default function SearchResults({
  query,
  encoded,
  onEdit,
}: {
  query: string;
  encoded: string | null;
  onEdit: (next: string) => void;
}) {
  const explicit = readFilters(encoded);
  const result = useQuery({
    queryKey: ['search', query, encoded],
    enabled: explicit !== null,
    queryFn: ({ signal }) =>
      execute(SearchDocument, explicit === undefined ? { query } : { filters: explicit }, {
        signal,
      }),
  });
  if (explicit === null)
    return (
      <p>
        This search link has invalid filters. <Link to="/">Start a new search</Link>
      </p>
    );
  if (!result.data)
    return result.isError ? (
      <ErrorState
        title="Search couldn’t load"
        error={result.error}
        onRetry={() => void result.refetch()}
        retrying={result.isFetching}
      />
    ) : (
      <p role="status">Finding places…</p>
    );
  const { hits, filters, notice } = result.data.search;
  const active = normalizeFilters(SearchFiltersSchema.parse(filters));
  const tokens = filterTokens(active);
  const edit = (changed: Partial<SearchFilters>) =>
    onEdit(canonicalFilters(normalizeFilters({ ...active, ...changed })));
  return (
    <section className={styles.results} aria-labelledby="search-heading">
      <h2 id="search-heading">Search results</h2>
      {notice && <p>{notice}</p>}
      {tokens.length > 0 && (
        <ul className={styles.tokens} aria-label="Applied filters">
          {tokens.map(({ text, keys }) => (
            <li key={keys[0]}>
              <button
                type="button"
                aria-label={'Remove ' + text}
                onClick={() => edit(Object.fromEntries(keys.map((k) => [k, null])))}
              >
                {text} <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.controls}>
        <label htmlFor="search-sort">Sort by</label>
        <select
          id="search-sort"
          value={active.sort ?? 'RELEVANCE'}
          onChange={(e) => edit({ sort: e.target.value as SearchSort })}
        >
          <option value="RELEVANCE">Best match</option>
          <option value="PRICE_ASC">Lowest rent</option>
          <option value="PRICE_DESC">Highest rent</option>
          <option value="NEWEST">Newest</option>
          {active.near && <option value="DISTANCE">Closest first</option>}
        </select>
        <Link to="/">Clear search</Link>
      </div>
      <p role="status">
        {hits.length
          ? 'Showing ' + hits.length + (hits.length === 1 ? ' place.' : ' places.')
          : 'No places match. Try removing a filter or searching a wider area.'}
      </p>
      {hits.length > 0 && (
        <ol className={styles.matches}>
          {hits.map((hit) => (
            <li key={hit.listing.id}>
              <ListingRow listing={hit.listing} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
