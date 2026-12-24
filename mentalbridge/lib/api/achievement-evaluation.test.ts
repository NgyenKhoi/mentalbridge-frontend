import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  NOTIFICATIONS_RELOAD_EVENT,
  requestAchievementEvaluation,
} from './achievement-evaluation'

describe('requestAchievementEvaluation', () => {
  const fetchMock = vi.fn()
  const reload = vi.fn()
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

  beforeEach(() => {
    fetchMock.mockReset()
    reload.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    window.addEventListener(NOTIFICATIONS_RELOAD_EVENT, reload)
  })
  afterEach(async () => {
    await settle()
    window.removeEventListener(NOTIFICATIONS_RELOAD_EVENT, reload)
    vi.unstubAllGlobals()
  })

  it('posts at once and reloads when something was earned', async () => {
    fetchMock.mockResolvedValue(Response.json({ notified: 1 }))
    requestAchievementEvaluation()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/achievements/evaluations',
      expect.objectContaining({ method: 'POST' }),
    )
    await settle()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('collapses a burst into the running call plus one follow-up', async () => {
    fetchMock.mockImplementation(async () => Response.json({ notified: 0 }))
    requestAchievementEvaluation()
    requestAchievementEvaluation()
    requestAchievementEvaluation()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await settle()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await settle()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('stays quiet when nothing new was earned or the call fails', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ notified: 0 }))
    requestAchievementEvaluation()
    await settle()
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    requestAchievementEvaluation()
    await settle()
    fetchMock.mockResolvedValueOnce(new Response('x', { status: 500 }))
    requestAchievementEvaluation()
    await settle()
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(reload).not.toHaveBeenCalled()
  })
})
