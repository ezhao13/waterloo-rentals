import { lazy, Suspense } from 'react';

import { PageSkeleton } from '../components/skeleton/page-skeleton';

/** Landlord pages are a separate download: most visitors never open them. */
const Landlord = lazy(() =>
  import('../pages/landlord/landlord-page').then((m) => ({ default: m.LandlordPage })),
);
const NewListing = lazy(() =>
  import('../pages/landlord/listing-editor-page').then((m) => ({ default: m.NewListingPage })),
);
const EditListing = lazy(() =>
  import('../pages/landlord/listing-editor-page').then((m) => ({ default: m.EditListingPage })),
);

export function LandlordRoute() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Landlord />
    </Suspense>
  );
}

export function NewListingRoute() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewListing />
    </Suspense>
  );
}

export function EditListingRoute() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditListing />
    </Suspense>
  );
}
