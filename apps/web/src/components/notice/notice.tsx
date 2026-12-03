import { type ReactNode } from 'react';

import { cx } from '../../lib/cx';
import styles from './notice.module.css';

/**
 * A short message set off from the page by a coloured rule: brick for problems,
 * river for success, ink for neutral information. Pass `role="alert"` for
 * something the user needs to hear now, `role="status"` for a quiet update.
 */
export function Notice({
  tone = 'info',
  title,
  children,
  role,
  className,
}: {
  tone?: 'info' | 'error' | 'success';
  title?: string;
  children?: ReactNode;
  role?: 'alert' | 'status';
  className?: string;
}) {
  return (
    <div role={role} className={cx(styles.notice, styles[tone], className)}>
      {title ? <p className={styles.title}>{title}</p> : null}
      {children ? <div className={styles.body}>{children}</div> : null}
    </div>
  );
}
