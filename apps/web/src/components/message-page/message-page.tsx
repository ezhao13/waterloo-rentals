import { type ReactNode } from 'react';

import { pageTitle } from '../../lib/errors';
import styles from './message-page.module.css';

/**
 * A page that is only a message: not found, an error, a page you can't use. One heading,
 * a sentence or two saying why, and the way out.
 */
export function MessagePage({
  title,
  kicker,
  heading,
  children,
  action,
  alert = false,
}: {
  /** Document title (the site name is appended). */
  title: string;
  /** Small label above the heading, e.g. "404". */
  kicker?: ReactNode;
  heading: ReactNode;
  children: ReactNode;
  action?: ReactNode;
  /** Announce the explanation as soon as it appears (for errors). */
  alert?: boolean;
}) {
  return (
    <section className={styles.page}>
      <title>{pageTitle(title)}</title>
      {kicker ? <p className={styles.kicker}>{kicker}</p> : null}
      <h1 className={styles.heading}>{heading}</h1>
      <div className={styles.body} role={alert ? 'alert' : undefined}>
        {children}
      </div>
      {action}
    </section>
  );
}
