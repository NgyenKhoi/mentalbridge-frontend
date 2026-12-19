import { describe, expect, it } from 'vitest'

import type { ActionOccurrence } from '@/features/support-plan/api/support-plan-contract'
import type { EmotionCheckIn } from '@/lib/emotion-check-in/contract'

import { activitiesOf, clockOf, timelineOf } from './day-detail'

const occurrence = (over: Partial<ActionOccurrence>): ActionOccurrence =>
  ({
    occurrenceId: 'o1',
    actionId: 'breathing',
    localDate: '2026-12-03',
    scheduledAt: '2026-12-03T13:30:00Z',
    displayState: 'SCHEDULED',
    outcomeRecordedAt: null,
    ...over,
  }) as ActionOccurrence

describe('activitiesOf', () => {
  it('keeps the visible activities of the day in clock order', () => {
    const list = activitiesOf(
      [
        occurrence({
          occurrenceId: 'late',
          displayState: 'OVERDUE',
          scheduledAt: '2026-12-03T14:00:00Z',
        }),
        occurrence({
          occurrenceId: 'done',
          actionId: 'walk',
          displayState: 'COMPLETED',
          outcomeRecordedAt: '2026-12-03T01:15:00Z',
        }),
        occurrence({ occurrenceId: 'hidden', hidden: true }),
        occurrence({ occurrenceId: 'cancelled', displayState: 'CANCELLED' }),
        occurrence({ occurrenceId: 'other', localDate: '2026-12-02' }),
      ],
      '2026-12-03',
      new Map([['walk', 'Đi bộ']]),
    )
    expect(list.map((item) => item.id)).toEqual(['done', 'late'])
    expect(list[0]).toMatchObject({ title: 'Đi bộ', state: 'COMPLETED' })
    expect(list[1]).toMatchObject({
      title: 'Việc trong kế hoạch',
      state: 'MISSED',
      time: clockOf('2026-12-03T14:00:00Z'),
    })
  })
})

describe('timelineOf', () => {
  it('orders timed moments first and keeps day-only ones after them', () => {
    const items = timelineOf({
      checkIn: {
        recordedAt: '2026-12-03T23:30:00Z',
        factors: ['sleep'],
      } as EmotionCheckIn,
      activities: [
        {
          id: 'a',
          title: 'Thở',
          time: '00:05',
          state: 'COMPLETED',
          helpfulness: null,
          reflection: null,
        },
      ],
      talks: [{ id: 't', title: null }],
      journalEntries: 2,
      moodText: 'Ổn (3/5)',
    })
    expect(items.map((item) => item.kind)).toEqual([
      'activity',
      'mood',
      'talk',
      'journal',
    ])
    expect(items[1].detail).toBe('Giấc ngủ')
    expect(items.at(-1)?.title).toBe('Viết 2 bài nhật ký')
  })

  it('is empty for a day without any record', () => {
    expect(
      timelineOf({
        checkIn: null,
        activities: [],
        talks: [],
        journalEntries: 0,
        moodText: null,
      }),
    ).toEqual([])
  })
})
