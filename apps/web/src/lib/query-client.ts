import { QueryClient } from '@tanstack/react-query';

import { ApiError } from './graphql';

export function createQueryClient(): QueryClient {
  return new QueryClient({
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
}
