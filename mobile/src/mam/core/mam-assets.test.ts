// Ported from mentalbridge/features/mam/mam-assets.test.ts; keep in sync.
import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import {
  MAM_ASSET,
  MAM_ASSET_VERSION,
  MAM_BEHAVIORS,
  MAM_LOOPING_BEHAVIORS,
  MAM_ONE_SHOTS,
  MAM_ONE_SHOT_MS,
} from './mam-contract'

const sha256 = (file: string) =>
  createHash('sha256').update(readFileSync(file)).digest('hex')
const mobileFile = (path: string) => join(process.cwd(), path)

describe('Mầm committed assets', () => {
  it('bundles the frozen rig the web serves', () => {
    expect(sha256(mobileFile(MAM_ASSET.src))).toBe(MAM_ASSET.sha256)
    expect(statSync(mobileFile(MAM_ASSET.src)).size).toBeLessThanOrEqual(
      500 * 1024,
    )
  })

  it('derives the asset generation from the bundled file name', () => {
    expect(MAM_ASSET.src).toContain(`mam-${MAM_ASSET_VERSION}.riv`)
    expect(MAM_ASSET_VERSION).toBe('v11')
  })

  it('keeps the 38 ids in the asset order, the 14 loops and the 22 one-shots', () => {
    expect(MAM_BEHAVIORS).toHaveLength(38)
    expect(MAM_BEHAVIORS.slice(0, 14)).toEqual([
      'idle',
      'curious',
      'listening',
      'thinking',
      'gentle',
      'explaining',
      'light_success',
      'celebrate_soft',
      'celebrate_hero',
      'rest',
      'sad',
      'happy',
      'sleep',
      'speaking',
    ])
    expect(MAM_BEHAVIORS.slice(14, 24)).toEqual([
      'drowsy',
      'wake',
      'giggle',
      'tickled',
      'dangle',
      'nod',
      'stretch',
      'look_around',
      'scratch',
      'point',
    ])
    expect(MAM_BEHAVIORS.slice(24, 28)).toEqual([
      'pilot',
      'pilot_wave',
      'hop_down',
      'wave',
    ])
    expect(MAM_BEHAVIORS.slice(28, 36)).toEqual([
      'spin',
      'dance',
      'clap',
      'thumbs_up',
      'fist_pump',
      'sit_hug',
      'hang',
      'pop_up',
    ])
    expect(MAM_BEHAVIORS.slice(36)).toEqual(['moonwalk', 'kpop_cheer'])
    expect(MAM_LOOPING_BEHAVIORS).toHaveLength(14)
    expect(MAM_ONE_SHOTS).toHaveLength(22)
    for (const kind of MAM_ONE_SHOTS)
      expect(MAM_ONE_SHOT_MS[kind]).toBeGreaterThan(0)
    for (const kind of ['moonwalk', 'kpop_cheer'] as const)
      expect(MAM_LOOPING_BEHAVIORS).not.toContain(kind)
    expect([
      MAM_ONE_SHOT_MS.moonwalk,
      MAM_ONE_SHOT_MS.kpop_cheer,
      MAM_ONE_SHOT_MS.celebrate_soft,
      MAM_ONE_SHOT_MS.celebrate_hero,
      MAM_ONE_SHOT_MS.dance,
      MAM_ONE_SHOT_MS.clap,
    ]).toEqual([6900, 3900, 2600, 2000, 4100, 2300])
  })
})
