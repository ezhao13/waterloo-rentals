import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { Button } from '../../components/button/button';
import { ErrorState } from '../../components/error-state/error-state';
import { ListingRow, ListingRowSkeleton } from '../../components/listing-row/listing-row';
import { Notice } from '../../components/notice/notice';
import { graphql } from '../../gql';
import { describeError } from '../../lib/errors';
import { execute } from '../../lib/graphql';
import styles from './newest-listings.module.css';

const HomeListings = graphql(`
  query HomeListings($first: Int!, $after: String) {
    listings(first: $first, after: $after, filters: { sort: NEWEST }) {
      edges {
        cursor
        node {
          ...ListingRow
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

const PAGE_SIZE = 12;
const SKELETON_ROWS = 4;

export function NewestListings() {
  const query = useInfiniteQuery({
    queryKey: ['listings', 'newest'],
    queryFn: ({ pageParam, signal }) =>
      execute(HomeListings, { first: PAGE_SIZE, after: pageParam }, { signal }),
    initialPageParam: null as string | null,
    getNextPageParam: ({ listings: { pageInfo } }) =>
      pageInfo.hasNextPage ? pageInfo.endCursor : null,
  });

  const listRef = useRef<HTMLOListElement>(null);
  // The index of the first row a "Show more" asked for, until its link has taken focus.
  const focusFrom = useRef<number | null>(null);
  const [askedForMore, setAskedForMore] = useState(false);

  const listings = query.data?.pages.flatMap((page) => page.listings.edges) ?? [];
  const count = listings.length;
  const loadingMore = query.isFetchingNextPage;
  const loadMoreFailed = query.isFetchNextPageError;

  // Once more rows are on screen, carry on from the first of them: keyboard users don't have to
  // tab back through the rows they've already seen. If the load failed, focus stays on the button.
  useEffect(() => {
    const index = focusFrom.current;
    if (index === null || loadingMore) return;
    focusFrom.current = null;
    listRef.current?.children[index]?.querySelector('a')?.focus();
  }, [count, loadingMore]);

  const showMore = () => {
    focusFrom.current = count;
    setAskedForMore(true);
    void query.fetchNextPage();
  };

  let announcement = '';
  if (askedForMore && loadingMore) announcement = 'Loading more listings…';
  else if (askedForMore && !loadMoreFailed) {
    announcement = `Showing ${count} listing${count === 1 ? '' : 's'}.`;
  }

  return (
    <section className={styles.section} aria-labelledby="newest-heading">
      <div className={styles.intro}>
        <h2 id="newest-heading" className={styles.heading}>
          Newest listings
        </h2>
        <p className={styles.note}>Every place on the board, the most recently published first.</p>
      </div>

      <div className={styles.results}>
        {query.isPending ? (
          <div role="status" className={styles.ruled}>
            <span className="visually-hidden">Loading listings…</span>
            {Array.from({ length: SKELETON_ROWS }, (_, i) => (
              <ListingRowSkeleton key={i} />
            ))}
          </div>
        ) : query.data === undefined ? (
          <ErrorState
            title="The newest listings didn’t load"
            error={query.error}
            onRetry={() => void query.refetch()}
            retrying={query.isRefetching}
          />
        ) : count === 0 ? (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>Nothing is listed right now.</p>
            <p className={styles.emptyNote}>
              Landlords’ listings appear here as soon as they publish them.
            </p>
          </div>
        ) : (
          <>
            <ol ref={listRef} className={styles.ruled} aria-labelledby="newest-heading">
              {listings.map(({ node }) => (
                <li key={node.id}>
                  <ListingRow listing={node} headingLevel={3} />
                </li>
              ))}
            </ol>

            {query.hasNextPage ? (
              <div className={styles.more}>
                {loadMoreFailed ? (
                  <Notice tone="error" role="alert" title="More listings didn’t load">
                    <p>{describeError(query.error)}</p>
                  </Notice>
                ) : null}
                {/* One button throughout, so focus stays on it while it loads and if it fails. */}
                <Button variant="secondary" pending={loadingMore} onClick={showMore}>
                  {loadingMore ? 'Loading…' : loadMoreFailed ? 'Try again' : 'Show more listings'}
                </Button>
              </div>
            ) : null}

            <p role="status" className="visually-hidden">
              {announcement}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
