import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

import { ApiError } from './graphql';
import { VIEWER_KEY } from './viewer';

export function createQueryClient(): QueryClient {
  // A request refused for want of a session (it expired, or the user signed out in another
  // tab) means the cached viewer is out of date: refetch it, so the header and the route
  // guards catch up instead of showing a signed-in page that can no longer load anything.
  const onError = (error: unknown) => {
    if (error instanceof ApiError && error.code === 'UNAUTHENTICATED') {
      void queryClient.invalidateQueries({ queryKey: VIEWER_KEY });
    }
  };

  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.queryKey[0] !== VIEWER_KEY[0]) onError(error);
      },
    }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Retry only failures that may succeed unchanged (network, 5xx).
        retry: (failures, error) => error instanceof ApiError && error.transient && failures < 2,
      },
      mutations: { retry: false },
    },
  });
  return queryClient;
}
