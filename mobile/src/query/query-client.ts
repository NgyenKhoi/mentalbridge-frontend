import { QueryClient } from '@tanstack/react-query'

import { ApiError } from '@/api'

export function shouldRetryQuery(
  failureCount: number,
  error: unknown,
): boolean {
  if (error instanceof ApiError && error.status && error.status < 500) {
    return false
  }

  return failureCount < 2
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: shouldRetryQuery,
        // Offline requests fail as NETWORK_ERROR instead of pausing; 'always' turns reconnect refetch off unless set.
        networkMode: 'always',
        refetchOnReconnect: true,
      },
      mutations: {
        retry: false,
        // A paused write would lock the screen and replay later without a user action.
        networkMode: 'always',
      },
    },
  })
}
