import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { type Role } from '@wr/shared';

import { EMPTY_HOME_PAGE, reply, stubApi } from '../../test/api';
import { renderRoute } from '../../test/render';
import { NEWCOMER, signedInAs, TENANT } from '../../test/viewers';

/** A server that saves the chosen role for the newcomer. */
function newcomerServer() {
  return stubApi({
    Viewer: signedInAs(NEWCOMER),
    ChooseRole: ({ role }) => reply.data({ chooseRole: { ...NEWCOMER, role: role as Role } }),
  });
}

describe('welcome page', () => {
  it('asks the one question, by name', async () => {
    newcomerServer();
    renderRoute('/welcome');

    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome, Sam' })).toBeVisible();
    expect(document.title).toBe('Welcome · Waterloo Rentals');
    const group = screen.getByRole('group', { name: 'How will you use Waterloo Rentals?' });
    expect(
      within(group).getByRole('radio', { name: 'I’m looking for a place' }),
    ).toHaveAccessibleDescription(
      'Search listings, reserve a place and pay its deposit, and follow your bookings.',
    );
    expect(within(group).getByRole('radio', { name: 'I’m letting a place' })).not.toBeChecked();
  });

  it('asks again, at the question, when nothing was chosen', async () => {
    const user = userEvent.setup();
    const api = newcomerServer();
    renderRoute('/welcome');

    await user.click(await screen.findByRole('button', { name: 'Continue' }));

    const group = screen.getByRole('group', { name: 'How will you use Waterloo Rentals?' });
    expect(within(group).getByRole('alert')).toHaveTextContent('Choose one to continue.');
    expect(group).toHaveAccessibleDescription('Choose one to continue.');
    expect(within(group).getByRole('radio', { name: 'I’m looking for a place' })).toHaveFocus();
    expect(api.calls('ChooseRole')).toHaveLength(0);

    // Choosing clears the complaint.
    await user.click(screen.getByRole('radio', { name: 'I’m letting a place' }));
    expect(within(group).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('saves the answer and carries on to the return address', async () => {
    const user = userEvent.setup();
    const api = newcomerServer();
    const { router } = renderRoute('/welcome?returnTo=%2Fabout');

    await user.click(await screen.findByRole('radio', { name: 'I’m letting a place' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    // The heading can render a moment before the focus effect runs (navigation is a transition).
    const heading = await screen.findByRole('heading', {
      level: 1,
      name: 'About Waterloo Rentals',
    });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(router.state.location.pathname).toBe('/about');
    expect(api.calls('ChooseRole')).toEqual([{ role: 'LANDLORD' }]);
  });

  it('goes home rather than to another site', async () => {
    const user = userEvent.setup();
    const api = newcomerServer();
    for (const [operation, handler] of Object.entries(EMPTY_HOME_PAGE)) api.set(operation, handler);
    const { router } = renderRoute('/welcome?returnTo=https%3A%2F%2Fevil.example');

    await user.click(await screen.findByRole('radio', { name: 'I’m looking for a place' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    await screen.findByRole('heading', { level: 1, name: /to rent near UW and Laurier/ });
    expect(router.state.location.pathname).toBe('/');
  });

  it('keeps the answer and explains when it couldn’t be saved', async () => {
    const user = userEvent.setup();
    stubApi({ Viewer: signedInAs(NEWCOMER), ChooseRole: reply.offline() });
    renderRoute('/welcome');

    await user.click(await screen.findByRole('radio', { name: 'I’m looking for a place' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Your answer wasn’t saved');
    expect(screen.getByRole('radio', { name: 'I’m looking for a place' })).toBeChecked();
  });

  it('skips the question for someone who has already answered it', async () => {
    stubApi({ Viewer: signedInAs(TENANT) });
    const { router } = renderRoute('/welcome?returnTo=%2Fabout');

    await screen.findByRole('heading', { level: 1, name: 'About Waterloo Rentals' });
    expect(router.state.location.pathname).toBe('/about');
  });

  it('needs a signed-in user', async () => {
    stubApi({ SignInOptions: reply.data({ signInOptions: { google: true, devLogin: false } }) });
    const { router } = renderRoute('/welcome');

    await screen.findByRole('heading', { level: 1, name: 'Sign in' });
    expect(router.state.location.pathname).toBe('/sign-in');
  });
});
