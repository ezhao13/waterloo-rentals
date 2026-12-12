import { describe, expect, it, vi } from 'vitest';

import {
  reloadOnStaleBuild,
  STALE_BUILD_RELOAD_KEY,
  STALE_BUILD_RELOAD_WINDOW_MS,
} from './stale-build-reload';

function setup(start = 1_000_000) {
  const target = new EventTarget();
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
  const reload = vi.fn();
  let time = start;
  reloadOnStaleBuild({ target, storage: () => storage, reload, now: () => time });
  const fail = () => {
    const event = new Event('vite:preloadError', { cancelable: true });
    target.dispatchEvent(event);
    return event;
  };
  return { fail, reload, values, advance: (ms: number) => (time += ms) };
}

describe('reload after a deploy replaces the code-split files', () => {
  it('reloads instead of letting the failed download reach the error page', () => {
    const { fail, reload, values } = setup();

    expect(fail().defaultPrevented).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
    expect(values.get(STALE_BUILD_RELOAD_KEY)).toBe('1000000');
  });

  it('shows the error page when a reload just happened, so it never loops', () => {
    const { fail, reload, advance } = setup();
    fail();
    advance(STALE_BUILD_RELOAD_WINDOW_MS - 1);

    expect(fail().defaultPrevented).toBe(false);
    expect(reload).toHaveBeenCalledOnce();

    advance(1);
    expect(fail().defaultPrevented).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('leaves the error to the page when storage is unavailable', () => {
    const target = new EventTarget();
    const reload = vi.fn();
    const storage = () => {
      throw new Error('SecurityError');
    };
    reloadOnStaleBuild({ target, storage, reload, now: () => 0 });
    const event = new Event('vite:preloadError', { cancelable: true });
    target.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
