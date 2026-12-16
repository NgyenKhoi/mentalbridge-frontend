import {
  create,
  type AxiosAdapter,
  type InternalAxiosRequestConfig,
} from 'axios'

import {
  createResourceHubApi,
  type PlanResourceActions,
} from './resource-hub-api'

const resourceId = '11111111-1111-4111-8111-111111111111'
const plan = {
  planState: 'ACTIVE',
  supportPlanId: '44444444-4444-4444-8444-444444444444',
  supportPlanVersion: 3,
  targetDomains: ['ANXIETY_SYMPTOMS'],
  activatedAt: '2026-10-01T00:00:00Z',
  currentDay: 4,
  localDate: '2026-10-07',
  actions: [
    {
      actionId: 'a',
      title: 'Thở chậm',
      resource: { resourceId, resourceVersion: '4' },
      schedule: null,
      today: null,
    },
    {
      actionId: 'b',
      title: 'Thở chậm lần hai',
      resource: { resourceId, resourceVersion: '4' },
      schedule: null,
      today: null,
    },
  ],
}

function apiWith(respond: (request: InternalAxiosRequestConfig) => unknown) {
  const requests: InternalAxiosRequestConfig[] = []
  const adapter: AxiosAdapter = async (request) => {
    requests.push(request)
    return {
      config: request,
      data: respond(request),
      headers: {},
      status: 200,
      statusText: 'OK',
    }
  }
  return { requests, api: createResourceHubApi(create({ adapter })) }
}

describe('resource hub API', () => {
  it('reads Care plan actions for the local date', async () => {
    const { api, requests } = apiWith(() => plan)
    await expect(api.getPlanActions('2026-10-07')).resolves.toMatchObject({
      planState: 'ACTIVE',
    })
    expect(requests[0]?.url).toBe(
      '/api/v2/support-plans/current/resource-actions',
    )
    expect(requests[0]?.params).toEqual({ localDate: '2026-10-07' })
  })

  it('rejects a plan answer for another date', async () => {
    const { api } = apiWith(() => ({ ...plan, localDate: '2026-10-06' }))
    await expect(api.getPlanActions('2026-10-07')).rejects.toThrow()
  })

  it('materializes the journey from the plan like the web BFF', async () => {
    const { api, requests } = apiWith((request) =>
      request.method === 'put'
        ? {
            localDate: '2026-10-07',
            progress: { dailyCompleted: 1, practiceStreakDays: 2 },
          }
        : plan,
    )
    const journey = await api.getJourney('2026-10-07', 'Asia/Ho_Chi_Minh')
    expect(journey.progress.practiceStreakDays).toBe(2)
    const put = requests.find((request) => request.method === 'put')!
    expect(put.url).toBe('/api/v1/resource-journeys/2026-10-07')
    expect(JSON.parse(put.data as string)).toEqual({
      timeZone: 'Asia/Ho_Chi_Minh',
      supportPlan: {
        supportPlanId: plan.supportPlanId,
        version: 3,
        status: 'ACTIVE',
        activatedAt: plan.activatedAt,
        currentDay: 4,
        domains: ['ANXIETY_SYMPTOMS'],
        selectedResourceIds: [resourceId],
      },
    })
  })

  it('answers 409 without an ACTIVE plan and makes no journey call', async () => {
    const { api, requests } = apiWith(() => ({ ...plan, planState: 'PAUSED' }))
    await expect(
      api.getJourney('2026-10-07', 'Asia/Ho_Chi_Minh'),
    ).rejects.toMatchObject({
      status: 409,
      code: 'ACTIVE_SUPPORT_PLAN_REQUIRED',
    })
    expect(requests.some((request) => request.method === 'put')).toBe(false)
  })

  it('reuses a plan it already has', async () => {
    const { api, requests } = apiWith(() => ({
      localDate: '2026-10-07',
      progress: { dailyCompleted: 0, practiceStreakDays: 0 },
    }))
    await api.getJourney(
      '2026-10-07',
      'Asia/Ho_Chi_Minh',
      plan as PlanResourceActions,
    )
    expect(requests.map((request) => request.method)).toEqual(['put'])
  })
})
