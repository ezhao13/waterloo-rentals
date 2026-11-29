import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { stubFetch } from '../test/fetch';
import { renderRoute } from '../test/render';

describe('site shell', () => {
  it('labels the site as a demo on every page and offers a skip link', async () => {
    stubFetch({ body: { data: { neighbourhoods: [] } } });
    renderRoute('/about');

    expect(screen.getByRole('complementary', { name: 'Demo notice' })).toHaveTextContent(
      'Listings and landlords are fictional, and payments run in Stripe test mode.',
    );
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('About this demo');
    expect(document.title).toBe('About this demo · Waterloo Rentals (demo)');
  });

  it('marks the current page in the navigation and moves focus to the new heading', async () => {
    stubFetch({ body: { data: { neighbourhoods: [] } } });
    renderRoute('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    // A fresh page load leaves focus at the top, so the first Tab reaches the skip link.
    expect(document.body).toHaveFocus();

    expect(within(nav).getByRole('link', { name: 'Search' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await userEvent.click(within(nav).getByRole('link', { name: 'About this demo' }));

    const heading = await screen.findByRole('heading', { level: 1, name: 'About this demo' });
    expect(heading).toHaveFocus();
    expect(within(nav).getByRole('link', { name: 'Search' })).not.toHaveAttribute('aria-current');
    expect(within(nav).getByRole('link', { name: 'About this demo' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('renders unknown addresses as a 404 inside the shell', async () => {
    renderRoute('/no/such/page');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'There’s nothing at this address' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to search' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });
});
