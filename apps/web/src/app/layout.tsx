import { useRef } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router';

import { Wordmark } from '../components/wordmark/wordmark';
import { AccountArea } from './account-area';
import styles from './layout.module.css';
import { useFocusOnNavigate } from './use-focus-on-navigate';

const NAV_ITEMS = [
  { to: '/', label: 'Search', end: true },
  { to: '/about', label: 'About this demo', end: false },
] as const;

export function Layout() {
  const mainRef = useRef<HTMLElement>(null);
  useFocusOnNavigate(mainRef);

  return (
    <div className={styles.shell}>
      <a className={styles.skipLink} href="#main">
        Skip to content
      </a>

      <aside className={styles.banner} aria-label="Demo notice">
        <p className={styles.bannerInner}>
          <strong>Demo site.</strong> Listings and landlords are fictional, and payments run in
          Stripe test mode.{' '}
          <Link to="/about" className={styles.bannerLink}>
            How the demo works
          </Link>
        </p>
      </aside>

      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.brand}>
            <Wordmark />
          </div>
          <nav aria-label="Main" className={styles.nav}>
            <ul className={styles.navList}>
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end} className={styles.navLink}>
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className={styles.account}>
            <AccountArea />
          </div>
        </div>
      </header>

      <main id="main" ref={mainRef} tabIndex={-1} className={styles.main}>
        <Outlet />
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <p className={styles.footerName}>Waterloo Rentals</p>
          <p className={styles.footerNote}>
            A portfolio demo, not a rental service. Every listing, landlord and price is invented;
            neighbourhood names and campus locations are real. No real money changes hands.
          </p>
          <nav aria-label="Footer">
            <ul className={styles.footerLinks}>
              <li>
                <Link to="/about">About this demo</Link>
              </li>
              <li>
                <Link to="/about#test-cards">Stripe test cards</Link>
              </li>
            </ul>
          </nav>
        </div>
      </footer>

      <ScrollRestoration />
    </div>
  );
}
