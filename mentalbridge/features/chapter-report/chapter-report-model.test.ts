import { describe, expect, it } from 'vitest'

import type {
  ChapterDay,
  LookBackChapter,
} from '@/features/look-back/look-back-chapters'
import type {
  CompanionChapter,
  CompanionStressSession,
} from '@/lib/companion-state/contract'

import {
  activeStressChapter,
  chapterDay,
  chapterEnd,
  changeText,
  chapterSessions,
  coolDown,
  decimal,
  isWorse,
  lowWellbeing,
  moodHalves,
  planVerdict,
  ratingDisagrees,
  recovery,
  sessionAverages,
  toolRanking,
  triggers,
  who5Score,
  who5Verdict,
} from './chapter-report-model'

const session = (
  localDate: string,
  before: number,
  after: number | null,
  extra: Partial<CompanionStressSession> = {},
): CompanionStressSession => ({
  id: crypto.randomUUID(),
  localDate,
  before,
  after,
  factors: [],
  tool: 'BREATHE',
  createdAt: `${localDate}T08:00:00.000Z`,
  updatedAt: `${localDate}T08:05:00.000Z`,
  ...extra,
})
const stress = (
  startedOn: string,
  extra: Partial<CompanionChapter> = {},
): CompanionChapter => ({
  startedOn,
  kind: 'STRESS',
  who5Start: [3, 3, 3, 3, 3],
  updatedAt: `${startedOn}T00:00:00.000Z`,
  ...extra,
})
const days = (levels: (number | null)[]): ChapterDay[] =>
  levels.map((emotionLevel, index) => ({
    localDate: `2026-12-${String(index + 1).padStart(2, '0')}`,
    emotionLevel,
  }))

describe('who5', () => {
  it('scores the raw sum times four', () => {
    expect(who5Score([0, 0, 0, 0, 0])).toBe(0)
    expect(who5Score([2, 2, 2, 2, 2])).toBe(40)
    expect(who5Score([5, 5, 5, 5, 5])).toBe(100)
  })
  it.each([
    [40, 56, 'CLEARLY_BETTER'],
    [40, 50, 'CLEARLY_BETTER'],
    [40, 49, 'A_BIT_BETTER'],
    [40, 41, 'A_BIT_BETTER'],
    [40, 40, 'SAME'],
    [40, 39, 'A_BIT_WORSE'],
    [40, 31, 'A_BIT_WORSE'],
    [40, 30, 'WORSE'],
    [40, 4, 'WORSE'],
  ] as const)('%i to %i is %s', (start, end, verdict) => {
    expect(who5Verdict(start, end)).toBe(verdict)
  })
  it('flags worse verdicts and low wellbeing', () => {
    expect(isWorse('A_BIT_WORSE')).toBe(true)
    expect(isWorse('WORSE')).toBe(true)
    expect(isWorse('SAME')).toBe(false)
    expect(lowWellbeing(28)).toBe(true)
    expect(lowWellbeing(29)).toBe(false)
  })
})

describe('decimal', () => {
  it('uses one decimal and a comma', () => {
    expect(decimal(7.4)).toBe('7,4')
    expect(decimal(5)).toBe('5,0')
    expect(decimal(4.55)).toBe('4,6')
  })
})

describe('active stress chapter', () => {
  const today = '2026-12-10'
  it('takes the latest open stress chapter started at most 13 days ago', () => {
    const chapters = [
      stress('2026-11-20'),
      stress('2026-12-01'),
      stress('2026-12-05'),
    ]
    expect(activeStressChapter(chapters, today)?.startedOn).toBe('2026-12-05')
    expect(activeStressChapter([stress('2026-11-27')], today)?.startedOn).toBe(
      '2026-11-27',
    )
    expect(activeStressChapter([stress('2026-11-26')], today)).toBeNull()
  })
  it('skips closed chapters, plan chapters and future ones', () => {
    expect(
      activeStressChapter(
        [stress('2026-12-05', { who5End: [4, 4, 4, 4, 4] })],
        today,
      ),
    ).toBeNull()
    expect(
      activeStressChapter([{ ...stress('2026-12-05'), kind: 'PLAN' }], today),
    ).toBeNull()
    expect(activeStressChapter([stress('2026-12-11')], today)).toBeNull()
  })
  it('counts days from one and ends the chapter on day seven', () => {
    expect(chapterDay('2026-12-10', '2026-12-10')).toBe(1)
    expect(chapterDay('2026-12-04', '2026-12-10')).toBe(7)
    expect(chapterEnd('2026-12-04')).toBe('2026-12-10')
    expect(chapterEnd('2026-12-28')).toBe('2027-01-03')
  })
})

describe('chapter sessions', () => {
  const list = [
    session('2026-12-03', 8, 6),
    session('2026-12-04', 8, 6),
    session('2026-12-10', 6, 3),
    session('2026-12-11', 9, 1),
    session('2026-12-07', 7, null),
  ]
  it('keeps finished sessions inside the seven days, oldest first', () => {
    expect(
      chapterSessions(list, '2026-12-04').map((item) => item.localDate),
    ).toEqual(['2026-12-04', '2026-12-10'])
  })
  it('averages before and after', () => {
    expect(sessionAverages(chapterSessions(list, '2026-12-04'))).toEqual({
      count: 2,
      before: 7,
      after: 4.5,
    })
    expect(sessionAverages([])).toBeNull()
  })
})

describe('cool down', () => {
  // Pairs of [before, after] per chapter day, starting 2026-12-01.
  const done = (rows: [number, number][]) =>
    chapterSessions(
      rows.map(([before, after], index) =>
        session(`2026-12-0${index + 1}`, before, after),
      ),
      '2026-12-01',
    )
  it('counts, per half, the sessions that began at 5 or more and ended below 5', () => {
    // Days 1-3: 8->7 (stays), 8->4 (settles), 3->1 (not eligible); days 4-7: three of four settle.
    const rows: [number, number][] = [
      [8, 7],
      [8, 4],
      [3, 1],
      [7, 3],
      [8, 4],
      [6, 2],
      [7, 6],
    ]
    expect(coolDown(done(rows), '2026-12-01')).toEqual({
      first: { settled: 1, total: 2 },
      second: { settled: 3, total: 4 },
    })
  })
  it('shows no recovery as zero settled, not as a faster cool-down', () => {
    // A bigger drop that still ends high does not count.
    expect(
      coolDown(
        done([
          [8, 7],
          [8, 7],
          [8, 6],
          [8, 6],
        ]),
        '2026-12-01',
      ),
    ).toEqual({
      first: { settled: 0, total: 3 },
      second: { settled: 0, total: 1 },
    })
  })
  it('is incomplete when a half has no session that began at 5 or more', () => {
    expect(
      coolDown(
        done([
          [3, 1],
          [4, 2],
          [3, 1],
          [7, 3],
        ]),
        '2026-12-01',
      ),
    ).toBeNull()
    expect(
      coolDown(
        done([
          [8, 4],
          [7, 3],
          [3, 1],
        ]),
        '2026-12-01',
      ),
    ).toBeNull()
    expect(coolDown(done([]), '2026-12-01')).toBeNull()
  })
})

describe('changeText', () => {
  it('keeps the direction of the change', () => {
    expect(changeText(2.55)).toBe('hạ trung bình 2,6 bậc')
    expect(changeText(-3)).toBe('tăng trung bình 3,0 bậc')
    expect(changeText(0)).toBe('không đổi')
    expect(changeText(0.04)).toBe('không đổi')
  })
  it('shows a tool whose only session went up as an increase', () => {
    const only = chapterSessions([session('2026-12-01', 4, 7)], '2026-12-01')
    const [row] = toolRanking(only)
    expect(row).toEqual({ tool: 'BREATHE', count: 1, drop: -3 })
    expect(changeText(row.drop)).toBe('tăng trung bình 3,0 bậc')
  })
})

describe('tools and triggers', () => {
  const list = chapterSessions(
    [
      session('2026-12-01', 8, 6, {
        tool: 'BREATHE',
        factors: ['work', 'sleep'],
      }),
      session('2026-12-02', 8, 4, { tool: 'STRETCH', factors: ['work'] }),
      session('2026-12-03', 8, 5, {
        tool: 'STRETCH',
        factors: ['work', 'family'],
      }),
      session('2026-12-04', 8, 7, { tool: 'BREATHE', factors: ['family'] }),
      session('2026-12-05', 6, 6, { tool: null, factors: [] }),
    ],
    '2026-12-01',
  )
  it('ranks tools by average drop, skipping unused ones', () => {
    expect(toolRanking(list)).toEqual([
      { tool: 'STRETCH', count: 2, drop: 3.5 },
      { tool: 'BREATHE', count: 2, drop: 1.5 },
    ])
  })
  it('ranks the top three factors and marks the ones that ease', () => {
    const named = triggers(list)
    expect(named.map((item) => [item.factor, item.count, item.fewer])).toEqual([
      ['work', 3, true],
      ['family', 2, false],
      ['sleep', 1, true],
    ])
    expect(named[0].label).toBe('Công việc')
  })
  it('lists at most three factors', () => {
    const many = chapterSessions(
      [
        session('2026-12-01', 5, 3, { factors: ['work', 'study', 'family'] }),
        session('2026-12-02', 5, 3, { factors: ['friends', 'health'] }),
      ],
      '2026-12-01',
    )
    expect(triggers(many)).toHaveLength(3)
  })
})

describe('mood halves and recovery', () => {
  it('averages days one to seven against eight to fourteen', () => {
    const levels = [
      2,
      2,
      3,
      3,
      null,
      null,
      null,
      4,
      4,
      5,
      null,
      null,
      null,
      null,
    ]
    expect(moodHalves(days(levels))).toEqual({ first: 2.5, second: 13 / 3 })
  })
  it('is null with fewer than two check-ins in a half or without days', () => {
    expect(moodHalves(null)).toBeNull()
    expect(
      moodHalves(
        days([
          3,
          null,
          null,
          null,
          null,
          null,
          null,
          4,
          4,
          4,
          null,
          null,
          null,
          null,
        ]),
      ),
    ).toBeNull()
    expect(
      moodHalves(
        days([
          3,
          3,
          null,
          null,
          null,
          null,
          null,
          4,
          null,
          null,
          null,
          null,
          null,
          null,
        ]),
      ),
    ).toBeNull()
  })
  it('measures days from a low check-in to the next good one per half', () => {
    // low on day 1 -> day 3 (2 days); low on day 8 -> day 9 (1 day); low on day 13 never recovers.
    const levels = [2, null, 3, 4, 4, 4, 4, 1, 4, 4, 4, 4, 2, 2]
    expect(recovery(days(levels))).toEqual({ first: 2, second: 1 })
  })
  it('has no recovery without a recovered low day', () => {
    expect(
      recovery(days([4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4])),
    ).toBeNull()
    expect(
      recovery(days([2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2])),
    ).toBeNull()
    expect(recovery(null)).toBeNull()
  })
  it('keeps a null half when only one half recovered', () => {
    expect(recovery(days([2, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]))).toEqual({
      first: 1,
      second: null,
    })
  })
})

describe('plan verdict', () => {
  const chapter = (
    levels: (number | null)[] | null,
    directions: (
      'INCREASED' | 'DECREASED' | 'UNCHANGED' | 'INSUFFICIENT_DATA'
    )[],
  ) =>
    ({
      screening: directions.map((direction) => ({ direction })),
      days: levels && days(levels),
    }) as unknown as LookBackChapter
  const better = [2, 2, 2, 2, 2, 2, 2, 4, 4, 4, 4, 4, 4, 4]
  it('is worse when any band went up, even when mood is better', () => {
    expect(planVerdict(chapter(better, ['INCREASED', 'DECREASED']))).toBe(
      'WORSE',
    )
  })
  it('is better when mood rose by half a level and no band went up', () => {
    expect(planVerdict(chapter(better, ['UNCHANGED']))).toBe('BETTER')
    expect(
      planVerdict(chapter([3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 3, 3], [])),
    ).toBe('BETTER')
    // A rise of less than half a level is not a change.
    expect(
      planVerdict(
        chapter([3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4], ['UNCHANGED']),
      ),
    ).toBe('SAME')
  })
  it('is better on a falling band alone, with or without mood data', () => {
    expect(planVerdict(chapter(null, ['DECREASED']))).toBe('BETTER')
    expect(
      planVerdict(
        chapter([3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4], ['DECREASED']),
      ),
    ).toBe('BETTER')
  })
  it('is worse when the mood fell by half a level, with the bands unchanged', () => {
    const fell = [5, 5, 5, 5, 5, 5, 5, 1, 1, 1, 1, 1, 1, 1]
    expect(planVerdict(chapter(fell, ['UNCHANGED']))).toBe('WORSE')
    expect(planVerdict(chapter(fell, []))).toBe('WORSE')
    expect(
      planVerdict(chapter([3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 2], [])),
    ).toBe('SAME')
  })
  it('is worse when the mood fell, even if a band went down', () => {
    const fell = [5, 5, 5, 5, 5, 5, 5, 1, 1, 1, 1, 1, 1, 1]
    expect(planVerdict(chapter(fell, ['DECREASED']))).toBe('WORSE')
  })
  it('is same when something was compared and nothing moved', () => {
    expect(planVerdict(chapter(null, ['UNCHANGED']))).toBe('SAME')
    expect(
      planVerdict(chapter([3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3], [])),
    ).toBe('SAME')
  })
  it('is unknown with nothing to compare', () => {
    expect(planVerdict(chapter(null, ['INSUFFICIENT_DATA']))).toBe('UNKNOWN')
    expect(planVerdict(chapter(null, []))).toBe('UNKNOWN')
  })
})

describe('ratingDisagrees', () => {
  it.each([
    ['LIGHTER', 'WORSE', true],
    ['LIGHTER', 'A_BIT_WORSE', true],
    ['LIGHTER', 'SAME', false],
    ['LIGHTER', 'CLEARLY_BETTER', false],
    ['HEAVIER', 'CLEARLY_BETTER', true],
    ['HEAVIER', 'A_BIT_BETTER', true],
    ['HEAVIER', 'SAME', false],
    ['HEAVIER', 'WORSE', false],
    ['SAME', 'WORSE', false],
    ['UNSURE', 'CLEARLY_BETTER', false],
    [null, 'WORSE', false],
  ] as const)('%s with %s is %s', (rating, verdict, expected) => {
    expect(ratingDisagrees(rating, verdict)).toBe(expected)
  })
})

describe('chapter identity', () => {
  it('ignores a plan chapter that started on the same day as a stress chapter', () => {
    const plan: CompanionChapter = {
      startedOn: '2026-12-05',
      updatedAt: '2026-12-05T00:00:00.000Z',
    }
    expect(activeStressChapter([plan], '2026-12-06')).toBeNull()
    expect(
      activeStressChapter([plan, stress('2026-12-05')], '2026-12-06')?.kind,
    ).toBe('STRESS')
  })
})
