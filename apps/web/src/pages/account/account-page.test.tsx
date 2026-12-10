import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { type Role } from '@wr/shared';

import { EMPTY_HOME_PAGE, reply, SIGNED_OUT, stubApi } from '../../test/api';
import { renderRoute } from '../../test/render';
import { NEWCOMER, signedInAs, TENANT } from '../../test/viewers';

function main() {
  return within(screen.getByRole('main'));
}

describe('account page', () => {
  it('shows who is signed in and how they use the site', async () => {
    stubApi({ Viewer: signedInAs(TENANT) });
    renderRoute('/account');

    expect(await main().findByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();
    expect(document.title).toBe('Your account · Waterloo Rentals');
    const profile = within(main().getByRole('region', { name: 'Profile' }));
    expect(profile.getByText('Priya Raman')).toBeVisible();
    expect(profile.getByText('priya.raman@example.com')).toBeVisible();
    expect(profile.getByText(/Signed in with Google/)).toBeVisible();
    expect(main().getByText(/You’re using it as a/)).toHaveTextContent(
      'You’re using it as a tenant: you can reserve places and pay deposits.',
    );
  });

  it('says when an account came from the developer sign-in', async () => {
    stubApi({ Viewer: signedInAs({ ...TENANT, isDemo: true }) });
    renderRoute('/account');

    expect(await main().findByText(/A developer account from the local sign-in/)).toBeVisible();
  });

  it('switches role, says so, and offers to switch back', async () => {
    const user = userEvent.setup();
    const api = stubApi({
      Viewer: signedInAs(TENANT),
      ChooseRole: ({ role }) => reply.data({ chooseRole: { ...TENANT, role: role as Role } }),
    });
    renderRoute('/account');

    const button = await main().findByRole('button', { name: 'Switch to landlord' });
    await user.click(button);

    expect(await main().findByText(/You’re now using the site as a landlord/)).toBeVisible();
    expect(main().getByText(/You’re using it as a/)).toHaveTextContent('landlord');
    // The same button, still focused, now goes the other way.
    expect(button).toHaveAccessibleName('Switch to tenant');
    expect(button).toHaveFocus();
    expect(api.calls('ChooseRole')).toEqual([{ role: 'LANDLORD' }]);

    // The header agrees without a reload.
    await user.click(screen.getByRole('button', { name: 'Priya, account menu' }));
    expect(screen.getByText('Using the site as a landlord')).toBeVisible();
  });

  it('explains a switch that didn’t save', async () => {
    const user = userEvent.setup();
    stubApi({
      Viewer: signedInAs(TENANT),
      ChooseRole: reply.error('RATE_LIMITED', 'Too many requests.', { retryAfterSeconds: 5 }),
    });
    renderRoute('/account');

    await user.click(await main().findByRole('button', { name: 'Switch to landlord' }));

    const alert = await main().findByRole('alert');
    expect(alert).toHaveTextContent('Your role didn’t change');
    expect(alert).toHaveTextContent('Try again in 5 seconds.');
    expect(main().getByText(/You’re using it as a/)).toHaveTextContent('tenant');
  });

  it('sends someone without a role to the question', async () => {
    stubApi({ Viewer: signedInAs(NEWCOMER) });
    renderRoute('/account');

    expect(await main().findByRole('link', { name: 'Choose now' })).toHaveAttribute(
      'href',
      '/welcome?returnTo=%2Faccount',
    );
  });

  it('signs out and leaves for the search page, not the sign-in page', async () => {
    const user = userEvent.setup();
    const api = stubApi({
      Viewer: signedInAs(TENANT),
      SignOut: reply.data({ signOut: true }),
      ...EMPTY_HOME_PAGE,
    });
    const { router } = renderRoute('/account');

    await user.click(await main().findByRole('button', { name: 'Sign out' }));

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: /to rent near UW and Laurier/,
    });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeVisible();
    expect(api.calls('SignOut')).toHaveLength(1);
  });

  it('treats an already-ended session as signed out', async () => {
    const user = userEvent.setup();
    stubApi({
      Viewer: signedInAs(TENANT),
      SignOut: reply.error('UNAUTHENTICATED', 'Sign in to do this.'),
      ...EMPTY_HOME_PAGE,
    });
    const { router } = renderRoute('/account');

    await user.click(await main().findByRole('button', { name: 'Sign out' }));

    await screen.findByRole('link', { name: 'Sign in' });
    expect(router.state.location.pathname).toBe('/');
  });

  it('stays signed in, and says so, when signing out fails', async () => {
    const user = userEvent.setup();
    stubApi({ Viewer: signedInAs(TENANT), SignOut: reply.offline() });
    const { router } = renderRoute('/account');

    await user.click(await main().findByRole('button', { name: 'Sign out' }));

    expect(await main().findByRole('alert')).toHaveTextContent('You’re still signed in');
    expect(router.state.location.pathname).toBe('/account');
  });

  it('needs a signed-in user', async () => {
    stubApi({
      Viewer: SIGNED_OUT,
      SignInOptions: reply.data({ signInOptions: { google: true, devLogin: false } }),
    });
    const { router } = renderRoute('/account');

    await screen.findByRole('heading', { level: 1, name: 'Sign in' });
    expect(router.state.location.search).toBe('?returnTo=%2Faccount');
  });
});
