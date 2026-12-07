import { describe, expect, it } from 'vitest'

import type { CompanionStressSession } from '@/lib/companion-state/contract'
import {
  bestTool,
  needsHelp,
  previousFinished,
  quickStressHref,
  recallSession,
  resultCopy,
} from './stress-model'

let next = 0
const session = (
  patch: Partial<CompanionStressSession> = {},
): CompanionStressSession => ({
  id: `30000000-0000-4000-8000-${String(++next).padStart(12, '0')}`,
  localDate: '2026-12-06',
  before: 8,
  after: 5,
  factors: [],
  tool: 'BREATHE',
  createdAt: '2026-12-06T08:00:00.000Z',
  updatedAt: '2026-12-06T08:05:00.000Z',
  ...patch,
})

describe('resultCopy', () => {
  it('names a drop of two or more steps', () =>
    expect(resultCopy(8, 5).text).toBe('Nhẹ đi 3 bậc.'))
  it('names a drop of one', () =>
    expect(resultCopy(6, 5).text).toBe('Nhẹ đi chút xíu.'))
  it('says plainly when nothing moved', () =>
    expect(resultCopy(5, 5).text).toBe(
      'Vẫn vậy. Có hôm cần nhiều hơn một lần, không sao cả.',
    ))
  it('says plainly when it is higher and offers the chat', () =>
    expect(resultCopy(3, 5)).toEqual({
      text: 'Căng hơn lúc đầu. Mình nói tiếp với Mầm nhé?',
      action: { href: '/ai-companion', label: 'Nói với Mầm' },
    }))
})

describe('needsHelp', () => {
  it.each([
    [8, 9, true],
    [8, 10, true],
    [8, 8, false],
    [5, 0, false],
    [10, 8, true],
    [10, 0, true],
    [9, 8, false],
  ])('%i then %i is %s', (before, after, expected) =>
    expect(needsHelp(before, after)).toBe(expected),
  )
})

describe('bestTool', () => {
  it('is null until two sessions went down', () => {
    expect(bestTool([])).toBeNull()
    expect(bestTool([session()])).toBeNull()
    expect(bestTool([session(), session({ before: 5, after: 5 })])).toBeNull()
  })

  it('picks the tool with the largest average drop', () => {
    expect(
      bestTool([
        session({ tool: 'BREATHE', before: 8, after: 7 }),
        session({ tool: 'STRETCH', before: 8, after: 4 }),
        session({ tool: 'STRETCH', before: 7, after: 5 }),
      ]),
    ).toBe('STRETCH')
  })

  it('goes to breathing on a tie and ignores the other tools and unfinished sessions', () => {
    expect(
      bestTool([
        session({ tool: 'BREATHE', before: 8, after: 6 }),
        session({ tool: 'STRETCH', before: 8, after: 6 }),
        session({ tool: 'WRITE_OFF', before: 9, after: 1 }),
        session({ tool: 'STRETCH', after: null }),
      ]),
    ).toBe('BREATHE')
  })

  it('offers a tool even when only one has been used', () => {
    expect(
      bestTool([
        session({ tool: 'STRETCH', before: 8, after: 6 }),
        session({ tool: 'STRETCH', before: 7, after: 6 }),
      ]),
    ).toBe('STRETCH')
  })
})

describe('recallSession', () => {
  const today = '2026-12-07'
  it('is yesterday finished with a drop of two or more, the latest one', () => {
    const first = session({ before: 8, after: 5 })
    const latest = session({ before: 7, after: 4, tool: 'STRETCH' })
    expect(recallSession([first, latest], today)).toBe(latest)
  })

  it.each([
    ['a drop of one', { before: 6, after: 5 }],
    ['an unfinished session', { after: null }],
    ['an older day', { localDate: '2026-12-05' }],
    ['today', { localDate: today }],
  ])('is null for %s', (_name, patch) =>
    expect(recallSession([session(patch)], today)).toBeNull(),
  )
})

describe('quick mode and the last session', () => {
  it('links to the tool already started', () =>
    expect(quickStressHref('STRETCH')).toBe('/go-stress?tool=STRETCH&quick=1'))

  it('finds the previous finished session, not the current one', () => {
    const before = session()
    const current = session({ after: null })
    expect(previousFinished([before, current], current.id)).toBe(before)
    expect(previousFinished([current], current.id)).toBeNull()
  })
})
