import { type RefObject, useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

/**
 * After client-side navigation, move focus to the new page's heading so keyboard and screen
 * reader users start at the new content instead of wherever the old page left them.
 * The first page load and query-string changes (filters, pagination) leave focus alone.
 */
/** How long to wait for a loading page's heading before leaving focus on <main>. */
const HEADING_WAIT_MS = 10_000;

function focusQuietly(target: HTMLElement): void {
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}

export function useFocusOnNavigate(mainRef: RefObject<HTMLElement | null>): void {
  const { pathname } = useLocation();
  // Compare paths rather than counting renders: StrictMode runs effects twice on mount.
  const focusedFor = useRef(pathname);

  useEffect(() => {
    if (focusedFor.current === pathname) return;
    focusedFor.current = pathname;
    const main = mainRef.current;
    if (!main) return;

    const heading = main.querySelector<HTMLElement>('h1');
    if (heading) {
      focusQuietly(heading);
      return;
    }
    // Still loading (a lazy page's code, or its data behind a skeleton): hold focus on <main>
    // and hand it to the heading when that appears, unless the user has moved on meanwhile.
    focusQuietly(main);
    const observer = new MutationObserver(() => {
      const late = main.querySelector<HTMLElement>('h1');
      if (!late) return;
      observer.disconnect();
      if (document.activeElement === main) focusQuietly(late);
    });
    observer.observe(main, { childList: true, subtree: true });
    const giveUp = setTimeout(() => observer.disconnect(), HEADING_WAIT_MS);
    return () => {
      observer.disconnect();
      clearTimeout(giveUp);
    };
  }, [pathname, mainRef]);
}
