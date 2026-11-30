import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  MAM_ASSET,
  MAM_BEHAVIORS,
  MAM_LOOPING_BEHAVIORS,
  MAM_ONE_SHOTS,
  MAM_ONE_SHOT_MS,
  MAM_ASSET_VERSION,
} from './mam-contract'

const sha256 = (file: string) =>
  createHash('sha256').update(readFileSync(file)).digest('hex')
const publicFile = (url: string) => join(process.cwd(), 'public', url)

describe('Mầm committed assets', () => {
  it('serve the frozen rig', () => {
    expect(sha256(publicFile(MAM_ASSET.src))).toBe(MAM_ASSET.sha256)
  })

  it('appends speaking as the 14th loop after the unchanged v0.4 order', () => {
    expect(MAM_BEHAVIORS.slice(0, 13)).toEqual([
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
    ])
    expect(MAM_BEHAVIORS[13]).toBe('speaking')
    expect(MAM_LOOPING_BEHAVIORS).toContain('speaking')
  })

  it('derives the asset generation from the served file, so a half rollback cannot send ids 28 and up to v0.7', () => {
    expect(MAM_ASSET.src).toContain(`mam-${MAM_ASSET_VERSION}.riv`)
    expect(MAM_ASSET_VERSION).toBe('v11')
  })

  it('serves v0.11 inside the V2 budget and keeps v0.10, v0.9, v0.8, v0.7 and v0.6 for rollback', () => {
    expect(MAM_ASSET.src).toBe('/mam/mam-v11.riv')
    // V1 froze 160 KB; V2 (docs/ADR_MAM_RIVE_V2_CONTRACT.md) raised it to 180 KB for v0.7, 240 KB for the eight v0.8 states, 300 KB for the v0.9 dances and 500 KB for the v0.10 anime keys.
    expect(statSync(publicFile(MAM_ASSET.src)).size).toBeLessThanOrEqual(
      500 * 1024,
    )
    expect(sha256(publicFile('/mam/mam-v10.riv'))).toBe(
      'b0cdfba17e0c6b8bf75c0f2798bc6a29012b4ac773a532b01c033ba238abb617',
    )
    expect(sha256(publicFile('/mam/mam-v09.riv'))).toBe(
      '95633cb575ad5002782a3bbc0108d4975f62a46d6d7f90ca9f4618e06db5d6c5',
    )
    expect(existsSync(publicFile('/mam/mam-v08.riv'))).toBe(true)
    expect(sha256(publicFile('/mam/mam-v08.riv'))).toBe(
      'e54ddc955c0f4fc1b7a190a06b33e1e8e7eeb050409c083f9e56b5a4fb86b021',
    )
    expect(existsSync(publicFile('/mam/mam-v07.riv'))).toBe(true)
    expect(sha256(publicFile('/mam/mam-v07.riv'))).toBe(
      'b440cb6f097a5ae12cb7ad3d44cf4f4f5055000156c823b09530d1e85ea653c3',
    )
    expect(existsSync(publicFile('/mam/mam-v06.riv'))).toBe(true)
    expect(sha256(publicFile('/mam/mam-v06.riv'))).toBe(
      '6abc31b75f180fa58506e2ff1b48f9322818fe72652b20e8df9c03a0992ad644',
    )
    expect(existsSync(publicFile('/mam/mam-v05.riv'))).toBe(false)
  })

  it('appends the v0.7 states after the unchanged 24 ids', () => {
    expect(MAM_BEHAVIORS.slice(0, 28)).toHaveLength(28)
    expect(MAM_BEHAVIORS.slice(24, 28)).toEqual([
      'pilot',
      'pilot_wave',
      'hop_down',
      'wave',
    ])
    expect(MAM_BEHAVIORS[23]).toBe('point')
    // pilot and pilot_wave are host-set loops; hop_down and wave are one-shots.
    expect(MAM_LOOPING_BEHAVIORS).toEqual(
      expect.arrayContaining(['pilot', 'pilot_wave']),
    )
    expect(MAM_ONE_SHOTS.slice(-10, -8)).toEqual(['hop_down', 'wave'])
    expect(MAM_ONE_SHOT_MS.hop_down).toBeGreaterThanOrEqual(900)
    expect(MAM_ONE_SHOT_MS.wave).toBeGreaterThanOrEqual(1400)
  })

  it('appends the v0.8 states after the unchanged 28 ids', () => {
    expect(MAM_BEHAVIORS.slice(0, 36)).toHaveLength(36)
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
    // sit_hug and hang are host-set loops; the other six are one-shots.
    expect(MAM_LOOPING_BEHAVIORS).toEqual(
      expect.arrayContaining(['sit_hug', 'hang']),
    )
    expect(MAM_ONE_SHOTS.slice(-8, -2)).toEqual([
      'spin',
      'dance',
      'clap',
      'thumbs_up',
      'fist_pump',
      'pop_up',
    ])
    for (const kind of MAM_ONE_SHOTS.slice(-8, -2))
      expect(MAM_ONE_SHOT_MS[kind]).toBeGreaterThanOrEqual(1000)
  })

  it('appends moonwalk and kpop_cheer as ids 36 and 37, both one-shots, after the unchanged 36 ids', () => {
    expect(MAM_BEHAVIORS).toHaveLength(38)
    expect(MAM_BEHAVIORS.slice(36)).toEqual(['moonwalk', 'kpop_cheer'])
    expect(MAM_ONE_SHOTS.slice(-2)).toEqual(['moonwalk', 'kpop_cheer'])
    for (const kind of ['moonwalk', 'kpop_cheer'] as const)
      expect(MAM_LOOPING_BEHAVIORS).not.toContain(kind)
    // v0.10: 408 frames (6.8 s) and 228 frames (3.8 s) at 60 fps, plus the 100 ms margin the other one-shots carry.
    expect(MAM_ONE_SHOT_MS.moonwalk).toBe(6900)
    expect(MAM_ONE_SHOT_MS.kpop_cheer).toBe(3900)
    // v0.10: celebrate_soft 150 frames, celebrate_hero 118 (kept at the 2 s micro limit), dance 240, clap 132.
    expect([
      MAM_ONE_SHOT_MS.celebrate_soft,
      MAM_ONE_SHOT_MS.celebrate_hero,
      MAM_ONE_SHOT_MS.dance,
      MAM_ONE_SHOT_MS.clap,
    ]).toEqual([2600, 2000, 4100, 2300])
  })

  it('appends the v0.6 states in the documented order after the unchanged v0.5 IDs', () => {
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
    // Only dangle loops; every other new state is a one-shot with its own duration.
    expect(MAM_LOOPING_BEHAVIORS).toContain('dangle')
    const added = MAM_BEHAVIORS.slice(14, 24).filter((b) => b !== 'dangle')
    expect(MAM_ONE_SHOTS.slice(3, 12)).toEqual(added)
    for (const kind of MAM_ONE_SHOTS)
      expect(MAM_ONE_SHOT_MS[kind]).toBeGreaterThan(0)
    expect(MAM_LOOPING_BEHAVIORS).not.toContain('nod')
  })

  it('serve the WASM of the installed runtime version', () => {
    const require = createRequire(import.meta.url)
    const runtimeDir = join(
      require.resolve('@rive-app/canvas-lite/package.json'),
      '..',
    )
    const { version } = require('@rive-app/canvas-lite/package.json') as {
      version: string
    }
    expect(MAM_ASSET.wasmUrl).toBe(`/mam/rive-lite-${version}.wasm`)
    expect(sha256(publicFile(MAM_ASSET.wasmUrl))).toBe(
      sha256(join(runtimeDir, 'rive.wasm')),
    )
  })
})
