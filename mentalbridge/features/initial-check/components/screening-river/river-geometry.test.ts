import { describe, expect, it } from 'vitest'

import {
  buildRiver2DForkCreek,
  buildRiver2DWaypoints,
  getRiverActionDurationSec,
  getRiverActionForTransition,
  getRiverPalette,
  sampleRiver2DMotion,
} from './river-geometry'

describe('river geometry', () => {
  const nodes = buildRiver2DWaypoints()

  it('builds 16 stations with a wider gap at the PHQ-9 to GAD-7 fork', () => {
    expect(nodes).toHaveLength(16)
    expect(nodes[8].instrument).toBe('PHQ9')
    expect(nodes[9].instrument).toBe('GAD7')
    expect(nodes[9].x - nodes[8].x).toBeGreaterThan(nodes[8].x - nodes[7].x)
  })

  it('branches the fork creek upward from the main channel', () => {
    const creek = buildRiver2DForkCreek(nodes)
    expect(creek).toHaveLength(3)
    expect(creek[2].yOffset).toBeLessThan(nodes[9].yOffset)
  })

  it('starts and ends a sail on its stations and arcs during a hop', () => {
    const start = sampleRiver2DMotion(nodes[0], nodes[1], 0, 'gentle_glide')
    const end = sampleRiver2DMotion(nodes[0], nodes[1], 1, 'gentle_glide')
    expect(start.x).toBe(nodes[0].x)
    expect(end.x).toBe(nodes[1].x)
    const hop = sampleRiver2DMotion(nodes[0], nodes[1], 0.25, 'skiff_hop')
    expect(hop.yOffset).toBeLessThan(nodes[0].yOffset - 20)
    const spin = sampleRiver2DMotion(nodes[0], nodes[1], 1, 'spin_eddy')
    expect(spin.spinAngleRad).toBeCloseTo(Math.PI * 2, 3)
  })

  it('picks the sail style from the transition, never a celebration', () => {
    expect(getRiverActionForTransition(8, 9)).toBe('fork_bridge_glide')
    expect(getRiverActionForTransition(9, 8)).toBe('gentle_glide')
    expect(getRiverActionForTransition(14, 15)).not.toBe('fork_bridge_glide')
    for (let from = 0; from < 15; from++)
      expect(
        getRiverActionDurationSec(getRiverActionForTransition(from, from + 1)),
      ).toBeGreaterThan(0.5)
  })

  it('moves through five palettes along the river', () => {
    const palettes = new Set([0, 4, 8, 12, 15].map((i) => getRiverPalette(i)))
    expect(palettes.size).toBe(5)
  })
})
