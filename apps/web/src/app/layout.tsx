import { useRef } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router';

import { Wordmark } from '../components/wordmark/wordmark';
import { AccountArea } from './account-area';
import styles from './layout.module.css';
import { useFocusOnNavigate } from './use-focus-on-navigate';

const NAV_ITEMS = [
  { to: '/', label: 'Search', end: true },
  { to: '/about', label: 'About', end: false },
] as const;

export function Layout() {
  const mainRef = useRef<HTMLElement>(null);
  useFocusOnNavigate(mainRef);

  return (
    <div className={styles.shell}>
      <a className={styles.skipLink} href="#main">
        Skip to content
      </a>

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
            Rooms, apartments and houses to rent near the University of Waterloo and Laurier, for
            terms of four, eight or twelve months.
          </p>
          <nav aria-label="Footer">
            <ul className={styles.footerLinks}>
              <li>
                <Link to="/about">About</Link>
              </li>
              <li>
                <Link to="/about#reserving">How reserving works</Link>
              </li>
              <li>
                <Link to="/privacy">Privacy</Link>
              </li>
            </ul>
          </nav>
        </div>
      </footer>

      <ScrollRestoration />
    </div>
  );
}
