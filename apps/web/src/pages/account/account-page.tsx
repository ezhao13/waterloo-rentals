import { useState } from 'react';

import { type Role } from '@wr/shared';

import { useSignOutAndLeave } from '../../app/use-sign-out-and-leave';
import { Avatar } from '../../components/avatar/avatar';
import { Button, ButtonLink } from '../../components/button/button';
import { Notice } from '../../components/notice/notice';
import { describeError, pageTitle } from '../../lib/errors';
import { ROLE_NAMES, useChooseRole, useSignedInViewer, welcomeHref } from '../../lib/viewer';
import styles from './account-page.module.css';

const ROLE_SUMMARY: Record<Role, string> = {
  TENANT: 'you can reserve places and pay deposits.',
  LANDLORD: 'you can list places and see who has reserved them.',
};

const OTHER_ROLE: Record<Role, Role> = { TENANT: 'LANDLORD', LANDLORD: 'TENANT' };

export function AccountPage() {
  const viewer = useSignedInViewer();
  const chooseRole = useChooseRole();
  const signOut = useSignOutAndLeave();
  const [switched, setSwitched] = useState<Role | null>(null);
  const role = viewer.role;

  const switchTo = (next: Role) => {
    setSwitched(null);
    chooseRole.mutate(next, { onSuccess: () => setSwitched(next) });
  };

  return (
    <article className={styles.page}>
      <title>{pageTitle('Your account')}</title>
      <h1 className={styles.title}>Your account</h1>

      <section className={styles.profile} aria-label="Profile">
        <Avatar name={viewer.name} src={viewer.avatarUrl} size="lg" />
        <div className={styles.identity}>
          <p className={styles.name}>{viewer.name}</p>
          <p className={styles.email}>{viewer.email}</p>
          <p className={styles.source}>
            {viewer.isDemo
              ? 'A developer account from the local sign-in, not linked to Google.'
              : 'Signed in with Google. Your name and photo come from your Google account.'}
          </p>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="role-heading">
        <h2 id="role-heading">How you use the site</h2>
        {role ? (
          <>
            <p>
              You&rsquo;re using it as a <strong>{ROLE_NAMES[role].one}</strong>:{' '}
              {ROLE_SUMMARY[role]}
            </p>
            <div>
              <Button
                variant="secondary"
                pending={chooseRole.isPending}
                onClick={() => switchTo(OTHER_ROLE[role])}
              >
                {chooseRole.isPending
                  ? 'Switching…'
                  : `Switch to ${ROLE_NAMES[OTHER_ROLE[role]].one}`}
              </Button>
            </div>
            <p className={styles.hint}>
              Switching takes effect straight away, and nothing is lost: your bookings or listings
              are still here when you switch back.
            </p>
          </>
        ) : (
          <>
            <p>You haven&rsquo;t said yet whether you&rsquo;re renting or letting.</p>
            <div>
              <ButtonLink to={welcomeHref('/account')} variant="secondary">
                Choose now
              </ButtonLink>
            </div>
          </>
        )}
        <div role="status" className={styles.status}>
          {switched ? (
            <Notice tone="success">
              <p>Done. You&rsquo;re now using the site as a {ROLE_NAMES[switched].one}.</p>
            </Notice>
          ) : null}
        </div>
        {chooseRole.isError ? (
          <Notice tone="error" role="alert" title="Your role didn’t change">
            <p>{describeError(chooseRole.error)}</p>
          </Notice>
        ) : null}
      </section>

      <section className={styles.section} aria-labelledby="sign-out-heading">
        <h2 id="sign-out-heading">Sign out</h2>
        <p>Signs you out in this browser and takes you back to the search page.</p>
        <div>
          <Button variant="secondary" pending={signOut.isPending} onClick={() => signOut.mutate()}>
            {signOut.isPending ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
        {signOut.isError ? (
          <Notice tone="error" role="alert" title="You’re still signed in">
            <p>{describeError(signOut.error)}</p>
          </Notice>
        ) : null}
      </section>
    </article>
  );
}
