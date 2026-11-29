import { Link } from 'react-router';

import styles from './wordmark.module.css';

/** The site name with its mark: a two-room floor plan, entrance door swung open. */
export function Wordmark() {
  return (
    <Link to="/" className={styles.wordmark}>
      <svg className={styles.mark} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <rect width="32" height="32" rx="3" fill="var(--brick)" />
        <g fill="none" stroke="var(--paper)">
          <path d="M13 25H7V7h18v18h-6M17 7v9h8" strokeWidth="2.4" />
          <path d="M19 25v-6" strokeWidth="1.4" />
          <path d="M19 19a6 6 0 0 0-6 6" strokeWidth="1.2" />
        </g>
      </svg>
      <span>Waterloo Rentals</span>
    </Link>
  );
}
