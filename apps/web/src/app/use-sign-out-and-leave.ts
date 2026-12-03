import { useMatches, useNavigate } from 'react-router';

import { useSignOut } from '../lib/viewer';
import { isSignedInOnly } from './route-handles';

/**
 * Signs out. On a page that needs a signed-in user, goes to the home page first, so the
 * page's guard doesn't bounce the user to the sign-in page they just chose to leave.
 * The mutation resolves to `true` when it navigated away.
 */
export function useSignOutAndLeave() {
  const navigate = useNavigate();
  const onSignedInOnlyPage = useMatches().some((match) => isSignedInOnly(match.handle));
  return useSignOut({
    beforeClear: async () => {
      if (!onSignedInOnlyPage) return false;
      // flushSync: the old page must be gone before the app forgets the user. A navigation
      // rendered as a transition would still be pending when the "signed out" update
      // re-renders the old page, and its guard would redirect to the sign-in page.
      await navigate('/', { flushSync: true });
      return true;
    },
  });
}
