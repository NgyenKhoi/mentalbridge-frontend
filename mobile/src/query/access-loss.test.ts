import { QueryClient } from '@tanstack/react-query'

import { ApiError } from '@/api/api-error'

import { revokeQueryAccess, withAccessLossClear } from './access-loss'

function createTestClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: Infinity,
      },
    },
  })
}

describe('access-loss query cache invalidation', () => {
  it('keeps cached data on network and 5xx errors', async () => {
    const client = createTestClient()
    const key = ['private', 'user-1'] as const
    const fn = jest
      .fn<Promise<string>, []>()
      .mockResolvedValueOnce('valid-data')
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(
        new ApiError({ code: 'DOWN', status: 503, message: 'down' }),
      )
    const queryFn = withAccessLossClear(() => fn())

    await client.fetchQuery({ queryKey: key, queryFn })
    expect(client.getQueryData(key)).toBe('valid-data')

    await expect(client.fetchQuery({ queryKey: key, queryFn })).rejects.toThrow(
      'offline',
    )
    expect(client.getQueryData(key)).toBe('valid-data')

    await expect(client.fetchQuery({ queryKey: key, queryFn })).rejects.toThrow(
      'down',
    )
    expect(client.getQueryData(key)).toBe('valid-data')
  })

  it.each([401, 403, 404])(
    'clears only the affected query cache on %i and keeps it cleared across follow-up transient errors',
    async (status) => {
      const client = createTestClient()
      const targetKey = ['private', 'user-1', 'target'] as const
      const siblingKey = ['private', 'user-1', 'sibling'] as const
      client.setQueryData(siblingKey, 'keep-me')

      const fn = jest
        .fn<Promise<string[]>, []>()
        .mockResolvedValueOnce(['secret'])
        .mockRejectedValueOnce(
          new ApiError({ code: 'DENIED', status, message: 'denied' }),
        )
        .mockRejectedValueOnce(new Error('offline'))
        .mockRejectedValueOnce(
          new ApiError({ code: 'SERVER', status: 500, message: 'err' }),
        )
        .mockResolvedValueOnce(['fresh'])
      const queryFn = withAccessLossClear(() => fn())

      await client.fetchQuery({ queryKey: targetKey, queryFn })
      expect(client.getQueryData(targetKey)).toEqual(['secret'])

      await expect(
        client.fetchQuery({ queryKey: targetKey, queryFn }),
      ).rejects.toThrow('denied')
      expect(client.getQueryData(targetKey)).toBeUndefined()
      expect(client.getQueryData(siblingKey)).toBe('keep-me')

      await expect(
        client.fetchQuery({ queryKey: targetKey, queryFn }),
      ).rejects.toThrow('offline')
      expect(client.getQueryData(targetKey)).toBeUndefined()

      await expect(
        client.fetchQuery({ queryKey: targetKey, queryFn }),
      ).rejects.toThrow('err')
      expect(client.getQueryData(targetKey)).toBeUndefined()

      await client.fetchQuery({ queryKey: targetKey, queryFn })
      expect(client.getQueryData(targetKey)).toEqual(['fresh'])
    },
  )

  it('prevents a stale late 403 from clearing newer successful data', async () => {
    const client = createTestClient()
    const key = ['private', 'race'] as const
    let rejectStale!: (error: unknown) => void
    const stalePromise = new Promise<string>((_resolve, reject) => {
      rejectStale = reject
    })
    const fn = jest
      .fn<Promise<string>, []>()
      .mockReturnValueOnce(stalePromise)
      .mockResolvedValueOnce('fresh-data')
    const queryFn = withAccessLossClear(() => fn())

    const first = client.fetchQuery({ queryKey: key, queryFn })
    await client.cancelQueries(
      { queryKey: key, exact: true },
      { revert: false },
    )
    await client.fetchQuery({ queryKey: key, queryFn })
    expect(client.getQueryData(key)).toBe('fresh-data')

    rejectStale(
      new ApiError({ code: 'FORBIDDEN', status: 403, message: 'old' }),
    )
    await first.catch(() => undefined)
    expect(client.getQueryData(key)).toBe('fresh-data')
  })

  it('prevents a late old response from restoring data revoked by revokeQueryAccess', async () => {
    const client = createTestClient()
    const key = ['private', 'late-resolve'] as const
    let resolveStale!: (value: string) => void
    const stalePromise = new Promise<string>((resolve) => {
      resolveStale = resolve
    })
    client.setQueryData(key, 'cached-secret')
    const queryFn = withAccessLossClear(() => stalePromise)

    const inFlight = client.fetchQuery({ queryKey: key, queryFn })
    await revokeQueryAccess(
      client,
      key,
      new ApiError({ code: 'FORBIDDEN', status: 403, message: 'revoked' }),
    )
    expect(client.getQueryData(key)).toBeUndefined()

    resolveStale('late-stale-secret')
    await inFlight.catch(() => undefined)
    expect(client.getQueryData(key)).toBeUndefined()
  })
})
