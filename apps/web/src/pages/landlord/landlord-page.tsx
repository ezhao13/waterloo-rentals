import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import { type Availability, formatTerm, type ListingStatus } from '@wr/shared';

import { Button, ButtonLink } from '../../components/button/button';
import { ErrorState } from '../../components/error-state/error-state';
import { FloorPlanThumbnail } from '../../components/floor-plan/floor-plan';
import { Notice } from '../../components/notice/notice';
import { Skeleton } from '../../components/skeleton/skeleton';
import { cx } from '../../lib/cx';
import { pageTitle } from '../../lib/errors';
import {
  AVAILABILITY_TEXT,
  describeListingType,
  formatLeaseLength,
  formatRent,
} from '../../lib/listing-format';
import styles from './landlord-page.module.css';
import { readLandlordNotice } from './landlord-notice';
import { type LandlordListing, useMyListings, useSetListingStatus } from './landlord-queries';
import { describeWriteError } from './listing-form-model';

const NEW_LISTING = '/landlord/listings/new';

interface StatusAction {
  to: ListingStatus;
  label: string;
  pendingLabel: string;
  /** "Couldn’t {verb} “…”." */
  verb: string;
  /** Said to screen readers once it's done. */
  done: (title: string) => string;
}

const PUBLISH: StatusAction = {
  to: 'PUBLISHED',
  label: 'Publish',
  pendingLabel: 'Publishing…',
  verb: 'publish',
  done: (title) => `Published “${title}”. Anyone can see it now.`,
};
const UNPUBLISH: StatusAction = {
  to: 'DRAFT',
  label: 'Unpublish',
  pendingLabel: 'Unpublishing…',
  verb: 'unpublish',
  done: (title) => `Unpublished “${title}”. It’s a draft again, so only you can see it.`,
};
const ARCHIVE: StatusAction = {
  to: 'ARCHIVED',
  label: 'Archive',
  pendingLabel: 'Archiving…',
  verb: 'archive',
  done: (title) => `Archived “${title}”. Only you can see it now.`,
};
const RESTORE: StatusAction = {
  to: 'DRAFT',
  label: 'Restore',
  pendingLabel: 'Restoring…',
  verb: 'restore',
  done: (title) => `Restored “${title}” to your drafts.`,
};

/**
 * The status changes offered from each status. The server lets an owner set any status; these
 * are the ones that make sense as next steps. Restoring goes to draft, so an archived listing
 * is looked over before it is public again. The first action keeps its place across changes,
 * so focus stays on it (Publish becomes Unpublish and back).
 */
const STATUS_ACTIONS: Record<ListingStatus, readonly StatusAction[]> = {
  DRAFT: [PUBLISH, ARCHIVE],
  PUBLISHED: [UNPUBLISH, ARCHIVE],
  ARCHIVED: [RESTORE],
};

const STATUS_LABELS: Record<ListingStatus, string> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  ARCHIVED: 'Archived',
};

const STATUS_CLASS: Record<ListingStatus, string | undefined> = {
  DRAFT: styles.draft,
  PUBLISHED: styles.published,
  ARCHIVED: styles.archived,
};

const AVAILABILITY_CLASS: Record<Availability, string | undefined> = {
  AVAILABLE: styles.available,
  ON_HOLD: styles.onHold,
  RESERVED: styles.reserved,
};

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "4 listings: 2 published, 1 draft, 1 archived". */
function countsText(listings: readonly LandlordListing[]): string {
  const count = (status: ListingStatus) => listings.filter((l) => l.status === status).length;
  const parts = [
    count('PUBLISHED') ? `${count('PUBLISHED')} published` : null,
    count('DRAFT') ? plural(count('DRAFT'), 'draft', 'drafts') : null,
    count('ARCHIVED') ? `${count('ARCHIVED')} archived` : null,
  ].filter(Boolean);
  return `${plural(listings.length, 'listing', 'listings')}: ${parts.join(', ')}`;
}

/** The landlord's own listings as a ledger, with their status and what can be done to each. */
export function LandlordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const query = useMyListings();
  // Read once: the message is for this arrival only.
  const [saved] = useState(() => readLandlordNotice(location.state));
  const [announcement, setAnnouncement] = useState('');

  // Drop the message from history, so going Back to this page or reloading it doesn't repeat it.
  useEffect(() => {
    if (readLandlordNotice(location.state) === null) return;
    void navigate(
      { pathname: location.pathname, search: location.search, hash: location.hash },
      { replace: true, state: null },
    );
  }, [location, navigate]);

  const listings = query.data;
  const empty = listings?.length === 0;

  return (
    <div className={styles.page}>
      <title>{pageTitle('Your listings')}</title>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h1 className={styles.title}>Your listings</h1>
          {listings && !empty ? <p className={styles.counts}>{countsText(listings)}</p> : null}
        </div>
        {empty ? null : <ButtonLink to={NEW_LISTING}>New listing</ButtonLink>}
      </div>

      <div role="status" className={styles.saved}>
        {saved ? (
          <Notice tone="success">
            <p>{saved}</p>
          </Notice>
        ) : null}
      </div>

      {listings ? (
        empty ? (
          <EmptyState />
        ) : (
          <Ledger listings={listings} onChanged={setAnnouncement} />
        )
      ) : query.isError ? (
        <ErrorState
          title="Your listings didn’t load"
          error={query.error}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      ) : (
        <LedgerSkeleton />
      )}

      <p role="status" className="visually-hidden">
        {announcement}
      </p>
    </div>
  );
}

function EmptyState() {
  return (
    <section className={styles.empty} aria-labelledby="landlord-empty-heading">
      <h2 id="landlord-empty-heading" className={styles.emptyHeading}>
        You haven&rsquo;t listed anything yet
      </h2>
      <p>
        Start with a draft. Only you can see it until you publish it, and you can change it at any
        time.
      </p>
      <div>
        <ButtonLink to={NEW_LISTING}>New listing</ButtonLink>
      </div>
    </section>
  );
}

function Ledger({
  listings,
  onChanged,
}: {
  listings: readonly LandlordListing[];
  onChanged: (message: string) => void;
}) {
  return (
    <div className={styles.ledger}>
      {/* Column heads for wide screens; each row also labels its own figures for screen readers. */}
      <div className={styles.heads} aria-hidden="true">
        <span className={styles.headListing}>Listing</span>
        <span>Rent</span>
        <span>Term</span>
        <span>Status</span>
      </div>
      <ul className={styles.list}>
        {listings.map((listing) => (
          <LedgerRow key={listing.id} listing={listing} onChanged={onChanged} />
        ))}
      </ul>
    </div>
  );
}

function LedgerRow({
  listing,
  onChanged,
}: {
  listing: LandlordListing;
  onChanged: (message: string) => void;
}) {
  const setStatus = useSetListingStatus();
  const rowRef = useRef<HTMLLIElement>(null);
  const refocus = useRef(false);
  const actions = STATUS_ACTIONS[listing.status];
  const attempted = setStatus.variables?.status;
  const failed = setStatus.isError
    ? (actions.find((action) => action.to === attempted)?.verb ?? 'change')
    : null;

  // When the action that had focus is gone (Archive → only Restore is left), focus moves to the
  // row's first action instead of falling back to the top of the page.
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    if (document.activeElement && document.activeElement !== document.body) return;
    rowRef.current?.querySelector<HTMLElement>('[data-status-action]')?.focus();
  }, [listing.status]);

  const change = (action: StatusAction) => {
    refocus.current = true;
    setStatus.mutate(
      { id: listing.id, status: action.to },
      {
        onSuccess: (updated) => onChanged(action.done(updated.title)),
        onError: () => {
          refocus.current = false;
        },
      },
    );
  };

  const [termStart, termEnd] = formatTerm(listing.availableFrom, listing.leaseMonths).split(' – ');
  // Names each action after its listing ("Publish “…”"), since every row has the same buttons.
  const which = <span className="visually-hidden">&ldquo;{listing.title}&rdquo;</span>;

  return (
    <li ref={rowRef} className={styles.row}>
      <div className={styles.plan}>
        <FloorPlanThumbnail facts={listing} />
      </div>

      <div className={styles.main}>
        <h2 className={styles.rowTitle}>
          <Link to={`/listings/${listing.id}`}>{listing.title}</Link>
        </h2>
        <p className={styles.meta}>
          {listing.neighbourhood.name} · {describeListingType(listing)}
        </p>
      </div>

      <dl className={styles.facts}>
        <div className={styles.fact}>
          <dt className={styles.factLabel}>Rent</dt>
          <dd>
            <span className="num">{formatRent(listing.rentCents)}</span>
            <span className={styles.unit}> a month</span>
          </dd>
        </div>
        <div className={styles.fact}>
          <dt className={styles.factLabel}>Term</dt>
          <dd>
            <span className="num">
              <span className={styles.nowrap}>{termStart} –</span>{' '}
              <span className={styles.nowrap}>{termEnd}</span>
            </span>
            <span className={styles.sub}>{formatLeaseLength(listing.leaseMonths)}</span>
          </dd>
        </div>
        <div className={styles.fact}>
          <dt className={styles.factLabel}>Status</dt>
          <dd>
            <span className={cx(styles.status, STATUS_CLASS[listing.status])}>
              {STATUS_LABELS[listing.status]}
            </span>
            {listing.status === 'PUBLISHED' ? (
              <span className={cx(styles.sub, AVAILABILITY_CLASS[listing.availability])}>
                {AVAILABILITY_TEXT[listing.availability].label}
              </span>
            ) : (
              <span className={styles.sub}>Only you can see it</span>
            )}
          </dd>
        </div>
      </dl>

      <div className={styles.actions}>
        <ButtonLink to={`/landlord/listings/${listing.id}/edit`} variant="secondary">
          Edit {which}
        </ButtonLink>
        {actions.map((action, slot) => (
          <Button
            // Keyed by position, so the focused button survives its own status change.
            key={slot}
            variant="secondary"
            pending={setStatus.isPending}
            data-status-action=""
            onClick={() => change(action)}
          >
            {setStatus.isPending && attempted === action.to ? action.pendingLabel : action.label}{' '}
            {which}
          </Button>
        ))}
      </div>

      {failed ? (
        <p role="alert" className={styles.rowError}>
          Couldn&rsquo;t {failed} &ldquo;{listing.title}&rdquo;.{' '}
          {describeWriteError(setStatus.error)}
        </p>
      ) : null}
    </li>
  );
}

function LedgerSkeleton() {
  return (
    <div role="status" className={styles.ledger}>
      <span className="visually-hidden">Loading your listings…</span>
      <div className={styles.heads} aria-hidden="true">
        <span className={styles.headListing}>Listing</span>
        <span>Rent</span>
        <span>Term</span>
        <span>Status</span>
      </div>
      <div className={styles.list}>
        {[18, 13, 15].map((width, i) => (
          <div key={i} className={styles.row}>
            <div className={styles.plan}>
              <Skeleton width="100%" height="3.5rem" />
            </div>
            <div className={styles.main}>
              <Skeleton width={`min(${width}rem, 100%)`} height="1.4rem" />
              <Skeleton width="min(14rem, 90%)" />
            </div>
            <div className={styles.facts}>
              <Skeleton width="4rem" height="1.1rem" />
              <Skeleton width="7rem" height="1.1rem" />
              <Skeleton width="5rem" height="1.1rem" />
            </div>
            <div className={styles.actions}>
              <Skeleton width="4.5rem" height="var(--control-height)" />
              <Skeleton width="6rem" height="var(--control-height)" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
