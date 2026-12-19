import type { AxiosInstance } from 'axios'

import { readMamJournalReply, readMamTrajectory } from './mam-data'

const client = (get: jest.Mock, post: jest.Mock = jest.fn()) =>
  ({ get, post }) as unknown as AxiosInstance

const day = (offset: number, level: number | null) => {
  const date = new Date(Date.UTC(2026, 10, 6 + offset))
  return {
    localDate: date.toISOString().slice(0, 10),
    assessments: 0,
    journals: 0,
    emotions: level === null ? 0 : 1,
    emotionLevel: level,
    supportCompleted: 0,
    supportSkipped: 0,
    appointments: 0,
    total: level === null ? 0 : 1,
  }
}
const dashboard = () => {
  const daily = Array.from({ length: 30 }, (_, i) => day(i, i % 2 ? 2 : 4))
  const last = daily.at(-1)!
  return {
    asOfLocalDate: last.localDate,
    startLocalDate: daily[0]!.localDate,
    timezone: 'Asia/Ho_Chi_Minh',
    summary: {
      totalActivities: 30,
      activeDays: 30,
      assessmentSubmissions: 0,
      journalEntries: 0,
      journalActiveDays: 0,
      emotionCheckIns: 30,
      emotionActiveDays: 30,
      supportCompleted: 0,
      supportSkipped: 0,
      appointmentEvents: 0,
      currentEmotionStreak: 30,
      latestAssessmentInstrument: null,
      latestAssessmentSubmittedAt: null,
    },
    daily,
    sources: {
      assessments: 'empty',
      journals: 'empty',
      emotions: 'available',
      supportPlans: 'empty',
      appointments: 'empty',
    },
    partial: false,
    bounded: {
      windowDays: 30,
      assessmentLimit: 20,
      journalLimit: 20,
      emotionLimit: 30,
      appointmentLimit: 20,
    },
  }
}

describe('the trajectory read', () => {
  it('composes the level series and the band from the dashboard and the screening history, with no conversations', async () => {
    const get = jest.fn(async (url: string) => {
      if (url === '/api/v1/activity-dashboard') return { data: dashboard() }
      if (url === '/api/v1/assessments')
        return { data: { items: [], nextCursor: null } }
      throw new Error(`unexpected ${url}`)
    })
    const view = await readMamTrajectory(
      client(get),
      new AbortController().signal,
    )
    expect(view.days.length).toBeGreaterThanOrEqual(14)
    expect(view.band).toMatchObject({ moderatePlus: false })
    expect(get.mock.calls.map(([url]) => url)).not.toContain(
      '/api/v1/ai-companion/conversations',
    )
    expect((get.mock.calls[0] as unknown[])[1]).toMatchObject({
      params: { range: 30, timezone: 'Asia/Ho_Chi_Minh' },
    })
  })

  it('is unreadable, not wrong, when the screening history fails: the dashboard alone still answers', async () => {
    const get = jest.fn(async (url: string) => {
      if (url === '/api/v1/activity-dashboard') return { data: dashboard() }
      throw new Error('history down')
    })
    const view = await readMamTrajectory(
      client(get),
      new AbortController().signal,
    )
    expect(view.band.readable).toBe(false)
  })

  it('fails when the dashboard fails (she stays silent)', async () => {
    const get = jest.fn(async () => {
      throw new Error('down')
    })
    await expect(
      readMamTrajectory(client(get), new AbortController().signal),
    ).rejects.toThrow('down')
  })
})

describe('the journal reply', () => {
  it('posts only the id, with the 9.5 s deadline, and passes a generated or template answer', async () => {
    const post = jest.fn(async () => ({
      data: { delivery: 'GENERATED', text: 'Mình nghe bạn.' },
    }))
    await expect(
      readMamJournalReply(client(jest.fn(), post), 'j1'),
    ).resolves.toEqual({ delivery: 'GENERATED', text: 'Mình nghe bạn.' })
    expect(post).toHaveBeenCalledWith(
      '/api/v1/ai-companion/journal-replies',
      { journalId: 'j1' },
      { timeout: 9500 },
    )
    const template = jest.fn(async () => ({
      data: { delivery: 'TEMPLATE', reason: 'SAFETY' },
    }))
    await expect(
      readMamJournalReply(client(jest.fn(), template), 'j1'),
    ).resolves.toEqual({ delivery: 'TEMPLATE', reason: 'SAFETY' })
  })

  it('reads any failure or odd shape as "use the template"', async () => {
    const fail = jest.fn(async () => {
      throw new Error('timeout')
    })
    await expect(
      readMamJournalReply(client(jest.fn(), fail), 'j1'),
    ).resolves.toBeNull()
    const odd = jest.fn(async () => ({ data: { delivery: 'GENERATED' } }))
    await expect(
      readMamJournalReply(client(jest.fn(), odd), 'j1'),
    ).resolves.toBeNull()
  })
})
