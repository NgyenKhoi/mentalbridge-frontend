import { describe, expect, it } from 'vitest'
import {
  PREVIEW_TASKS,
  buildPreviewJourneyDays,
  computePlanPreviewMetrics,
  togglePreviewTask,
} from './plan-preview-sample'

describe('plan preview sample', () => {
  it('toggles a task on and off', () => {
    const on = togglePreviewTask([], 'sleep-article')
    expect(on).toEqual(['sleep-article'])
    expect(togglePreviewTask(on, 'sleep-article')).toEqual([])
  })

  it('counts only known tasks and moves Mầm from idle to proud', () => {
    const idle = computePlanPreviewMetrics([])
    expect(idle).toMatchObject({ totalDoneActions: 4, mamMood: 'idle' })

    const some = computePlanPreviewMetrics(['sleep-article', 'nope'])
    expect(some).toMatchObject({
      doneToday: 1,
      totalDoneActions: 5,
      dayProgressPct: 33,
      mamMood: 'happy',
    })

    const all = computePlanPreviewMetrics(PREVIEW_TASKS.map((task) => task.id))
    expect(all).toMatchObject({
      isDayComplete: true,
      dayProgressPct: 100,
      mamMood: 'proud',
    })
  })

  it('lays out 14 days with today and a day-14 milestone', () => {
    const days = buildPreviewJourneyDays(false)
    expect(days).toHaveLength(14)
    expect(days.filter((day) => day.week === 1)).toHaveLength(7)
    expect(days[0].status).toBe('done')
    expect(days[2].status).toBe('today-active')
    expect(days[13].status).toBe('milestone')
    expect(buildPreviewJourneyDays(true)[2].status).toBe('today-done')
  })
})
