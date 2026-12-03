import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { createContext, useContext } from 'react';
import { type Location } from 'react-router';

import { type DevLoginInput, type Role, safeReturnTo } from '@wr/shared';

import { graphql } from '../gql';
import { type ViewerFieldsFragment } from '../gql/graphql';
import { devLogin } from './dev-login';
import { ApiError, execute } from './graphql';

graphql(`
  fragment ViewerFields on Viewer {
    id
    name
    email
    avatarUrl
    role
    isDemo
  }
`);

const ViewerDocument = graphql(`
  query Viewer {
    me {
      ...ViewerFields
    }
  }
`);

const ChooseRoleDocument = graphql(`
  mutation ChooseRole($role: Role!) {
    chooseRole(role: $role) {
      ...ViewerFields
    }
  }
`);

const SignOutDocument = graphql(`
  mutation SignOut {
    signOut
  }
`);

export type Viewer = ViewerFieldsFragment;

export const VIEWER_KEY = ['viewer'] as const;

const viewerQuery = queryOptions({
  queryKey: VIEWER_KEY,
  queryFn: async ({ signal }): Promise<Viewer | null> =>
    (await execute(ViewerDocument, undefined, { signal })).me ?? null,
  staleTime: 5 * 60_000,
});

/** The signed-in user (null when signed out). One cached request serves the whole app. */
export function useViewer() {
  return useQuery(viewerQuery);
}

/** Everything else in the cache may depend on who is signed in (e.g. "your listing"). */
const notViewer = (query: { queryKey: readonly unknown[] }) => query.queryKey[0] !== VIEWER_KEY[0];

/**
 * After a different person (or nobody) is signed in on this tab: drop what was loaded for
 * the last one, so it can't flash up for the next, and reload what is on screen.
 */
function forgetPreviousViewer(queryClient: QueryClient): void {
  queryClient.removeQueries({ predicate: notViewer, type: 'inactive' });
  void queryClient.invalidateQueries({ predicate: notViewer });
}

export function useChooseRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (role: Role) => (await execute(ChooseRoleDocument, { role })).chooseRole,
    onSuccess: (viewer) => {
      queryClient.setQueryData(VIEWER_KEY, viewer);
      void queryClient.invalidateQueries({ predicate: notViewer });
    },
  });
}

/**
 * Ends the session. `beforeClear` runs once the server has signed the user out but before
 * the app forgets them: the moment to leave a signed-in-only page, whose guard would
 * otherwise send them to the sign-in page. Resolves to what `beforeClear` returned.
 */
export function useSignOut<T = void>({ beforeClear }: { beforeClear?: () => Promise<T> } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<T | undefined> => {
      try {
        await execute(SignOutDocument);
      } catch (error) {
        // The session had already ended: the outcome the user wanted.
        if (!(error instanceof ApiError && error.code === 'UNAUTHENTICATED')) throw error;
      }
      return beforeClear?.();
    },
    onSuccess: () => {
      queryClient.setQueryData(VIEWER_KEY, null);
      forgetPreviousViewer(queryClient);
    },
  });
}

/**
 * Developer sign-in (local and test servers only). Resolves to the server's choice of
 * where to go next, once the new viewer is in the cache.
 */
export function useDevLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: DevLoginInput) => {
      const redirectTo = await devLogin(input);
      forgetPreviousViewer(queryClient);
      await queryClient.fetchQuery({ ...viewerQuery, staleTime: 0 });
      return redirectTo;
    },
  });
}

/** Provided by <RequireViewer>, so guarded pages get a non-null viewer without re-checking. */
export const SignedInViewerContext = createContext<Viewer | null>(null);

export function useSignedInViewer(): Viewer {
  const viewer = useContext(SignedInViewerContext);
  if (!viewer) throw new Error('useSignedInViewer() needs a <RequireViewer> above it.');
  return viewer;
}

/** Current address as a same-site path, for coming back after sign-in. */
export function currentPath(location: Pick<Location, 'pathname' | 'search' | 'hash'>): string {
  return safeReturnTo(`${location.pathname}${location.search}${location.hash}`);
}

function withReturnTo(path: string, returnTo: string): string {
  return returnTo === '/' ? path : `${path}?${new URLSearchParams({ returnTo }).toString()}`;
}

export function signInHref(returnTo: string): string {
  return withReturnTo('/sign-in', returnTo);
}

export function welcomeHref(returnTo: string): string {
  return withReturnTo('/welcome', returnTo);
}

/** Where a signed-in user goes next: back to `returnTo`, by way of the role question if unanswered. */
export function afterSignIn(viewer: Pick<Viewer, 'role'>, returnTo: string): string {
  return viewer.role ? returnTo : welcomeHref(returnTo);
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

export const ROLE_NAMES: Record<Role, { one: string; many: string }> = {
  TENANT: { one: 'tenant', many: 'tenants' },
  LANDLORD: { one: 'landlord', many: 'landlords' },
};
