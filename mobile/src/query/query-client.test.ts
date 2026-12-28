import { MutationObserver, onlineManager } from '@tanstack/react-query'

import { ApiError } from '@/api'

import { createQueryClient, shouldRetryQuery } from './query-client'

describe('mobile query client', () => {
  it('does not retry client failures and bounds transient retries', () => {
    expect(
      shouldRetryQuery(
        0,
        new ApiError({
          code: 'UNAUTHORIZED',
          message: 'Unauthorized',
          status: 401,
        }),
      ),
    ).toBe(false)
    expect(shouldRetryQuery(0, new Error('network'))).toBe(true)
    expect(shouldRetryQuery(2, new Error('network'))).toBe(false)
  })

  it('never retries mutations automatically', () => {
    const client = createQueryClient()

    expect(client.getDefaultOptions().mutations?.retry).toBe(false)
    expect(client.getDefaultOptions().queries?.staleTime).toBe(30_000)
  })

  it('fails offline work at once so the screen can show an error, and never replays a write on reconnect', async () => {
    const client = createQueryClient()
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
    onlineManager.setOnline(false)
    try {
      const mutationFn = jest.fn().mockRejectedValue(new Error('offline'))
      const queryFn = jest.fn().mockRejectedValue(new Error('offline'))
      void new MutationObserver(client, { mutationFn })
        .mutate(undefined)
        .catch(() => undefined)
      void client
        .fetchQuery({ queryKey: ['offline'], queryFn, retry: false })
        .catch(() => undefined)
      await settle()
      expect(mutationFn).toHaveBeenCalledTimes(1)
      expect(queryFn).toHaveBeenCalledTimes(1)
      expect(client.getMutationCache().getAll()[0]?.state).toMatchObject({
        status: 'error',
        isPaused: false,
      })
      onlineManager.setOnline(true)
      await settle()
      expect(mutationFn).toHaveBeenCalledTimes(1)
      expect(client.getDefaultOptions().queries?.refetchOnReconnect).toBe(true)
    } finally {
      onlineManager.setOnline(true)
      client.clear()
    }
  })
})
