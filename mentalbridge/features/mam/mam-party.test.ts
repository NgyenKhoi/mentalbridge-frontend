import { describe, expect, it } from 'vitest'

import {
  buildPartyPlan,
  isPartyAnswer,
  PARTY_CONFETTI,
  PARTY_GROW,
  PARTY_MS,
  PARTY_STOPS,
  partyFrame,
} from './mam-party'

// The owner's Chrome (1536x743, dock bottom-left of the content), a laptop and a phone.
const VIEWPORTS = [
  {
    vw: 1536,
    vh: 743,
    dock: { left: 256, top: 623 },
    size: 96,
    contentLeft: 232,
  },
  {
    vw: 1280,
    vh: 720,
    dock: { left: 1160, top: 600 },
    size: 96,
    contentLeft: 0,
  },
  { vw: 375, vh: 667, dock: { left: 279, top: 571 }, size: 72, contentLeft: 0 },
]

describe('Mầm party route', () => {
  it.each(VIEWPORTS)(
    'keeps her grown box on screen the whole time at $vw x $vh',
    (v) => {
      const plan = buildPartyPlan(v)
      for (let ms = 0; ms <= PARTY_MS; ms += 20) {
        const f = partyFrame(plan, ms)
        // Scaled about the centre: the visible box grows by (scale - 1) / 2 of the size on each side.
        const halfX = (v.size * f.sx) / 2
        const halfY = (v.size * f.sy) / 2
        const cx = v.dock.left + f.x + v.size / 2
        const cy = v.dock.top + f.y + v.size / 2
        expect(cx - halfX, `left at ${ms}`).toBeGreaterThanOrEqual(-1)
        expect(cx + halfX, `right at ${ms}`).toBeLessThanOrEqual(v.vw + 1)
        expect(cy - halfY, `top at ${ms}`).toBeGreaterThanOrEqual(-1)
        expect(cy + halfY, `bottom at ${ms}`).toBeLessThanOrEqual(v.vh + 1)
        expect(Math.max(f.sx, f.sy)).toBeLessThanOrEqual(PARTY_GROW * 1.17)
      }
    },
  )

  it('starts and ends exactly at the dock, round and upright', () => {
    const plan = buildPartyPlan(VIEWPORTS[0])
    for (const ms of [0, PARTY_MS])
      expect(partyFrame(plan, ms)).toEqual({ x: 0, y: 0, rot: 0, sx: 1, sy: 1 })
  })

  it('stands still on each pose, and every confetti burst falls inside the scene', () => {
    const plan = buildPartyPlan(VIEWPORTS[0])
    for (const at of PARTY_STOPS) {
      const a = partyFrame(plan, at + 400)
      const b = partyFrame(plan, at + 900)
      expect([a.x, a.y]).toEqual([b.x, b.y])
    }
    for (const burst of PARTY_CONFETTI) expect(burst.at).toBeLessThan(PARTY_MS)
  })

  it('starts only for a lighter chặng with no moderate-or-higher band', () => {
    expect(
      isPartyAnswer({ kind: 'rating', value: 'LIGHTER', moderatePlus: false }),
    ).toBe(true)
    expect(
      isPartyAnswer({ kind: 'rating', value: 'LIGHTER', moderatePlus: true }),
    ).toBe(false)
    expect(
      isPartyAnswer({ kind: 'rating', value: 'SAME', moderatePlus: false }),
    ).toBe(false)
    expect(
      isPartyAnswer({
        kind: 'obstacle',
        value: 'LIGHTER',
        moderatePlus: false,
      }),
    ).toBe(false)
    expect(isPartyAnswer(null)).toBe(false)
  })
})
