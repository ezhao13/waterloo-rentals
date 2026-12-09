import { type FocusEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';

import { safeReturnTo } from '@wr/shared';

import { Avatar } from '../components/avatar/avatar';
import { Button } from '../components/button/button';
import { Skeleton } from '../components/skeleton/skeleton';
import { describeError } from '../lib/errors';
import {
  currentPath,
  firstName,
  ROLE_NAMES,
  signInHref,
  useViewer,
  type Viewer,
} from '../lib/viewer';
import styles from './account-area.module.css';
import { useSignOutAndLeave } from './use-sign-out-and-leave';

/** The header's right-hand corner: "Sign in", or the signed-in user's menu. */
export function AccountArea() {
  const location = useLocation();
  const { data: viewer, isPending } = useViewer();
  const signOut = useSignOutAndLeave();
  const [announcement, setAnnouncement] = useState('');

  // After signing out on a page that stays put, focus goes where the menu was.
  const signInLink = useRef<HTMLAnchorElement | null>(null);
  const focusSignInWhenShown = useRef(false);
  const setSignInLink = useCallback((node: HTMLAnchorElement | null) => {
    signInLink.current = node;
    if (node && focusSignInWhenShown.current) {
      focusSignInWhenShown.current = false;
      node.focus();
    }
  }, []);

  const onSignOut = () => {
    signOut.mutate(undefined, {
      onSuccess: (leftPage) => {
        setAnnouncement('You’re signed out.');
        if (leftPage) return; // The new page's heading takes focus.
        if (signInLink.current) signInLink.current.focus();
        else focusSignInWhenShown.current = true;
      },
    });
  };

  let content;
  if (isPending) {
    content = <Skeleton width="6rem" height="1.25rem" />;
  } else if (viewer) {
    content = (
      <AccountMenu
        // A new page starts with the menu closed.
        key={location.pathname}
        viewer={viewer}
        onOpen={() => signOut.reset()}
        onSignOut={onSignOut}
        signingOut={signOut.isPending}
        signOutError={signOut.error}
      />
    );
  } else {
    // On the sign-in page itself the link stays (the header shouldn't shift) and keeps the
    // page's return address, but not a past error.
    const onSignInPage = location.pathname === '/sign-in';
    const returnTo = onSignInPage
      ? safeReturnTo(new URLSearchParams(location.search).get('returnTo'))
      : currentPath(location);
    content = (
      <Link
        ref={setSignInLink}
        to={signInHref(returnTo)}
        aria-current={onSignInPage ? 'page' : undefined}
        className={styles.signIn}
      >
        Sign in
      </Link>
    );
  }

  return (
    <div className={styles.area}>
      {content}
      <p role="status" className="visually-hidden">
        {viewer ? '' : announcement}
      </p>
    </div>
  );
}

/**
 * Disclosure pattern (WAI-ARIA APG): a button that shows and hides a panel of links.
 * Escape closes it and returns focus to the button; so do a click outside it and
 * tabbing past it.
 */
function AccountMenu({
  viewer,
  onOpen,
  onSignOut,
  signingOut,
  signOutError,
}: {
  viewer: Viewer;
  onOpen: () => void;
  onSignOut: () => void;
  signingOut: boolean;
  signOutError: Error | null;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const focusWasInside = rootRef.current?.contains(document.activeElement) ?? false;
      setOpen(false);
      if (focusWasInside || document.activeElement === document.body) buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // Tabbing out closes the menu. Focus moving to nothing in particular (Safari doesn't
  // focus buttons on click) is left to the pointerdown listener.
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (open && next instanceof Node && !event.currentTarget.contains(next)) setOpen(false);
  };

  return (
    <div ref={rootRef} className={styles.menu} onBlur={onBlur}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls={panelId}
        // Starts with the visible name, so "click Priya" works for speech input.
        aria-label={`${firstName(viewer.name)}, account menu`}
        onClick={() => {
          if (!open) onOpen();
          setOpen(!open);
        }}
      >
        <Avatar name={viewer.name} src={viewer.avatarUrl} fallback="icon" />
        <span className={styles.toggleName}>{firstName(viewer.name)}</span>
        <svg className={styles.chevron} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>

      <div id={panelId} className={styles.panel} hidden={!open}>
        <div className={styles.identity}>
          <p className={styles.name}>{viewer.name}</p>
          <p className={styles.email}>{viewer.email}</p>
          <p className={styles.role}>
            {viewer.role
              ? `Using the site as a ${ROLE_NAMES[viewer.role].one}`
              : 'No role chosen yet'}
          </p>
        </div>
        <ul className={styles.links}>
          {viewer.role === 'LANDLORD' ? (
            <li>
              <NavLink to="/landlord" end className={styles.link}>
                Your listings
              </NavLink>
            </li>
          ) : null}
          {viewer.role ? (
            <li>
              <NavLink
                to={viewer.role === 'LANDLORD' ? '/landlord/bookings' : '/bookings'}
                className={styles.link}
              >
                {viewer.role === 'LANDLORD' ? 'Tenant bookings' : 'Your bookings'}
              </NavLink>
            </li>
          ) : null}
          <li>
            <NavLink to="/account" end className={styles.link}>
              Your account
            </NavLink>
          </li>
        </ul>
        <Button variant="secondary" pending={signingOut} onClick={onSignOut}>
          {signingOut ? 'Signing out…' : 'Sign out'}
        </Button>
        {signOutError ? (
          <p role="alert" className={styles.error}>
            Couldn&rsquo;t sign you out. {describeError(signOutError)}
          </p>
        ) : null}
      </div>
    </div>
  );
}
