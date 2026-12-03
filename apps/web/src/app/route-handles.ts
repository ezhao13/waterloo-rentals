/** Data attached to routes through `handle`, read back with `useMatches()`. */
export interface RouteHandle {
  /** The page needs a signed-in user (it sits under <RequireViewer>). */
  signedInOnly?: boolean;
}

export const SIGNED_IN_ONLY: RouteHandle = { signedInOnly: true };

export function isSignedInOnly(handle: unknown): boolean {
  return (
    typeof handle === 'object' && handle !== null && (handle as RouteHandle).signedInOnly === true
  );
}
