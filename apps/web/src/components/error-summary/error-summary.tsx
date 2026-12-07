import { type MouseEvent, useEffect, useId, useRef } from 'react';

import styles from './error-summary.module.css';

export interface ErrorSummaryItem {
  message: string;
  /** Id of the field the message is about; the item links to it. Omit for form-wide problems. */
  target?: string;
}

const CONTROLS = 'input, select, textarea';

/**
 * Goes to a field: its control (the checked radio in a group, else the first) gets focus, and
 * the whole field, label included, is scrolled into view.
 */
function goTo(target: string): void {
  const element = document.getElementById(target);
  if (!element) return;
  const control = element.matches(CONTROLS)
    ? element
    : (element.querySelector<HTMLElement>('input:checked') ??
      element.querySelector<HTMLElement>(CONTROLS) ??
      element);
  const field = element.closest('[data-field]') ?? element;
  // jsdom (tests) has no scrollIntoView.
  field.scrollIntoView?.({ block: 'center' });
  control.focus({ preventScroll: true });
}

/**
 * The list of problems at the top of a form after a failed submit (GOV.UK pattern): announced,
 * focused, and each problem a link to its field. It takes focus again whenever `focusKey`
 * changes, i.e. on every failed attempt.
 */
export function ErrorSummary({
  title = 'There’s a problem',
  items,
  focusKey,
}: {
  title?: string;
  items: readonly ErrorSummaryItem[];
  focusKey: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const headingId = useId();

  useEffect(() => {
    ref.current?.focus();
  }, [focusKey]);

  const onFollow = (event: MouseEvent<HTMLAnchorElement>, target: string) => {
    event.preventDefault();
    goTo(target);
  };

  return (
    <div
      ref={ref}
      role="alert"
      aria-labelledby={headingId}
      tabIndex={-1}
      className={styles.summary}
    >
      <h2 id={headingId} className={styles.title}>
        {title}
      </h2>
      <ul className={styles.list}>
        {items.map((item, index) => (
          <li key={`${item.target ?? ''}:${index}`}>
            {item.target ? (
              <a
                href={`#${item.target}`}
                className={styles.link}
                onClick={(event) => onFollow(event, item.target ?? '')}
              >
                {item.message}
              </a>
            ) : (
              item.message
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
