import { describe, expect, it } from 'vitest'

import {
  BRIDGE_END,
  BRIDGE_START,
  DECORATIONS,
  DOCK_1_L,
  DOCK_2_L,
  HARBOR_POS,
  PART_VIEWBOX,
  REACH_1,
  REACH_2,
  partStations,
  planRoute,
  stationFrame,
  stationPos,
  walkPoints,
} from './river-map'

describe('river map', () => {
  it('frames one questionnaire with only its own stations in view', () => {
    expect(partStations('PHQ9')).toEqual([0, 9])
    expect(partStations('GAD7')).toEqual([9, 16])
    expect(partStations()).toEqual([0, 16])
    for (const part of ['PHQ9', 'GAD7'] as const) {
      const [x, y, w, h] = PART_VIEWBOX[part].split(' ').map(Number)
      const [first, end] = partStations(part)
      for (let i = first; i < end; i++) {
        const a = stationFrame(i)
        expect(a.x).toBeGreaterThan(x)
        expect(a.x).toBeLessThan(x + w)
        expect(a.y).toBeGreaterThan(y)
        expect(a.y).toBeLessThan(y + h)
      }
    }
  })

  it('puts PHQ-9 on reach 1 and GAD-7 on reach 2, in order along the water', () => {
    const phq = Array.from({ length: 9 }, (_, i) => stationPos(i))
    const gad = Array.from({ length: 7 }, (_, i) => stationPos(9 + i))
    expect(phq.every((p) => p.reach === 1)).toBe(true)
    expect(gad.every((p) => p.reach === 2)).toBe(true)
    for (const group of [phq, gad])
      group.forEach((p, i) => i && expect(p.l).toBeGreaterThan(group[i - 1].l))
    expect(phq[8].l).toBeLessThan(DOCK_1_L)
    expect(gad[0].l).toBeGreaterThan(DOCK_2_L)
    expect(gad[6].l).toBeLessThan(HARBOR_POS.l)
  })

  it('samples the river by arc length', () => {
    for (const reach of [REACH_1, REACH_2]) {
      expect(reach.length).toBeGreaterThan(300)
      const a = reach.at(0)
      const b = reach.at(reach.length)
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(100)
    }
    const s = stationFrame(0)
    expect(s.y).toBeGreaterThan(90)
  })

  it('sails within a reach and crosses the bridge only between the parts', () => {
    expect(planRoute(stationPos(3), stationPos(4))).toEqual([
      { kind: 'sail', reach: 1, from: stationPos(3).l, to: stationPos(4).l },
    ])
    expect(planRoute(stationPos(14), HARBOR_POS)).toHaveLength(1)

    const across = planRoute(stationPos(8), stationPos(9))
    expect(across.map((leg) => leg.kind)).toEqual(['sail', 'walk', 'sail'])
    expect(across[0]).toMatchObject({ reach: 1, to: DOCK_1_L })
    expect(across[2]).toMatchObject({ reach: 2, from: DOCK_2_L })

    const back = planRoute(stationPos(9), stationPos(8))
    expect(back.map((leg) => leg.kind)).toEqual(['sail', 'walk', 'sail'])
    expect(back[0]).toMatchObject({ reach: 2, to: DOCK_2_L })
    expect(back[2]).toMatchObject({ reach: 1, from: DOCK_1_L })
  })

  it('walks the bridge line from dock to dock, never around it', () => {
    const pts = walkPoints(true)
    expect(pts).toHaveLength(4)
    const slope =
      (BRIDGE_END.y - BRIDGE_START.y) / (BRIDGE_END.x - BRIDGE_START.x)
    for (const p of pts.slice(1, 3)) {
      const onLine = BRIDGE_START.y + (p.x - BRIDGE_START.x) * slope
      expect(Math.abs(p.y - onLine)).toBeLessThan(2)
    }
    expect(walkPoints(false)).toEqual([...pts].reverse())
  })

  it('keeps the banks dry: no scenery within 40 units of the water, at most three houses', () => {
    expect(DECORATIONS.length).toBeGreaterThan(40)
    expect(
      DECORATIONS.filter((d) => d.k === 'house').length,
    ).toBeLessThanOrEqual(3)
    for (const d of DECORATIONS)
      for (const reach of [REACH_1, REACH_2])
        for (let l = 0; l <= reach.length; l += 12) {
          const w = reach.at(l)
          expect(Math.hypot(w.x - d.x, w.y - d.y)).toBeGreaterThanOrEqual(40)
        }
  })
})
