import type { Query, QueryClient, QueryKey } from '@tanstack/react-query'

import { ApiError, isAccessLost } from '@/api/api-error'

type CachedQuery = Query<unknown, Error, unknown, QueryKey>
type AccessLossContext = Readonly<{
  client: QueryClient
  queryKey: QueryKey
}>

const latestFetch = new WeakMap<CachedQuery, number>()
let nextFetchId = 0

function clearQueryState(query: CachedQuery, error: unknown): void {
  query.setState({
    data: undefined,
    dataUpdatedAt: 0,
    fetchMeta: null,
    status: 'error',
    error: error instanceof Error ? error : new Error('Access lost'),
  })
}

export function isAuthAccessLost(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.status === 401 || error.status === 403)
  )
}

/**
 * Cancels any in-flight fetch for the exact query key without reverting to
 * prior cached data, then clears the cached data so a subsequent transient
 * failure cannot resurface revoked private data.
 */
export async function revokeQueryAccess(
  client: QueryClient,
  queryKey: QueryKey,
  error: unknown,
): Promise<void> {
  const query = client.getQueryCache().find({ queryKey, exact: true })
  if (!query) return
  latestFetch.set(query, ++nextFetchId)
  await client.cancelQueries({ queryKey, exact: true }, { revert: false })
  clearQueryState(query, error)
}

/**
 * Runs a query fetcher and clears the exact query's cached data and pagination
 * error metadata if it fails with an authoritative access-loss error
 * (401/403/404 by default). Transient failures leave valid cached data intact,
 * and stale/cancelled fetches cannot clear newer data.
 */
export async function runWithAccessLossClear<TData>(
  context: AccessLossContext,
  fetchFn: () => Promise<TData>,
  shouldClear: (error: unknown) => boolean = isAccessLost,
): Promise<TData> {
  const query = context.client
    .getQueryCache()
    .find({ queryKey: context.queryKey, exact: true })
  const token = ++nextFetchId
  if (query) latestFetch.set(query, token)
  try {
    return await fetchFn()
  } catch (error) {
    if (shouldClear(error) && query && latestFetch.get(query) === token) {
      clearQueryState(query, error)
    }
    throw error
  }
}

/**
 * Wraps a parameterless TanStack Query `queryFn` with `runWithAccessLossClear`.
 */
export function withAccessLossClear<TData>(
  queryFn: () => Promise<TData>,
  shouldClear: (error: unknown) => boolean = isAccessLost,
): (context: AccessLossContext) => Promise<TData> {
  return (context) => runWithAccessLossClear(context, queryFn, shouldClear)
}
