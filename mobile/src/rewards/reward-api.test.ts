import {
  create,
  type AxiosAdapter,
  type InternalAxiosRequestConfig,
} from 'axios'

import { mamAwardReadBus } from '@/mam/core/mam-celebrations'

import { createRewardApi } from './reward-api'
import { resourceBookmarkListSchema } from './reward-contract'
import { contentOwnerRoutes } from './reward-routes'
import {
  achievements,
  bingo,
  bookmark,
  resourceId,
  rewards,
} from './reward-test-fixtures'

describe('mobile owner reward transport', () => {
  it('reports a successful achievements read to Mầm and nothing on a failed one', async () => {
    const reads: unknown[] = []
    const stop = mamAwardReadBus.subscribe((read) => reads.push(read))
    const ok: AxiosAdapter = async (request) => ({
      config: request,
      data: achievements,
      headers: { etag: '"5"' },
      status: 200,
      statusText: 'OK',
    })
    await createRewardApi(create({ adapter: ok })).getAchievements('UTC')
    expect(reads).toHaveLength(2)
    expect(reads[0]).toMatchObject({
      scope: 'achievements:RESOURCE',
      available: true,
    })
    const bad: AxiosAdapter = async (request) =>
      Promise.reject(new Error('offline: ' + request.url))
    await expect(
      createRewardApi(create({ adapter: bad })).getAchievements('UTC'),
    ).rejects.toBeDefined()
    expect(reads).toHaveLength(2)
    stop()
  })
  it('uses approved owner endpoints, ETags and no local reward inputs', async () => {
    const requests: InternalAxiosRequestConfig[] = []
    const adapter: AxiosAdapter = async (request) => {
      requests.push(request)
      const url = request.url ?? ''
      const data = url.includes('achievements')
        ? achievements
        : url.includes('bookmarks')
          ? request.method === 'get'
            ? { items: [bookmark] }
            : bookmark
          : url.includes('bingo')
            ? url.includes('plan-sync')
              ? { ...bingo, unavailableActions: [] }
              : bingo
            : rewards
      return {
        config: request,
        data,
        headers:
          url.includes('achievements') || url.includes('bingo')
            ? { etag: '"5"' }
            : {},
        status: 200,
        statusText: 'OK',
      }
    }
    const api = createRewardApi(create({ adapter }))

    await api.getAchievements('Asia/Ho_Chi_Minh')
    await api.setAchievementVisibility('Asia/Ho_Chi_Minh', 'HIDDEN', '"5"')
    await api.getResourceRewards()
    await api.setResourceRewardVisibility('HIDDEN')
    await api.getBookmarks()
    await api.saveBookmark(resourceId)
    await api.deleteBookmark(resourceId)
    await api.getBingo('2026-11-02')
    await api.syncBingo('2026-11-02', 'Asia/Ho_Chi_Minh')
    await api.setBingoSelfConfirmation('2026-11-02', 1, true, '"5"')

    expect(requests.map(({ method, url }) => `${method}:${url}`)).toEqual([
      'get:/api/v1/achievements',
      'put:/api/v1/achievements/preference',
      'get:/api/v1/resource-rewards',
      'put:/api/v1/resource-rewards',
      'get:/api/v1/resource-bookmarks',
      `put:/api/v1/resource-bookmarks/${resourceId}`,
      `delete:/api/v1/resource-bookmarks/${resourceId}`,
      'get:/api/v1/resource-bingo/2026-11-02',
      'put:/api/v1/resource-bingo/2026-11-02/plan-sync',
      'put:/api/v1/resource-bingo/2026-11-02/items/1/self-confirmation',
    ])
    expect(contentOwnerRoutes.resourceBookmark.method).toBe('put')
    expect(contentOwnerRoutes.deleteResourceBookmark.method).toBe('delete')
    expect(contentOwnerRoutes.resourceBingoSelfConfirmation.path).toBe(
      '/api/v1/resource-bingo/{weekStart}/items/{position}/self-confirmation',
    )
    expect(requests[1]?.headers.get('If-Match')).toBe('"5"')
    expect(requests[9]?.headers.get('If-Match')).toBe('"5"')
    expect(JSON.parse(String(requests[3]?.data))).toEqual({
      visibilityState: 'HIDDEN',
    })
    expect(JSON.parse(String(requests[8]?.data))).toEqual({
      timeZone: 'Asia/Ho_Chi_Minh',
    })
    expect(JSON.parse(String(requests[9]?.data))).toEqual({
      selfConfirmed: true,
    })
    expect(JSON.stringify(requests)).not.toMatch(
      /clinical|adherence|scoreRule|threshold|rawJournal|emotionNote/i,
    )
  })

  it('fails closed when a versioned owner response omits its ETag', async () => {
    const adapter: AxiosAdapter = async (request) => ({
      config: request,
      data: achievements,
      headers: {},
      status: 200,
      statusText: 'OK',
    })
    await expect(
      createRewardApi(create({ adapter })).getAchievements('UTC'),
    ).rejects.toMatchObject({ code: 'CONTENT_MALFORMED_RESPONSE' })
  })

  it('rejects fake defaults and client-enriched reward fields', async () => {
    const adapter: AxiosAdapter = async (request) => ({
      config: request,
      data: { ...achievements, fakeDefaultAchievement: true },
      headers: { etag: '"2"' },
      status: 200,
      statusText: 'OK',
    })
    await expect(
      createRewardApi(create({ adapter })).getAchievements('UTC'),
    ).rejects.toBeDefined()
  })

  it('accepts the provider bookmark maximum and rejects overflow', () => {
    expect(
      resourceBookmarkListSchema.safeParse({
        items: Array.from({ length: 1000 }, () => bookmark),
      }).success,
    ).toBe(true)
    expect(
      resourceBookmarkListSchema.safeParse({
        items: Array.from({ length: 1001 }, () => bookmark),
      }).success,
    ).toBe(false)
  })
})
