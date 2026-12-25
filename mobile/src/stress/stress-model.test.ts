import type {
  CompanionChapter,
  CompanionStressSession,
} from '@/mam/core/companion-contract'
import { parseCompanionStressSession } from '@/mam/core/companion-validation'

import {
  activeStressChapter,
  chapterDay,
  chapterSessions,
  bestTool,
  needsHelp,
  previousFinished,
  recallSession,
  resultCopy,
  sessionDay,
  todayOpenSession,
} from './stress-model'

const chapter = (
  startedOn: string,
  patch: Partial<CompanionChapter> = {},
): CompanionChapter => ({
  startedOn,
  kind: 'STRESS',
  updatedAt: `${startedOn}T08:00:00.000Z`,
  ...patch,
})
const session = (
  localDate: string,
  after: number | null,
  patch: Partial<CompanionStressSession> = {},
): CompanionStressSession => ({
  id: '10000000-0000-4000-8000-000000000101',
  localDate,
  before: 8,
  after,
  factors: [],
  tool: 'BREATHE',
  createdAt: `${localDate}T08:00:00.000Z`,
  updatedAt: `${localDate}T08:00:00.000Z`,
  ...patch,
})

describe('mobile stress chapter model', () => {
  it('chooses the latest open chapter, never a closed or expired one', () => {
    const chapters = [
      chapter('2026-12-01', { who5End: [3, 3, 3, 3, 3] }),
      chapter('2026-12-07'),
      chapter('2026-12-09'),
    ]
    expect(activeStressChapter(chapters, '2026-12-15')?.startedOn).toBe(
      '2026-12-09',
    )
    expect(
      activeStressChapter([chapter('2026-12-01')], '2026-12-18'),
    ).toBeNull()
    expect(
      activeStressChapter(
        [chapter('2026-12-01', { who5End: [1, 1, 1, 1, 1] })],
        '2026-12-07',
      ),
    ).toBeNull()
  })

  it('maps sessions to calendar days, filters other chapters, and ends after seven days even with rest days', () => {
    const all = [
      session('2026-12-01', 3),
      session('2026-12-10', 4),
      session('2026-12-12', 5),
      session('2026-12-17', 2),
      session('2026-12-18', 1),
    ]
    const done = chapterSessions(all, '2026-12-10')
    expect(
      done.map((item) => sessionDay('2026-12-10', item.localDate)),
    ).toEqual([1, 3, 8].filter((day) => day <= 7))
    expect(chapterDay('2026-12-10', '2026-12-18')).toBe(9)
    expect(
      todayOpenSession([session('2026-12-18', null)], '2026-12-18'),
    ).not.toBeNull()
    expect(
      todayOpenSession(
        [session('2026-12-18', null)],
        '2026-12-18',
        '2026-12-19',
      ),
    ).toBeNull()
  })

  it('recalls yesterday only when the drop is meaningful and picks the best tool', () => {
    const sessions = [
      session('2026-12-17', 7, { id: '10000000-0000-4000-8000-000000000102', tool: 'BREATHE' }),
      session('2026-12-17', 4, { id: '10000000-0000-4000-8000-000000000103', tool: 'BREATHE', createdAt: '2026-12-17T09:00:00.000Z' }),
      session('2026-12-16', 2, { id: '10000000-0000-4000-8000-000000000104', tool: 'STRETCH' }),
      session('2026-12-18', 1, { id: '10000000-0000-4000-8000-000000000105' }),
    ]
    expect(recallSession(sessions, '2026-12-18')?.id).toBe('10000000-0000-4000-8000-000000000103')
    expect(previousFinished(sessions, '10000000-0000-4000-8000-000000000105')?.localDate).toBe('2026-12-17')
    expect(bestTool(sessions)).toBe('BREATHE')
  })

  it('offers human help at after 9+ or before 10 and Mầm when stress rises', () => {
    expect(needsHelp(4, 9)).toBe(true)
    expect(needsHelp(10, 2)).toBe(true)
    expect(needsHelp(8, 8)).toBe(false)
    expect(resultCopy(4, 6).action?.label).toBe('Nói với Mầm')
    expect(resultCopy(6, 4).action).toBeUndefined()
  })

  it('rejects malformed session responses before they reach the screen', () => {
    const valid = session('2026-12-18', null)
    expect(parseCompanionStressSession(valid)).toEqual(valid)
    expect(parseCompanionStressSession({ ...valid, before: 11 })).toBeNull()
    expect(
      parseCompanionStressSession({
        ...valid,
        factors: ['work', 'sleep', 'health', 'other'],
      }),
    ).toBeNull()
  })
})
