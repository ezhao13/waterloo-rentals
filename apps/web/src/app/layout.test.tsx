import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { reply, stubApi } from '../test/api';
import { renderRoute } from '../test/render';
import { signedInAs, TENANT } from '../test/viewers';

/**
 * The site header. Testing Library also counts a page's own <header> inside <article> as a
 * banner (browsers don't), so take the first: the site header comes first in the document.
 */
function header() {
  const [siteHeader] = screen.getAllByRole('banner');
  return within(siteHeader!);
}

describe('site shell', () => {
  it('reads as an ordinary site (no notice on every page) and offers a skip link', async () => {
    stubApi();
    renderRoute('/about');

    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'About Waterloo Rentals',
    );
    expect(document.title).toBe('About · Waterloo Rentals');
    // Only listing pages say the places are samples; the shell never does.
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/\bdemo\b|fictional|test mode/i);
  });

  it('marks the current page in the navigation and moves focus to the new heading', async () => {
    stubApi({
      HomeNeighbourhoods: reply.data({ neighbourhoods: [] }),
      HomeListings: reply.data({
        listings: { edges: [], pageInfo: { hasNextPage: false, endCursor: null } },
      }),
    });
    renderRoute('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    // A fresh page load leaves focus at the top, so the first Tab reaches the skip link.
    expect(document.body).toHaveFocus();

    expect(within(nav).getByRole('link', { name: 'Search' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await userEvent.click(within(nav).getByRole('link', { name: 'About' }));

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: 'About Waterloo Rentals',
    });
    expect(heading).toHaveFocus();
    expect(within(nav).getByRole('link', { name: 'Search' })).not.toHaveAttribute('aria-current');
    expect(within(nav).getByRole('link', { name: 'About' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('renders unknown addresses as a 404 inside the shell', async () => {
    stubApi();
    renderRoute('/no/such/page');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'There’s nothing at this address' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to search' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });
});

describe('header account area', () => {
  it('offers sign-in that comes back to the current page', async () => {
    stubApi();
    renderRoute('/about#signing-in');

    expect(await header().findByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/sign-in?returnTo=%2Fabout%23signing-in',
    );
  });

  it('keeps the return address, not a past error, when already on the sign-in page', async () => {
    stubApi({ SignInOptions: reply.data({ signInOptions: { google: true, devLogin: false } }) });
    renderRoute('/sign-in?error=expired&returnTo=%2Fabout');

    const signIn = await header().findByRole('link', { name: 'Sign in' });
    expect(signIn).toHaveAttribute('href', '/sign-in?returnTo=%2Fabout');
    expect(signIn).toHaveAttribute('aria-current', 'page');
  });

  it('opens and closes the account menu like a disclosure', async () => {
    const user = userEvent.setup();
    stubApi({ Viewer: signedInAs(TENANT) });
    renderRoute('/about');

    const toggle = await header().findByRole('button', { name: 'Priya, account menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const panel = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
    expect(panel).not.toBeVisible();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(panel).toBeVisible();
    const menu = within(panel!);
    expect(menu.getByRole('button', { name: 'Sign out' })).toBeVisible();
    expect(menu.getByText('Priya Raman')).toBeVisible();
    expect(menu.getByText('priya.raman@example.com')).toBeVisible();
    expect(menu.getByText('Using the site as a tenant')).toBeVisible();
    expect(menu.getByRole('link', { name: 'Your account' })).toHaveAttribute('href', '/account');

    // Escape closes it and puts focus back on the button.
    await user.tab();
    expect(menu.getByRole('link', { name: 'Your bookings' })).toHaveFocus();
    await user.tab();
    expect(menu.getByRole('link', { name: 'Your account' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();

    // A click anywhere else closes it.
    await user.click(toggle);
    await user.click(screen.getByRole('heading', { level: 1 }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    // So does tabbing past the end of it.
    await user.click(toggle);
    await user.tab(); // Your bookings
    await user.tab(); // Your account
    await user.tab(); // Sign out
    await user.tab(); // out of the menu
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes the menu when one of its links is followed', async () => {
    const user = userEvent.setup();
    stubApi({ Viewer: signedInAs(TENANT) });
    renderRoute('/about');

    await user.click(await header().findByRole('button', { name: 'Priya, account menu' }));
    await user.click(header().getByRole('link', { name: 'Your account' }));

    const heading = await screen.findByRole('heading', { level: 1, name: 'Your account' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(header().getByRole('button', { name: 'Priya, account menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('signs out on a public page without leaving it', async () => {
    const user = userEvent.setup();
    const api = stubApi({ Viewer: signedInAs(TENANT), SignOut: reply.data({ signOut: true }) });
    const { router } = renderRoute('/about');

    await user.click(await header().findByRole('button', { name: 'Priya, account menu' }));
    await user.click(header().getByRole('button', { name: 'Sign out' }));

    const signIn = await header().findByRole('link', { name: 'Sign in' });
    expect(signIn).toHaveFocus();
    expect(header().getByRole('status')).toHaveTextContent('You’re signed out.');
    expect(router.state.location.pathname).toBe('/about');
    expect(api.calls('SignOut')).toHaveLength(1);
  });

  it('keeps the menu open and says so when signing out fails', async () => {
    const user = userEvent.setup();
    stubApi({ Viewer: signedInAs(TENANT), SignOut: reply.offline() });
    renderRoute('/about');

    await user.click(await header().findByRole('button', { name: 'Priya, account menu' }));
    await user.click(header().getByRole('button', { name: 'Sign out' }));

    expect(await header().findByRole('alert')).toHaveTextContent(
      'Couldn’t sign you out. Couldn’t reach the server. Check your connection and try again.',
    );
    expect(header().getByRole('button', { name: 'Priya, account menu' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await waitFor(() =>
      expect(header().getByRole('button', { name: 'Sign out' })).not.toHaveAttribute(
        'aria-disabled',
        'true',
      ),
    );
  });
});
