import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, type RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';

import { type Role } from '@wr/shared';

import { ApiError, type ApiErrorCode } from '../lib/graphql';
import { useSignedInViewer } from '../lib/viewer';
import { reply, SIGNED_OUT, stubApi } from '../test/api';
import { renderRoute } from '../test/render';
import { LANDLORD, NEWCOMER, signedInAs, TENANT } from '../test/viewers';
import { RequireViewer } from './require-viewer';

function PrivatePage() {
  const viewer = useSignedInViewer();
  return <h1>Private page for {viewer.name}</h1>;
}

/** A guarded page at /private, plus the places the guard can send people. */
function guarded(role?: Role): RouteObject[] {
  return [
    {
      element: <Outlet />,
      children: [
        { path: 'sign-in', element: <h1>Sign-in page</h1> },
        { path: 'welcome', element: <h1>Welcome page</h1> },
        { path: 'account', element: <h1>Account page</h1> },
        {
          element: <RequireViewer requires={role} />,
          children: [{ path: 'private', element: <PrivatePage /> }],
        },
      ],
    },
  ];
}

describe('RequireViewer', () => {
  it('shows a placeholder while it checks who is signed in', () => {
    stubApi({ Viewer: reply.hang() });
    renderRoute('/private', { routes: guarded() });

    expect(screen.getByRole('status')).toHaveTextContent('Checking that you’re signed in…');
  });

  it('sends a signed-out visitor to sign in, and back here afterwards', async () => {
    stubApi();
    const { router } = renderRoute('/private?tab=2#top', { routes: guarded() });

    await screen.findByRole('heading', { name: 'Sign-in page' });
    expect(router.state.location.pathname).toBe('/sign-in');
    expect(new URLSearchParams(router.state.location.search).get('returnTo')).toBe(
      '/private?tab=2#top',
    );
  });

  it('asks the role question first when the page needs a role', async () => {
    stubApi({ Viewer: signedInAs(NEWCOMER) });
    const { router } = renderRoute('/private', { routes: guarded('TENANT') });

    await screen.findByRole('heading', { name: 'Welcome page' });
    expect(router.state.location.search).toBe('?returnTo=%2Fprivate');
  });

  it('lets anyone signed in through when no role is needed', async () => {
    stubApi({ Viewer: signedInAs(NEWCOMER) });
    renderRoute('/private', { routes: guarded() });

    expect(
      await screen.findByRole('heading', { name: 'Private page for Sam Lee' }),
    ).toBeInTheDocument();
  });

  it('lets the right role through', async () => {
    stubApi({ Viewer: signedInAs(LANDLORD) });
    renderRoute('/private', { routes: guarded('LANDLORD') });

    expect(
      await screen.findByRole('heading', { name: 'Private page for Daniel Okafor' }),
    ).toBeInTheDocument();
  });

  it('explains a page for the other role and how to switch', async () => {
    stubApi({ Viewer: signedInAs(TENANT) });
    renderRoute('/private', { routes: guarded('LANDLORD') });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'This page is for landlords' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/You’re using the site as a tenant\./)).toHaveTextContent(
      'switch to being a landlord from your account page',
    );
    expect(screen.getByRole('link', { name: 'Go to your account' })).toHaveAttribute(
      'href',
      '/account',
    );
    expect(document.title).toBe('For landlords · Waterloo Rentals (demo)');
  });

  it('says when it can’t tell who is signed in, and recovers on retry', async () => {
    const user = userEvent.setup();
    const api = stubApi({ Viewer: reply.offline() });
    renderRoute('/private', { routes: guarded() });

    expect(
      await screen.findByRole('heading', {
        name: 'We couldn’t check whether you’re signed in',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Couldn’t reach the server. Check your connection and try again.',
    );

    api.set('Viewer', signedInAs(TENANT));
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('heading', { name: 'Private page for Priya Raman' }),
    ).toBeInTheDocument();
  });

  it('leaves once the session turns out to have ended', async () => {
    const api = stubApi({ Viewer: signedInAs(TENANT) });
    const { router, queryClient } = renderRoute('/private', { routes: guarded() });
    await screen.findByRole('heading', { name: 'Private page for Priya Raman' });
    const viewerChecks = api.calls('Viewer').length;

    // The session ends elsewhere (it expired, or the user signed out in another tab).
    api.set('Viewer', SIGNED_OUT);
    const failWith = (code: ApiErrorCode) => () =>
      queryClient
        .fetchQuery({
          queryKey: ['private-data', code],
          queryFn: () => Promise.reject(new ApiError('Refused.', code)),
        })
        .catch(() => undefined);

    // Other failures say nothing about the session.
    await failWith('FORBIDDEN')();
    expect(api.calls('Viewer')).toHaveLength(viewerChecks);
    // A request refused for want of a session makes the app check again, and leave.
    await failWith('UNAUTHENTICATED')();

    await screen.findByRole('heading', { name: 'Sign-in page' });
    expect(router.state.location.pathname).toBe('/sign-in');
  });
});
