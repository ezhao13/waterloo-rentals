/**
 * Each deploy replaces the code-split files, so a tab opened before a deploy can't download a
 * lazy page (the landlord pages) afterwards and would show the error page. Vite announces that
 * failure as `vite:preloadError`; reloading picks up the new build at the same address.
 *
 * At most one reload per window of time, so a failure that isn't a deploy (the network is down)
 * falls through to the route's error page instead of reloading forever.
 */
export const STALE_BUILD_RELOAD_KEY = 'wr-stale-build-reload-at';
export const STALE_BUILD_RELOAD_WINDOW_MS = 10_000;

interface Deps {
  target: Pick<EventTarget, 'addEventListener'>;
  /** Read lazily: in some browsers merely touching blocked storage throws. */
  storage: () => Pick<Storage, 'getItem' | 'setItem'>;
  reload: () => void;
  now: () => number;
}

export function reloadOnStaleBuild({ target, storage, reload, now }: Deps) {
  target.addEventListener('vite:preloadError', (event) => {
    try {
      const store = storage();
      const last = Number(store.getItem(STALE_BUILD_RELOAD_KEY) ?? 0);
      if (now() - last < STALE_BUILD_RELOAD_WINDOW_MS) return;
      store.setItem(STALE_BUILD_RELOAD_KEY, String(now()));
    } catch {
      // Storage unavailable: without a guard, let the error page handle it.
      return;
    }
    event.preventDefault();
    reload();
  });
}
