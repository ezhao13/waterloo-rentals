import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { CSRF_HEADER, SIGN_IN_ERRORS } from '@wr/shared';

import { reply, SIGNED_OUT, stubApi, type StubHandler } from '../../test/api';
import { renderRoute } from '../../test/render';
import { NEWCOMER, signedInAs, TENANT } from '../../test/viewers';

const GOOGLE_ONLY = reply.data({ signInOptions: { google: true, devLogin: false } });
const DEV_ONLY = reply.data({ signInOptions: { google: false, devLogin: true } });
const NEITHER = reply.data({ signInOptions: { google: false, devLogin: false } });

function main() {
  return within(screen.getByRole('main'));
}

describe('sign-in page', () => {
  it('signs in with Google and comes back to the page that sent you here', async () => {
    stubApi({ SignInOptions: GOOGLE_ONLY });
    renderRoute('/sign-in?returnTo=%2Fabout%3Fx%3D1');

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(document.title).toBe('Sign in · Waterloo Rentals');
    expect(await main().findByRole('link', { name: 'Continue with Google' })).toHaveAttribute(
      'href',
      '/api/auth/google/start?returnTo=%2Fabout%3Fx%3D1',
    );
    expect(main().getByRole('link', { name: 'How the site uses them' })).toHaveAttribute(
      'href',
      '/about#signing-in',
    );
    expect(main().queryByRole('heading', { name: 'Developer sign-in' })).not.toBeInTheDocument();
    expect(main().queryByRole('alert')).not.toBeInTheDocument();
  });

  it('ignores a return address on another site', async () => {
    stubApi({ SignInOptions: GOOGLE_ONLY });
    renderRoute('/sign-in?returnTo=%2F%2Fevil.example%2Fphish');

    expect(await main().findByRole('link', { name: 'Continue with Google' })).toHaveAttribute(
      'href',
      '/api/auth/google/start',
    );
  });

  it.each(SIGN_IN_ERRORS)('explains a failed Google sign-in (%s)', async (code) => {
    stubApi({ SignInOptions: GOOGLE_ONLY });
    renderRoute(`/sign-in?error=${code}`);

    const alert = await main().findByRole('alert');
    expect(alert.textContent).not.toBe('');
    // The way to try again is right there.
    expect(await main().findByRole('link', { name: 'Continue with Google' })).toBeInTheDocument();
  });

  it('says what happened for each kind of failure', async () => {
    stubApi({ SignInOptions: GOOGLE_ONLY });
    renderRoute('/sign-in?error=unverified');

    expect(await main().findByRole('alert')).toHaveTextContent(
      'Your Google email address isn’t verified',
    );
  });

  it('ignores an error code it doesn’t know', async () => {
    stubApi({ SignInOptions: GOOGLE_ONLY });
    renderRoute('/sign-in?error=%3Cscript%3E');

    await main().findByRole('link', { name: 'Continue with Google' });
    expect(main().queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says so when this server can’t sign anyone in', async () => {
    stubApi({ SignInOptions: NEITHER });
    renderRoute('/sign-in?error=unavailable');

    expect(await main().findByText('Google sign-in isn’t set up here')).toBeInTheDocument();
    expect(main().getByText(/can’t sign anyone in/)).toBeInTheDocument();
    // The callback's "unavailable" would only repeat it.
    expect(main().queryByRole('alert')).not.toBeInTheDocument();
    expect(main().queryByRole('link', { name: 'Continue with Google' })).not.toBeInTheDocument();
  });

  it('explains a failure to load the sign-in options, and retries', async () => {
    const user = userEvent.setup();
    const api = stubApi({ SignInOptions: reply.offline() });
    renderRoute('/sign-in');

    const alert = await main().findByRole('alert');
    expect(alert).toHaveTextContent('Sign-in options didn’t load');
    api.set('SignInOptions', GOOGLE_ONLY);
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));

    expect(await main().findByRole('link', { name: 'Continue with Google' })).toBeInTheDocument();
  });

  it('sends someone already signed in on to where they were going', async () => {
    stubApi({ Viewer: signedInAs(TENANT), SignInOptions: GOOGLE_ONLY });
    const { router } = renderRoute('/sign-in?returnTo=%2Fabout');

    await screen.findByRole('heading', { level: 1, name: 'About Waterloo Rentals' });
    expect(router.state.location.pathname).toBe('/about');
  });

  it('sends someone signed in without a role to the role question first', async () => {
    stubApi({ Viewer: signedInAs(NEWCOMER), SignInOptions: GOOGLE_ONLY });
    const { router } = renderRoute('/sign-in?returnTo=%2Fabout');

    await screen.findByRole('heading', { level: 1, name: 'Welcome, Sam' });
    expect(router.state.location.pathname).toBe('/welcome');
    expect(router.state.location.search).toBe('?returnTo=%2Fabout');
  });
});

describe('developer sign-in', () => {
  /** A server that signs in whoever the dev-login request asks for. */
  function devServer(signedIn: Parameters<typeof signedInAs>[0], redirectTo: string) {
    let session = false;
    const handlers: Record<string, StubHandler> = {
      Viewer: () => (session ? signedInAs(signedIn) : SIGNED_OUT),
      SignInOptions: DEV_ONLY,
      'POST /api/auth/dev-login': () => {
        session = true;
        return reply.http(200, { redirectTo });
      },
    };
    return stubApi(handlers);
  }

  it('offers test accounts only when the server allows it', async () => {
    stubApi({ SignInOptions: DEV_ONLY });
    renderRoute('/sign-in');

    const section = within(
      (await main().findByRole('heading', { name: 'Developer sign-in' })).closest('section')!,
    );
    expect(
      section.getAllByRole('button').map((button) => button.getAttribute('aria-label')),
    ).toEqual([
      'Sign in as test tenant',
      'Sign in as test landlord',
      'Sign in as new test account',
    ]);
    expect(
      section.getByRole('button', { name: 'Sign in as test tenant' }),
    ).toHaveAccessibleDescription('Can reserve places and pay deposits.');
    expect(main().getByText(/This server has no Google credentials/)).toBeInTheDocument();
  });

  it('signs in as a test tenant and carries on to the return address', async () => {
    const user = userEvent.setup();
    const api = devServer(TENANT, '/about');
    const { router } = renderRoute('/sign-in?returnTo=%2Fabout');

    await user.click(await main().findByRole('button', { name: 'Sign in as test tenant' }));

    await screen.findByRole('heading', { level: 1, name: 'About Waterloo Rentals' });
    expect(router.state.location.pathname).toBe('/about');
    expect(api.calls('POST /api/auth/dev-login')).toEqual([{ role: 'TENANT', returnTo: '/about' }]);
    const request = api.requests.find((r) => r.key === 'POST /api/auth/dev-login');
    expect(request?.headers.get(CSRF_HEADER)).toBe('1');
    // The header knows who is signed in without a reload.
    expect(await screen.findByRole('button', { name: 'Priya, account menu' })).toBeInTheDocument();
  });

  it('takes a new test account to the role question', async () => {
    const user = userEvent.setup();
    const api = devServer(NEWCOMER, '/welcome?returnTo=%2Fabout');
    renderRoute('/sign-in?returnTo=%2Fabout');

    await user.click(await main().findByRole('button', { name: 'Sign in as new test account' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome, Sam' })).toBeVisible();
    expect(api.calls('POST /api/auth/dev-login')).toEqual([{ role: null, returnTo: '/about' }]);
  });

  it('explains a refused developer sign-in', async () => {
    const user = userEvent.setup();
    stubApi({
      SignInOptions: DEV_ONLY,
      'POST /api/auth/dev-login': reply.http(
        429,
        { error: 'rate_limited' },
        { 'Retry-After': '30' },
      ),
    });
    renderRoute('/sign-in');

    await user.click(await main().findByRole('button', { name: 'Sign in as test landlord' }));

    const alert = await main().findByRole('alert');
    expect(alert).toHaveTextContent('Developer sign-in didn’t work');
    expect(alert).toHaveTextContent('Try again in 30 seconds.');
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
  });
});
