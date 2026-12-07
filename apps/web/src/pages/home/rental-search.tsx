import { lazy, Suspense } from 'react';
import { Link, useSearchParams } from 'react-router';
import { LIMITS } from '@wr/shared';

import { Button } from '../../components/button/button';
import styles from './rental-search.module.css';

const SearchResults = lazy(() => import('./search-results'));
const examples = [
  '2-bed under $1000 near campus',
  'Furnished room near Laurier',
  'Pet-friendly apartment in Uptown',
];

export function RentalSearch() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const filters = params.get('filters');
  return (
    <div className={styles.search}>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get('q');
          const q = typeof value === 'string' ? value.trim() : '';
          setParams(q ? { q } : {});
        }}
      >
        <label htmlFor="rental-query">What kind of place are you looking for?</label>
        <div className={styles.line}>
          <input
            id="rental-query"
            key={query}
            name="q"
            type="search"
            defaultValue={query}
            maxLength={LIMITS.queryMaxLength}
            placeholder="Bedrooms, budget, neighbourhood…"
          />
          <Button type="submit">Find a place</Button>
        </div>
      </form>
      {!query && filters === null ? (
        <ul className={styles.examples} aria-label="Example searches">
          {examples.map((q) => (
            <li key={q}>
              <Link to={'/?' + new URLSearchParams({ q }).toString()}>{q}</Link>
            </li>
          ))}
        </ul>
      ) : (
        <Suspense fallback={<p role="status">Finding places…</p>}>
          <SearchResults
            query={query}
            encoded={filters}
            onEdit={(next) => setParams({ q: query, filters: next })}
          />
        </Suspense>
      )}
    </div>
  );
}
