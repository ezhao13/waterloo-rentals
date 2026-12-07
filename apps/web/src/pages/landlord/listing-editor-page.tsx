import { useQuery } from '@tanstack/react-query';
import { type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';

import { type ListingStatus } from '@wr/shared';

import { ButtonLink } from '../../components/button/button';
import { ErrorState } from '../../components/error-state/error-state';
import { MessagePage } from '../../components/message-page/message-page';
import { Skeleton } from '../../components/skeleton/skeleton';
import { pageTitle } from '../../lib/errors';
import { listingQuery } from '../listing/listing-query';
import { useCreateListing, useUpdateListing } from './landlord-queries';
import { landlordNotice } from './landlord-notice';
import styles from './listing-editor-page.module.css';
import { ListingForm } from './listing-form';
import { EMPTY_LISTING, valuesFromListing } from './listing-form-model';

const STATUS_LEAD: Record<ListingStatus, string> = {
  DRAFT: 'A draft: only you can see it until you publish it from your listings.',
  PUBLISHED: 'Published: your changes show to everyone as soon as you save them.',
  ARCHIVED: 'Archived: only you can see it. Restore it from your listings to use it again.',
};

/** The editor's frame. The heading stays the same element while the listing loads. */
function EditorLayout({
  title,
  heading,
  lead,
  children,
}: {
  title: string;
  heading: ReactNode;
  lead?: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.page}>
      <title>{pageTitle(title)}</title>
      <div className={styles.intro}>
        <h1 className={styles.title}>{heading}</h1>
        {lead ? <p className={styles.lead}>{lead}</p> : null}
      </div>
      {children}
    </div>
  );
}

export function NewListingPage() {
  const navigate = useNavigate();
  const create = useCreateListing();
  return (
    <EditorLayout
      title="New listing"
      heading="New listing"
      lead="It starts as a draft: only you can see it until you publish it from your listings."
    >
      <ListingForm
        initial={EMPTY_LISTING}
        save={create}
        submitLabel="Save draft"
        onSaved={(listing) =>
          void navigate('/landlord', {
            state: landlordNotice(
              `Saved “${listing.title}” as a draft. Publish it when you’re ready.`,
            ),
          })
        }
      />
    </EditorLayout>
  );
}

export function EditListingPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const query = useQuery(listingQuery(id));
  const update = useUpdateListing(id);
  const back = <ButtonLink to="/landlord">Back to your listings</ButtonLink>;

  // A failed background refetch keeps the listing already on screen.
  if (query.data === undefined) {
    return (
      <EditorLayout title="Edit listing" heading="Edit listing">
        {query.isError ? (
          <ErrorState
            title="This listing didn’t load"
            error={query.error}
            onRetry={() => void query.refetch()}
            retrying={query.isRefetching}
          />
        ) : (
          <FormSkeleton />
        )}
      </EditorLayout>
    );
  }

  const listing = query.data.listing;
  if (!listing) {
    return (
      <MessagePage title="Listing not found" heading="We couldn’t find that listing" action={back}>
        <p>It may have been removed, or the link may be wrong.</p>
      </MessagePage>
    );
  }
  if (!listing.isMine) {
    return (
      <MessagePage
        title="You can’t edit this listing"
        heading="You can’t edit this listing"
        action={back}
      >
        <p>It belongs to another landlord. You can only edit listings you created.</p>
      </MessagePage>
    );
  }

  return (
    <EditorLayout
      title={`Edit ${listing.title}`}
      heading={<>Edit &ldquo;{listing.title}&rdquo;</>}
      lead={STATUS_LEAD[listing.status]}
    >
      <ListingForm
        key={listing.id}
        initial={valuesFromListing(listing)}
        save={update}
        submitLabel="Save changes"
        onSaved={(saved) =>
          void navigate('/landlord', {
            state: landlordNotice(`Saved your changes to “${saved.title}”.`),
          })
        }
      />
    </EditorLayout>
  );
}

/** Stands in for the first section of the form while the listing loads. */
function FormSkeleton() {
  return (
    <div role="status" className={styles.skeleton}>
      <span className="visually-hidden">Loading the listing…</span>
      <Skeleton width="9rem" height="1.75rem" />
      {[16, 38, 12].map((width, i) => (
        <div key={i} className={styles.skeletonField}>
          <Skeleton width="7rem" height="1rem" />
          <Skeleton width={`min(${width}rem, 100%)`} height={i === 1 ? '12rem' : '2.75rem'} />
        </div>
      ))}
    </div>
  );
}
