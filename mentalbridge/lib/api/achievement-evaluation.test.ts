import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  NOTIFICATIONS_RELOAD_EVENT,
  requestAchievementEvaluation,
} from './achievement-evaluation'

describe('requestAchievementEvaluation', () => {
  const fetchMock = vi.fn()
  const reload = vi.fn()

  beforeEach(() => {
    vi.useFakeTimers()
    fetchMock.mockReset()
    reload.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    window.addEventListener(NOTIFICATIONS_RELOAD_EVENT, reload)
  })
  afterEach(() => {
    window.removeEventListener(NOTIFICATIONS_RELOAD_EVENT, reload)
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('collapses a burst into one POST and reloads when something was earned', async () => {
    fetchMock.mockResolvedValue(Response.json({ notified: 1 }))
    requestAchievementEvaluation()
    requestAchievementEvaluation()
    requestAchievementEvaluation()
    expect(fetchMock).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(700)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/achievements/evaluations',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('stays quiet when nothing new was earned or the call fails', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ notified: 0 }))
    requestAchievementEvaluation()
    await vi.advanceTimersByTimeAsync(700)
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    requestAchievementEvaluation()
    await vi.advanceTimersByTimeAsync(700)
    fetchMock.mockResolvedValueOnce(new Response('x', { status: 500 }))
    requestAchievementEvaluation()
    await vi.advanceTimersByTimeAsync(700)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(reload).not.toHaveBeenCalled()
  })
})
