import { describe, expect, it } from 'vitest'

import type { SupportPlanOccurrence } from '@/features/support-plan/api/support-plan-contract'
import type { EmotionCheckIn } from '@/lib/emotion-check-in/contract'

import { activitiesOf, timelineOf } from './day-detail'

const occurrence = (
  over: Partial<SupportPlanOccurrence>,
): SupportPlanOccurrence =>
  ({
    occurrenceId: 'o1',
    localDate: '2026-12-03',
    localTime: '20:30:00',
    displayState: 'SCHEDULED',
    hidden: false,
    completedAt: null,
    skippedAt: null,
    helpfulness: null,
    reflection: null,
    source: { title: 'Thở 4-7-8' },
    ...over,
  }) as SupportPlanOccurrence

describe('activitiesOf', () => {
  it('keeps the visible activities of the day in clock order', () => {
    const list = activitiesOf(
      [
        occurrence({ occurrenceId: 'late', localTime: '21:00' }),
        occurrence({
          occurrenceId: 'done',
          displayState: 'COMPLETED',
          completedAt: '2026-12-03T01:15:00Z',
          source: { title: 'Đi bộ' } as SupportPlanOccurrence['source'],
        }),
        occurrence({ occurrenceId: 'hidden', hidden: true }),
        occurrence({ occurrenceId: 'cancelled', displayState: 'CANCELLED' }),
        occurrence({ occurrenceId: 'other', localDate: '2026-12-02' }),
      ],
      '2026-12-03',
    )
    expect(list.map((item) => item.id)).toEqual(['done', 'late'])
    expect(list[0]).toMatchObject({ title: 'Đi bộ', state: 'COMPLETED' })
    expect(list[1].time).toBe('21:00')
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
