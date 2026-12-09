import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { type Viewer } from '../lib/viewer';
// Loaded up front so the lazy dashboard route resolves at once.
import '../pages/landlord/landlord-page';
import { reply, stubApi } from '../test/api';
import { renderRoute } from '../test/render';
import { LANDLORD, signedInAs, TENANT } from '../test/viewers';

/** Opens the header's account menu and returns its panel. */
async function openMenu(viewer: Viewer) {
  const user = userEvent.setup();
  const firstName = viewer.name.split(' ')[0] ?? viewer.name;
  const toggle = await screen.findByRole('button', { name: `${firstName}, account menu` });
  await user.click(toggle);
  const panel = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
  if (!panel) throw new Error('the account menu has no panel');
  return { user, toggle, menu: within(panel) };
}

describe('account menu', () => {
  it('offers landlords their listings, before their account', async () => {
    stubApi({ Viewer: signedInAs(LANDLORD), LandlordListings: reply.data({ myListings: [] }) });
    renderRoute('/about');

    const { user, toggle, menu } = await openMenu(LANDLORD);
    expect(menu.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Your listings',
      'Tenant bookings',
      'Your account',
    ]);
    const listings = menu.getByRole('link', { name: 'Your listings' });
    expect(listings).toHaveAttribute('href', '/landlord');

    await user.click(listings);

    expect(await screen.findByRole('heading', { level: 1, name: 'Your listings' })).toBeVisible();
    // Focus moves to the new page (to <main> if the lazy page was still loading, else its h1).
    expect(screen.getByRole('main')).toContainElement(document.activeElement as HTMLElement);
    // A new page starts with a new, closed menu.
    expect(toggle).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Daniel, account menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('marks the dashboard as the current page', async () => {
    stubApi({ Viewer: signedInAs(LANDLORD), LandlordListings: reply.data({ myListings: [] }) });
    renderRoute('/landlord');

    const { menu } = await openMenu(LANDLORD);
    expect(menu.getByRole('link', { name: 'Your listings' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(menu.getByRole('link', { name: 'Your account' })).not.toHaveAttribute('aria-current');
  });

  it('doesn’t offer listings to tenants', async () => {
    stubApi({ Viewer: signedInAs(TENANT) });
    renderRoute('/about');

    const { menu } = await openMenu(TENANT);
    expect(menu.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Your bookings',
      'Your account',
    ]);
  });

  it('follows a switch of role without a reload', async () => {
    stubApi({
      Viewer: signedInAs(TENANT),
      ChooseRole: reply.data({ chooseRole: { ...TENANT, role: 'LANDLORD' } }),
    });
    renderRoute('/account');

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Switch to landlord' }));
    await screen.findByText(/You’re now using the site as a landlord/);

    const { menu } = await openMenu(TENANT);
    expect(menu.getByRole('link', { name: 'Your listings' })).toHaveAttribute('href', '/landlord');
  });
});
