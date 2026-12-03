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
}: {
  name: string;
  src: string | null;
  size?: 'sm' | 'lg';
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
      {initials(name)}
    </span>
  );
}
