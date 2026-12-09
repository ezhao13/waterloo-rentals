import { useState } from 'react';

import { cx } from '../../lib/cx';
import styles from './avatar.module.css';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return `${first}${last}`.toUpperCase() || '?';
}

/**
 * Profile picture, or the person's initials when there is none (or it fails to
 * load). Decorative: the name is always written next to it.
 */
export function Avatar({
  name,
  src,
  size = 'sm',
  fallback = 'initials',
}: {
  name: string;
  src: string | null;
  size?: 'sm' | 'lg';
  fallback?: 'initials' | 'icon';
}) {
  const [failed, setFailed] = useState(false);
  const className = cx(styles.avatar, size === 'lg' && styles.large);
  if (src && !failed) {
    return (
      <img
        className={className}
        src={src}
        alt=""
        // Google's image host refuses some requests that carry a Referer.
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span className={cx(className, styles.initials)} aria-hidden="true">
      {fallback === 'initials' ? (
        initials(name)
      ) : (
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          focusable="false"
        >
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </svg>
      )}
    </span>
  );
}
