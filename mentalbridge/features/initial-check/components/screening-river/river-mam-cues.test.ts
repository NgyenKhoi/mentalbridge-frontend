import { describe, expect, it } from 'vitest'

import { MAM_ONE_SHOTS, type MamOneShot } from '@/features/mam/mam-contract'

import {
  isCalmMode,
  riverMamBehavior,
  riverMamOneShot,
  type RiverMamEvent,
} from './river-mam-cues'

const CELEBRATION = [
  'celebrate_soft',
  'celebrate_hero',
  'clap',
  'thumbs_up',
  'dance',
  'kpop_cheer',
  'fist_pump',
  'light_success',
]

const allEvents = (): RiverMamEvent[] => {
  const events: RiverMamEvent[] = [{ type: 'pick' }]
  for (let from = 0; from < 16; from++)
    for (const to of [from - 1, from + 1])
      events.push({ type: 'sail', from, to })
  for (let round = 0; round < 6; round++) events.push({ type: 'idle', round })
  return events
}

describe('river Mầm cues', () => {
  it('nods on a pick and cycles quiet moves going forward, never a grin', () => {
    expect(riverMamOneShot({ type: 'pick' }, false)).toBe('nod')
    const forward = [0, 1, 2, 3, 4, 5, 6, 7].map((from) =>
      riverMamOneShot({ type: 'sail', from, to: from + 1 }, false),
    )
    expect(new Set(forward)).toEqual(
      new Set(['point', 'look_around', 'scratch', 'stretch']),
    )
    expect(riverMamOneShot({ type: 'sail', from: 8, to: 9 }, false)).toBe(
      'look_around',
    )
  })

  it('looks around when going back', () => {
    expect(riverMamOneShot({ type: 'sail', from: 5, to: 4 }, false)).toBe(
      'look_around',
    )
  })

  it('only looks around while she crosses the bridge between the parts', () => {
    for (const [from, to] of [
      [8, 9],
      [9, 8],
    ])
      expect(riverMamOneShot({ type: 'sail', from, to }, false)).toBe(
        'look_around',
      )
  })

  it('calm mode allows nod and look_around only and loops gentle', () => {
    const calm = allEvents().map((event) => riverMamOneShot(event, true))
    expect(new Set(calm)).toEqual(new Set<MamOneShot>(['nod', 'look_around']))
    expect(
      riverMamBehavior({ calm: true, submitting: true, submitFailed: false }),
    ).toBe('gentle')
  })

  it('enters calm mode once item 9 stands above zero', () => {
    expect(isCalmMode(undefined)).toBe(false)
    expect(isCalmMode(0)).toBe(false)
    expect(isCalmMode(1)).toBe(true)
    expect(isCalmMode(3)).toBe(true)
  })

  it('never plays a celebration cue, calm or not', () => {
    for (const calm of [false, true])
      for (const event of allEvents()) {
        const cue = riverMamOneShot(event, calm)
        expect(MAM_ONE_SHOTS).toContain(cue)
        expect(CELEBRATION).not.toContain(cue)
      }
  })

  it('thinks while submitting, soothes after a failed send, otherwise idles', () => {
    const base = { calm: false, submitting: false, submitFailed: false }
    expect(riverMamBehavior(base)).toBe('idle')
    expect(riverMamBehavior({ ...base, submitting: true })).toBe('thinking')
    expect(riverMamBehavior({ ...base, submitFailed: true })).toBe('gentle')
  })
})
