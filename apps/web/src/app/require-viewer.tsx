import { Navigate, Outlet, useLocation } from 'react-router';

import { type Role } from '@wr/shared';

import { Button, ButtonLink } from '../components/button/button';
import { MessagePage } from '../components/message-page/message-page';
import { PageSkeleton } from '../components/skeleton/page-skeleton';
import { describeError } from '../lib/errors';
import {
  currentPath,
  ROLE_NAMES,
  signInHref,
  SignedInViewerContext,
  useViewer,
  type Viewer,
  welcomeHref,
} from '../lib/viewer';

/**
 * Layout route for pages that need a signed-in user, optionally with a given role.
 * Signed out → the sign-in page (and back here afterwards); no role chosen yet → the role
 * question first; the other role → an explanation and the way to switch. The server
 * enforces all of this again on every request; this only decides what to show.
 */
export function RequireViewer({ requires }: { requires?: Role }) {
  const location = useLocation();
  const { data: viewer, error, refetch, isFetching } = useViewer();

  // Data wins over a failed background refetch: the last known answer is still the best one.
  if (viewer === undefined) {
    if (!error) return <PageSkeleton label="Checking that you’re signed in…" />;
    return (
      <MessagePage
        title="Couldn’t check your sign-in"
        heading={<>We couldn&rsquo;t check whether you&rsquo;re signed in</>}
        alert
        action={
          <Button variant="secondary" pending={isFetching} onClick={() => void refetch()}>
            {isFetching ? 'Trying again…' : 'Try again'}
          </Button>
        }
      >
        <p>{describeError(error)}</p>
      </MessagePage>
    );
  }

  if (!viewer) return <Navigate to={signInHref(currentPath(location))} replace />;
  if (requires && !viewer.role) return <Navigate to={welcomeHref(currentPath(location))} replace />;
  if (requires && viewer.role !== requires)
    return <WrongRole viewer={viewer} required={requires} />;

  return (
    <SignedInViewerContext.Provider value={viewer}>
      <Outlet />
    </SignedInViewerContext.Provider>
  );
}

function WrongRole({ viewer, required }: { viewer: Viewer; required: Role }) {
  const needed = ROLE_NAMES[required];
  const current = viewer.role ? ROLE_NAMES[viewer.role] : null;
  return (
    <MessagePage
      title={`For ${needed.many}`}
      heading={`This page is for ${needed.many}`}
      action={<ButtonLink to="/account">Go to your account</ButtonLink>}
    >
      <p>
        {current ? `You’re using the site as a ${current.one}. ` : null}
        This is a demo, so you can switch to being a {needed.one} from your account page and come
        back.
      </p>
    </MessagePage>
  );
}
