import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { stubApi } from '../../test/api';
import { renderRoute } from '../../test/render';
import { PRIVACY_CONTACT } from './privacy-page';

describe('privacy page', () => {
  it('is public, titled, and gives a working contact address', async () => {
    stubApi();
    renderRoute('/privacy');

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Privacy policy');
    expect(document.title).toBe('Privacy · Waterloo Rentals');
    const contacts = screen.getAllByRole('link', { name: PRIVACY_CONTACT });
    expect(contacts.length).toBeGreaterThan(0);
    for (const link of contacts) expect(link).toHaveAttribute('href', `mailto:${PRIVACY_CONTACT}`);
    expect(document.body).not.toHaveTextContent(/\bdemo\b|fictional|test mode/i);
  });

  it('is linked from the footer on every page', async () => {
    stubApi();
    renderRoute('/about');

    const footer = within(await screen.findByRole('navigation', { name: 'Footer' }));
    expect(footer.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
  });
});
