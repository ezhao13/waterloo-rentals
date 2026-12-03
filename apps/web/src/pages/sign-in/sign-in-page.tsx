import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';

import { AUTH_ROUTES, type Role, safeReturnTo, SIGN_IN_ERRORS, type SignInError } from '@wr/shared';

import { Button } from '../../components/button/button';
import { ErrorState } from '../../components/error-state/error-state';
import { GoogleButton } from '../../components/google-button/google-button';
import { Notice } from '../../components/notice/notice';
import { Skeleton } from '../../components/skeleton/skeleton';
import { graphql } from '../../gql';
import { describeError, pageTitle } from '../../lib/errors';
import { execute } from '../../lib/graphql';
import { afterSignIn, useDevLogin, useViewer } from '../../lib/viewer';
import styles from './sign-in-page.module.css';

const SignInOptionsDocument = graphql(`
  query SignInOptions {
    signInOptions {
      google
      devLogin
    }
  }
`);

/** What went wrong, for each `?error=` the server's OAuth callback can send back. */
const ERRORS: Record<SignInError, { title: string; body: string }> = {
  cancelled: {
    title: 'Sign-in was cancelled',
    body: 'Google says you stopped before choosing an account, so nothing was saved. Try again whenever you’re ready.',
  },
  expired: {
    title: 'That sign-in attempt expired',
    body: 'Signing in has to finish within 10 minutes, in the browser where it started. Start again below.',
  },
  failed: {
    title: 'Sign-in didn’t work',
    body: 'We couldn’t finish signing you in with Google. Try again in a moment; if it keeps failing, try another Google account.',
  },
  unverified: {
    title: 'Your Google email address isn’t verified',
    body: 'This site only accepts Google accounts with a verified email address. Verify it in your Google account, then try again.',
  },
  unavailable: {
    title: 'Google sign-in isn’t available',
    body: 'This copy of the site isn’t set up to sign in with Google. Search and listings work without an account.',
  },
  rate_limited: {
    title: 'Too many sign-in attempts',
    body: 'Wait a few minutes, then try again.',
  },
};

const DEV_ACCOUNTS: readonly { role: Role | null; label: string; detail: string }[] = [
  { role: 'TENANT', label: 'Demo tenant', detail: 'Can reserve places and pay deposits.' },
  {
    role: 'LANDLORD',
    label: 'Demo landlord',
    detail: 'Can list places and see who reserved them.',
  },
  {
    role: null,
    label: 'New demo account',
    detail: 'No role yet, so you see the first-time question.',
  },
];

function signInError(value: string | null): SignInError | null {
  return SIGN_IN_ERRORS.find((code) => code === value) ?? null;
}

function googleStartHref(returnTo: string): string {
  if (returnTo === '/') return AUTH_ROUTES.googleStart;
  return `${AUTH_ROUTES.googleStart}?${new URLSearchParams({ returnTo }).toString()}`;
}

export function SignInPage() {
  const [params] = useSearchParams();
  const returnTo = safeReturnTo(params.get('returnTo'));
  const error = signInError(params.get('error'));
  const viewer = useViewer();
  const options = useQuery({
    queryKey: ['signInOptions'],
    queryFn: async ({ signal }) =>
      (await execute(SignInOptionsDocument, undefined, { signal })).signInOptions,
    // Server configuration: it can't change while the page is open.
    staleTime: Infinity,
  });
  const devLogin = useDevLogin();
  const devId = useId();

  // Already signed in (or just signed in below): carry on to where they were going.
  if (viewer.data && !devLogin.isPending) {
    return <Navigate to={devLogin.data ?? afterSignIn(viewer.data, returnTo)} replace />;
  }

  const googleMissing = options.data?.google === false;
  // "Unavailable" from the callback says the same as the notice shown when Google is off.
  const errorNotice = error && !(error === 'unavailable' && googleMissing) ? ERRORS[error] : null;

  return (
    <div className={styles.page}>
      <title>{pageTitle('Sign in')}</title>

      <section className={styles.main} aria-labelledby="sign-in-heading">
        <h1 id="sign-in-heading" className={styles.title}>
          Sign in
        </h1>
        <p className={styles.lead}>
          Sign in to reserve a place or to list one. The first time, you&rsquo;ll say whether
          you&rsquo;re renting or letting.
        </p>

        {errorNotice ? (
          <Notice tone="error" role="alert" title={errorNotice.title} className={styles.notice}>
            <p>{errorNotice.body}</p>
          </Notice>
        ) : null}

        {options.isPending ? (
          <div role="status">
            <span className="visually-hidden">Loading sign-in options…</span>
            <Skeleton width="13.5rem" height="var(--control-height)" />
          </div>
        ) : options.isError ? (
          <ErrorState
            title="Sign-in options didn’t load"
            error={options.error}
            onRetry={() => void options.refetch()}
            retrying={options.isFetching}
          />
        ) : options.data.google ? (
          <div className={styles.google}>
            <GoogleButton href={googleStartHref(returnTo)} />
            <p className={styles.privacy}>
              Google shares your name, email address and profile photo with this site, and nothing
              else. <Link to="/about#signing-in">How the demo uses them</Link>
            </p>
          </div>
        ) : (
          <Notice title="Google sign-in isn’t set up here" className={styles.notice}>
            <p>
              {options.data.devLogin
                ? 'This server has no Google credentials. Use a demo account below instead.'
                : 'This copy of the site can’t sign anyone in. Search and listings work without an account.'}
            </p>
          </Notice>
        )}

        {options.data?.devLogin ? (
          <section className={styles.dev} aria-labelledby={`${devId}-heading`}>
            <h2 id={`${devId}-heading`} className={styles.devTitle}>
              Developer sign-in
            </h2>
            <p className={styles.devIntro}>
              Demo accounts without Google, for local development and automated tests. The live site
              doesn&rsquo;t offer this.
            </p>
            <ul className={styles.devList}>
              {DEV_ACCOUNTS.map((account, index) => {
                const detailId = `${devId}-${index}`;
                const pending = devLogin.isPending && devLogin.variables.role === account.role;
                return (
                  <li key={account.label} className={styles.devRow}>
                    <div>
                      <p className={styles.devLabel}>{account.label}</p>
                      <p id={detailId} className={styles.devDetail}>
                        {account.detail}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      pending={devLogin.isPending}
                      // Starts with the visible words, so speech input ("click Sign in") works.
                      aria-label={`${pending ? 'Signing in' : 'Sign in'} as ${account.label.toLowerCase()}`}
                      aria-describedby={detailId}
                      onClick={() => devLogin.mutate({ role: account.role, returnTo })}
                    >
                      {pending ? 'Signing in…' : 'Sign in'}
                    </Button>
                  </li>
                );
              })}
            </ul>
            {devLogin.isError ? (
              <Notice tone="error" role="alert" title="Developer sign-in didn’t work">
                <p>{describeError(devLogin.error)}</p>
              </Notice>
            ) : null}
          </section>
        ) : null}
      </section>

      <section className={styles.aside} aria-labelledby="account-uses-heading">
        <h2 id="account-uses-heading" className={styles.asideTitle}>
          What an account is for
        </h2>
        <dl className={styles.uses}>
          <div>
            <dt>Renting</dt>
            <dd>
              Reserve a place, pay its deposit on Stripe&rsquo;s test checkout, and follow the
              booking until it&rsquo;s confirmed.
            </dd>
          </div>
          <div>
            <dt>Letting</dt>
            <dd>
              List a place with its rooms, rent and dates, publish or pause it, and see who has
              reserved it and whether the deposit is paid.
            </dd>
          </div>
        </dl>
        <p className={styles.asideNote}>Searching and reading listings don&rsquo;t need one.</p>
      </section>
    </div>
  );
}
