/**
 * A full-page navigation away from the app (to Stripe Checkout). Its own module so tests can
 * replace it: jsdom's `window.location` can't be spied on.
 */
export function leaveFor(url: string): void {
  window.location.assign(url);
}
