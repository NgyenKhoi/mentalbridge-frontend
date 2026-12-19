import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { gardenFixture } from '../testing/garden-fixture'
import { createGardenEcosystem } from '../three/gardenEcosystem'
import { getHillHeight } from '../utils/achievementsLogic'
import {
  GARDEN_REWARDS,
  gardenStats,
  toGardenMilestones,
} from './garden-presentation'

describe('factual achievement garden', () => {
  it('provides a reachable unique reward for every eligible milestone and retains all sanctuary objects', () => {
    const milestones = toGardenMilestones(gardenFixture().items)
    expect(milestones).toHaveLength(21)
    expect(new Set(GARDEN_REWARDS).size).toBe(20)
    expect(gardenStats(milestones)).toEqual({
      bloomed: 20,
      fish: 8,
      wildlife: 13,
      trees: 3,
    })
    const wood = new THREE.MeshStandardMaterial()
    const materials = { wood } as Parameters<typeof createGardenEcosystem>[1]
    const ecosystem = createGardenEcosystem(milestones, materials)
    expect(ecosystem.creatures).toHaveLength(24)
    expect(
      ecosystem.creatures.filter((creature) => creature.group.visible),
    ).toHaveLength(24)
    expect(
      ecosystem.creatures
        .filter((creature) => creature.milestoneId !== 'always')
        .every((creature) => GARDEN_REWARDS.includes(creature.milestoneId)),
    ).toBe(true)
    ecosystem.syncMilestones(toGardenMilestones(gardenFixture(false).items))
    ecosystem.update(1, 10)
    expect(
      ecosystem.creatures.filter((creature) => creature.group.visible),
    ).toHaveLength(4)
    ecosystem.dispose()
    wood.dispose()
  })
  it('never unlocks from progress, unavailable evidence or the deferred Journey, and keeps positions stable', () => {
    const fixture = gardenFixture(false)
    fixture.items[0] = {
      ...fixture.items[0],
      progress: { current: 1, target: 1, unit: 'EVENT' },
    }
    fixture.items[1] = {
      ...fixture.items[1],
      status: 'SOURCE_UNAVAILABLE',
      progress: null,
    }
    fixture.items[2] = {
      ...fixture.items[2],
      status: 'GRANDFATHERED',
      unlockedAt: '2026-11-01T01:00:00Z',
    }
    const first = toGardenMilestones(fixture.items)
    const reversed = toGardenMilestones([...fixture.items].reverse())
    expect(first[0].stage).toBe('sprouting')
    expect(first[1].stage).toBe('locked')
    expect(first[1].promptHint).toBe('Chưa thể xác minh')
    expect(first[2].stage).toBe('bloomed')
    expect(
      first.find((item) => item.id === 'journey.new-chapter')?.rewardIds,
    ).toEqual([])
    for (const item of first) {
      expect(
        reversed.find((candidate) => candidate.id === item.id)?.gardenPos,
      ).toEqual(item.gardenPos)
      expect(getHillHeight(item.gardenPos.x, item.gardenPos.z)).toBeGreaterThan(
        0.12,
      )
    }
  })
})
