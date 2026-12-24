import { describe, expect, it } from 'vitest'

import type {
  CompanionCommitment,
  CompanionStressSession,
} from '@/lib/companion-state/contract'
import {
  CHAPTER_DONE_LINE,
  FOCUS_INVITE_LINE,
  REVIEW_LINE,
  decideMamDaily,
  stressRecallLine,
  type MamDecisionInput,
} from './mam-decide'
import { MAM_BANNED_WORDS, MAM_LINE_MAX } from './mam-lines'
import {
  MAM_BUBBLE_CAP,
  MAM_BUBBLE_CAP_STEADY,
  mamBubbleCapped,
} from './mam-daily'

const TODAY = '2026-11-27'

const commitment = (
  patch: Partial<CompanionCommitment> = {},
): CompanionCommitment => ({
  id: '30000000-0000-4000-8000-000000000001',
  kind: 'REST',
  minutes: 5,
  dueOn: TODAY,
  source: 'HOME',
  status: 'OPEN',
  createdAt: '2026-11-26T08:00:00.000Z',
  resolvedAt: null,
  ...patch,
})

const stress = (
  patch: Partial<CompanionStressSession> = {},
): CompanionStressSession => ({
  id: '40000000-0000-4000-8000-000000000001',
  localDate: '2026-11-26',
  before: 8,
  after: 5,
  factors: [],
  tool: 'BREATHE',
  createdAt: '2026-11-26T08:00:00.000Z',
  updatedAt: '2026-11-26T08:05:00.000Z',
  ...patch,
})

const input = (patch: Partial<MamDecisionInput> = {}): MamDecisionInput => ({
  state: 'NO_DATA',
  cheerable: true,
  companion: { focus: null, commitments: [] },
  safety: false,
  reviewDue: false,
  hasScreening: false,
  focusAskedOn: null,
  today: TODAY,
  ...patch,
})

describe('decideMamDaily', () => {
  it.each(['PERSISTENT_LOW', 'FIRST_LOW', 'DIP_AFTER_GOOD'] as const)(
    'row 1: %s comforts first, before any ask',
    (state) => {
      expect(
        decideMamDaily(
          input({
            state,
            companion: {
              focus: null,
              commitments: [commitment()],
            },
            reviewDue: true,
          }),
        ),
      ).toEqual({ kind: 'state', row: 1, state })
    },
  )

  it('row 2: asks about a lời hẹn due yesterday and one due today, in their own words', () => {
    const yesterday = decideMamDaily(
      input({
        companion: {
          focus: null,
          commitments: [commitment({ dueOn: '2026-11-26' })],
        },
      }),
    )
    expect(yesterday).toMatchObject({
      kind: 'line',
      row: 2,
      text: 'Hôm qua mình có hẹn nghỉ ngơi hoặc ngủ sớm hơn nè. Ghé thẻ Hôm nay kể Mầm nghe nhé.',
    })
    const today = decideMamDaily(
      input({
        companion: { focus: null, commitments: [commitment({ kind: 'MOVE' })] },
      }),
    )
    expect(today).toMatchObject({
      row: 2,
      text: 'Hôm nay mình hẹn vận động nhẹ nè, 5 phút thôi cũng được.',
    })
  })

  it('row 2 ignores a lời hẹn that is answered, older than yesterday or not yet due', () => {
    for (const item of [
      commitment({ status: 'DONE' }),
      commitment({ dueOn: '2026-11-25' }),
      commitment({ dueOn: '2026-11-28' }),
    ])
      expect(
        decideMamDaily(
          input({ companion: { focus: null, commitments: [item] } }),
        ),
      ).toBeNull()
  })

  it('row 2b: names the session of yesterday that helped and reruns it', () => {
    expect(
      decideMamDaily(
        input({
          companion: { focus: null, commitments: [], sessions: [stress()] },
        }),
      ),
    ).toEqual({
      kind: 'line',
      row: '2b',
      intent: 'LISTEN',
      text: 'Hôm qua thở chậm xong bạn nhẹ đi ba bậc. Hôm nay thử lại không?',
      action: {
        href: '/go-stress?tool=BREATHE&quick=1',
        label: 'Thử lại 2 phút',
      },
    })
  })

  it('row 2b: opens the plain session when the tool cannot run alone, and waits behind a lời hẹn', () => {
    const sessions = [stress({ tool: 'WRITE_OFF' })]
    expect(
      decideMamDaily(
        input({ companion: { focus: null, commitments: [], sessions } }),
      ),
    ).toMatchObject({
      text: expect.stringContaining('viết rồi đốt'),
      action: { href: '/go-stress' },
    })
    expect(
      decideMamDaily(
        input({
          companion: {
            focus: null,
            commitments: [commitment()],
            sessions,
          },
        }),
      ),
    ).toMatchObject({ row: 2 })
  })

  it('row 2b: stays silent with a safety state, or when yesterday did not help', () => {
    const companion = { focus: null, commitments: [], sessions: [stress()] }
    expect(decideMamDaily(input({ companion, safety: true }))).toBeNull()
    expect(
      decideMamDaily(
        input({
          companion: { ...companion, sessions: [stress({ after: 7 })] },
        }),
      ),
    ).toBeNull()
  })

  it('row 2b: comes before the review line', () => {
    expect(
      decideMamDaily(
        input({
          reviewDue: true,
          companion: { focus: null, commitments: [], sessions: [stress()] },
        }),
      ),
    ).toMatchObject({ row: '2b' })
  })

  it('row 2b: every line keeps the Mầm copy rules', () => {
    for (const tool of [
      null,
      'NONE',
      'BREATHE',
      'STRETCH',
      'WRITE_OFF',
    ] as const)
      for (let drop = 2; drop <= 10; drop++) {
        const { text } = stressRecallLine({
          before: 10,
          after: 10 - drop,
          tool,
        })
        expect([...text].length).toBeLessThanOrEqual(MAM_LINE_MAX)
        expect(text).not.toMatch(/[0-9]/)
        for (const word of MAM_BANNED_WORDS)
          expect(text.toLowerCase()).not.toContain(word)
      }
  })

  describe('row 2c: day seven of a stress chặng', () => {
    const chapter = (startedOn: string, extra: object = {}) => ({
      startedOn,
      kind: 'STRESS' as const,
      who5Start: [3, 3, 3, 3, 3],
      updatedAt: '2026-11-20T00:00:00.000Z',
      ...extra,
    })
    const companion = (chapters: object[], sessions: unknown[] = []) =>
      ({
        focus: null,
        commitments: [],
        chapters,
        sessions,
      }) as unknown as NonNullable<MamDecisionInput['companion']>

    it('invites to the report with the way there', () => {
      expect(
        decideMamDaily(
          input({ companion: companion([chapter('2026-11-21')]) }),
        ),
      ).toEqual({
        kind: 'line',
        row: '2c',
        intent: 'LISTEN',
        text: CHAPTER_DONE_LINE,
        action: { href: '/chang/2026-11-21', label: 'Xem phiếu' },
      })
    })

    it('waits for day seven, and stops once the chặng is closed or long forgotten', () => {
      for (const started of ['2026-11-22', '2026-11-27'])
        expect(
          decideMamDaily(input({ companion: companion([chapter(started)]) })),
        ).toBeNull()
      expect(
        decideMamDaily(
          input({
            companion: companion([
              chapter('2026-11-21', { who5End: [4, 4, 4, 4, 4] }),
            ]),
          }),
        ),
      ).toBeNull()
      expect(
        decideMamDaily(
          input({ companion: companion([chapter('2026-11-10')]) }),
        ),
      ).toBeNull()
    })

    it('comes after the lời hẹn and the recall, before the review line, and is silent on a safety state', () => {
      const open = [chapter('2026-11-21')]
      expect(
        decideMamDaily(
          input({
            companion: {
              ...companion(open, [stress()]),
            },
          }),
        ),
      ).toMatchObject({ row: '2b' })
      expect(
        decideMamDaily(
          input({
            companion: {
              ...companion(open),
              commitments: [commitment()],
            },
          }),
        ),
      ).toMatchObject({ row: 2 })
      expect(
        decideMamDaily(input({ reviewDue: true, companion: companion(open) })),
      ).toMatchObject({ row: '2c' })
      expect(
        decideMamDaily(input({ safety: true, companion: companion(open) })),
      ).toBeNull()
    })

    it('keeps the Mầm copy rules', () => {
      expect([...CHAPTER_DONE_LINE].length).toBeLessThanOrEqual(MAM_LINE_MAX)
      expect(CHAPTER_DONE_LINE).not.toMatch(/[0-9]/)
      for (const word of MAM_BANNED_WORDS)
        expect(CHAPTER_DONE_LINE.toLowerCase()).not.toContain(word)
    })
  })

  it('row 3: points to the look-back when the review is due and nothing is promised', () => {
    expect(decideMamDaily(input({ reviewDue: true }))).toEqual({
      kind: 'line',
      row: 3,
      intent: 'LISTEN',
      text: REVIEW_LINE,
    })
  })

  it('row 4: invites the focus pick after a screening, not again within 3 days', () => {
    const base = { hasScreening: true }
    expect(decideMamDaily(input(base))).toMatchObject({
      row: 4,
      text: FOCUS_INVITE_LINE,
    })
    expect(decideMamDaily(input({ ...base, focusAskedOn: '2026-11-25' }))).toBe(
      null,
    )
    expect(
      decideMamDaily(input({ ...base, focusAskedOn: '2026-11-24' })),
    ).toMatchObject({ row: 4 })
    // A goal is already chosen, or there is no screening yet: nothing to ask.
    expect(
      decideMamDaily(
        input({
          ...base,
          companion: {
            focus: { goal: 'SLEEP', chosenOn: '2026-11-20' },
            commitments: [],
          },
        }),
      ),
    ).toBeNull()
    expect(decideMamDaily(input())).toBeNull()
  })

  it('rows 2 to 4 stay silent when the state could not be read or Home shows safety', () => {
    const asks = {
      reviewDue: true,
      hasScreening: true,
    }
    expect(decideMamDaily(input({ ...asks, safety: true }))).toBeNull()
    expect(
      decideMamDaily(input({ ...asks, companion: null, hasScreening: false })),
    ).toMatchObject({ row: 3 })
    expect(
      decideMamDaily(input({ hasScreening: true, companion: null })),
    ).toBeNull()
  })

  it.each(['IMPROVING', 'STEADY_GOOD', 'BOUNCE_BACK'] as const)(
    'row 5: %s cheers only when the look-back allows it',
    (state) => {
      expect(decideMamDaily(input({ state }))).toEqual({
        kind: 'state',
        row: 5,
        state,
      })
      expect(decideMamDaily(input({ state, cheerable: false }))).toBeNull()
    },
  )

  it.each(['WELCOME_BACK', 'FLAT'] as const)(
    'row 5: %s keeps its existing reaction even when not cheerable',
    (state) => {
      expect(decideMamDaily(input({ state, cheerable: false }))).toEqual({
        kind: 'state',
        row: 5,
        state,
      })
    },
  )

  it('row 2 outranks rows 3 and 4 and row 5, and row 3 outranks 4 and 5', () => {
    const all = input({
      state: 'IMPROVING',
      reviewDue: true,
      hasScreening: true,
      companion: { focus: null, commitments: [commitment()] },
    })
    expect(decideMamDaily(all)).toMatchObject({ row: 2 })
    expect(
      decideMamDaily({ ...all, companion: { focus: null, commitments: [] } }),
    ).toMatchObject({ row: 3 })
    expect(
      decideMamDaily({
        ...all,
        reviewDue: false,
        companion: { focus: null, commitments: [] },
      }),
    ).toMatchObject({ row: 4 })
  })

  it('row 6: silence when nothing applies', () => {
    expect(decideMamDaily(input())).toBeNull()
    expect(
      decideMamDaily(input({ state: 'NO_DATA', hasScreening: false })),
    ).toBe(null)
  })
})

describe('daily bubble cap', () => {
  it('is 3 by default and 1 on a steady-good day', () => {
    expect(MAM_BUBBLE_CAP).toBe(3)
    expect(MAM_BUBBLE_CAP_STEADY).toBe(1)
    expect(mamBubbleCapped(2)).toBe(false)
    expect(mamBubbleCapped(3)).toBe(true)
    expect(mamBubbleCapped(0, true)).toBe(false)
    expect(mamBubbleCapped(1, true)).toBe(true)
  })
})
