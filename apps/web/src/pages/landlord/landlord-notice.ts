/**
 * A one-line message carried to the dashboard in router location state after the editor saves
 * ("Saved “…” as a draft."). The dashboard shows it once and then drops it from history.
 */
export interface LandlordNoticeState {
  landlordNotice: string;
}

export function landlordNotice(message: string): LandlordNoticeState {
  return { landlordNotice: message };
}

/** The message in a location's state, if there is one (state can be anything). */
export function readLandlordNotice(state: unknown): string | null {
  if (typeof state !== 'object' || state === null || !('landlordNotice' in state)) return null;
  const message = state.landlordNotice;
  return typeof message === 'string' && message !== '' ? message : null;
}
