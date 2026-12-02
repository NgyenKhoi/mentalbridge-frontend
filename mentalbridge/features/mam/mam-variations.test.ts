import { describe, expect, it } from 'vitest'

import {
  MAM_BEHAVIORS,
  MAM_LOOPING_BEHAVIORS,
  MAM_ONE_SHOT_MS,
  MAM_ONE_SHOTS,
  mamAssetServes,
} from './mam-contract'
import { MAM_INTENTS, type MamStep } from './mam-orchestrator'
import { CINEMATIC_MIN_MS, MAM_VARIATIONS, TIER_MAX_MS } from './mam-variations'

const v08Ids = new Set(MAM_BEHAVIORS.slice(28, 36))
const v09Ids = new Set(MAM_BEHAVIORS.slice(36))
const stateOf = (step: MamStep) =>
  'oneShot' in step ? step.oneShot : 'loop' in step ? step.loop : null

describe('Mầm variation catalogue', () => {
  it('has unique ids, every intent, and about a dozen new looks', () => {
    const ids = MAM_VARIATIONS.map((v) => v.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const intent of MAM_INTENTS)
      expect(MAM_VARIATIONS.some((v) => v.intent === intent)).toBe(true)
    const added = [
      'parachute',
      'plant_pot',
      'spin',
      'tiny_dance',
      'clap',
      'cheer_sign',
      'thumbs_up',
      'fist_pump',
      'sit_hug',
      'umbrella',
      'butterfly',
      'blanket_tuck',
      'moonwalk',
      'kpop_cheer',
      'kpop_cheer_happy',
    ]
    for (const id of added) expect(ids).toContain(id)
    // The existing looks are kept under the intents the brief names.
    for (const id of [
      'airplane',
      'happy',
      'celebrate_soft',
      'celebrate_hero',
      'nod',
      'gentle',
      'look_around',
      'stretch',
      'scratch',
      'drowsy_sleep',
    ])
      expect(ids).toContain(id)
  })

  it('keeps each tier inside its length: micro to 2 s, expressive to 5 s, cinematic 5 to 9 s', () => {
    for (const v of MAM_VARIATIONS) {
      expect(v.durationMs, v.id).toBeGreaterThan(0)
      expect(v.durationMs, v.id).toBeLessThanOrEqual(TIER_MAX_MS[v.tier])
      if (v.tier === 'cinematic')
        expect(v.durationMs, v.id).toBeGreaterThanOrEqual(CINEMATIC_MIN_MS)
    }
  })

  it('lets only micro and expressive looks onto QUIET routes; cinematic ones are FULL only (the welcome scenes, the moonwalk and the party)', () => {
    for (const v of MAM_VARIATIONS) {
      if (v.tier === 'cinematic') {
        expect(v.modes, v.id).toEqual(['full'])
        expect(v.intent, v.id).toBe(
          v.id === 'moonwalk' || v.id === 'party' ? 'CELEBRATE' : 'WELCOME',
        )
      }
    }
    // The dances of v0.9: the cheer is expressive and plays on QUIET routes too; the moonwalk is the hero celebration's long look.
    for (const id of ['kpop_cheer', 'kpop_cheer_happy']) {
      const v = MAM_VARIATIONS.find((x) => x.id === id)!
      expect([v.tier, v.modes, v.weight], id).toEqual([
        'expressive',
        ['full', 'quiet'],
        3,
      ])
    }
    // Owner animation map #65: the moonwalk was off until redone; v0.10 redoes it (side-on glide), so it is back at weight 2.
    const moonwalk = MAM_VARIATIONS.find((x) => x.id === 'moonwalk')!
    expect([moonwalk.gate, moonwalk.grade, moonwalk.weight]).toEqual([
      'festive',
      'hero',
      2,
    ])
    expect(MAM_BEHAVIORS).toContain('moonwalk')
    // Travel and wandering props stay on FULL routes.
    for (const id of ['spin', 'tiny_dance', 'butterfly'])
      expect(MAM_VARIATIONS.find((v) => v.id === id)!.modes).toEqual(['full'])
    // Owner, 2026-11-30: the journal's good-mood cheer and low-mood comfort play on /journal (QUIET): the sign,
    // the claps and the umbrella are there too.
    for (const id of ['cheer_sign', 'clap', 'celebrate_soft', 'umbrella'])
      expect(MAM_VARIATIONS.find((v) => v.id === id)!.modes, id).toEqual([
        'full',
        'quiet',
      ])
  })

  it('the idle glance and every REST look opt out of growing; the others in the tier list grow', () => {
    for (const id of ['look_around', 'drowsy_sleep', 'blanket_tuck']) {
      const v = MAM_VARIATIONS.find((x) => x.id === id)!
      expect(v.grow, id).toBe(false)
    }
    for (const id of [
      'spin',
      'tiny_dance',
      'clap',
      'celebrate_soft',
      'happy',
    ]) {
      const v = MAM_VARIATIONS.find((x) => x.id === id)!
      expect(v.tier, id).toBe('expressive')
      expect(v.grow, id).not.toBe(false)
    }
    // The sign reads on every screen now (a bigger board and text on the compact dock).
    expect(MAM_VARIATIONS.find((x) => x.id === 'cheer_sign')!.minViewport).toBe(
      0,
    )
  })

  it('grows the looks seen at the dock: spin, dance, clap, thumbs up, fist pump, sit hug, soft celebration, happy', () => {
    const expressive = MAM_VARIATIONS.filter(
      (v) => v.tier === 'expressive',
    ).map((v) => v.id)
    for (const id of [
      'spin',
      'tiny_dance',
      'clap',
      'thumbs_up',
      'fist_pump',
      'sit_hug',
      'celebrate_soft',
      'happy',
    ])
      expect(expressive, id).toContain(id)
    for (const id of ['nod', 'cheer_sign', 'listening'])
      expect(expressive, id).not.toContain(id)
  })

  it('declares minAsset v08 or v09 for exactly the looks that use a state with id 28 or up, by the newest id', () => {
    const uses = (v: (typeof MAM_VARIATIONS)[number], ids: Set<string>) =>
      v.steps.some((step) => {
        const state = stateOf(step)
        return state !== null && ids.has(state)
      })
    for (const v of MAM_VARIATIONS) {
      // A v0.8 scene (the parachute) is backed by `hang`, so the same rule holds; the pot by `pop_up`.
      if (uses(v, v09Ids)) expect(v.minAsset, v.id).toBe('v09')
      else if (uses(v, v08Ids)) expect(v.minAsset, v.id).toBe('v08')
      if (v.minAsset === 'v08')
        expect(uses(v, v08Ids) || v.steps.some((s) => 'prop' in s), v.id).toBe(
          true,
        )
      if (v.minAsset === 'v09') expect(uses(v, v09Ids), v.id).toBe(true)
    }
    expect(mamAssetServes('v08', 'v07')).toBe(false)
    expect(mamAssetServes('v07', 'v07')).toBe(true)
    expect(mamAssetServes('v08', 'v08')).toBe(true)
    expect(mamAssetServes('v09', 'v08')).toBe(false)
    expect(mamAssetServes('v08', 'v09')).toBe(true)
    expect(mamAssetServes('v09', 'v09')).toBe(true)
  })

  it('only uses states the contract knows, as the right kind, and one-shots fit their asset length', () => {
    for (const v of MAM_VARIATIONS) {
      for (const step of v.steps) {
        if ('oneShot' in step)
          expect(MAM_ONE_SHOTS as readonly string[], v.id).toContain(
            step.oneShot,
          )
        if ('loop' in step && step.loop !== null)
          expect(MAM_LOOPING_BEHAVIORS as readonly string[], v.id).toContain(
            step.loop,
          )
        expect(step.at, v.id).toBeGreaterThanOrEqual(0)
        expect(step.at, v.id).toBeLessThanOrEqual(v.durationMs)
        if ('oneShot' in step)
          expect(
            step.at + MAM_ONE_SHOT_MS[step.oneShot],
            v.id,
          ).toBeLessThanOrEqual(v.durationMs + 100)
      }
    }
  })

  it('removes every prop it shows, and no variation leaves a loop it set', () => {
    for (const v of MAM_VARIATIONS) {
      const shown = new Set(
        v.steps.flatMap((s) => ('prop' in s && s.show ? [s.prop] : [])),
      )
      const hidden = new Set(
        v.steps.flatMap((s) => ('prop' in s && !s.show ? [s.prop] : [])),
      )
      for (const prop of shown)
        expect(hidden.has(prop), `${v.id}:${prop}`).toBe(true)
      const concealed = v.steps.filter((s) => 'conceal' in s)
      if (concealed.length)
        expect(concealed.at(-1)).toMatchObject({ conceal: false })
    }
  })

  it('COMFORT on a QUIET route (the journal) can use the umbrella, not only the sit hug and the gentle look', () => {
    const quiet = MAM_VARIATIONS.filter(
      (v) => v.intent === 'COMFORT' && v.modes.includes('quiet'),
    ).map((v) => v.id)
    expect(quiet).toEqual(
      expect.arrayContaining(['gentle', 'sit_hug', 'umbrella']),
    )
  })

  it('the butterfly stays in the idle rotation at a fair weight (2 against 3), on FULL routes', () => {
    const idle = MAM_VARIATIONS.filter((v) => v.intent === 'IDLE')
    const butterfly = idle.find((v) => v.id === 'butterfly')!
    expect(butterfly.weight).toBeGreaterThanOrEqual(2)
    const total = idle.reduce((sum, v) => sum + v.weight, 0)
    expect(butterfly.weight / total).toBeGreaterThanOrEqual(0.15)
  })

  it('composes the owner-map looks from the existing kit, each only for its own trigger (exclusive)', () => {
    const steps = (id: string) =>
      MAM_VARIATIONS.find((v) => v.id === id)!.steps.map((s) =>
        'loop' in s
          ? `${s.at}:loop:${s.loop}`
          : 'oneShot' in s
            ? `${s.at}:shot:${s.oneShot}`
            : 'x',
      )
    // #34: sit hug, then gentle.
    expect(steps('sit_hug_gentle')).toEqual([
      '0:loop:sit_hug',
      '2000:loop:gentle',
    ])
    // #52: happy with a wave, then a pop up.
    expect(steps('welcome_back')).toEqual([
      '0:loop:happy',
      '0:shot:wave',
      '1800:shot:pop_up',
    ])
    // #36: the listening loop with a nod on top.
    expect(steps('listen_nod')).toEqual(['0:loop:listening', '0:shot:nod'])
    // The party (persona day 14): only the "Nhẹ hơn" look-back answer names it.
    for (const id of ['sit_hug_gentle', 'welcome_back', 'party'])
      expect(MAM_VARIATIONS.find((v) => v.id === id)!.exclusive, id).toBe(true)
    expect(MAM_VARIATIONS.filter((v) => v.exclusive).length).toBe(3)
  })

  it('a celebration answers each of its three grades', () => {
    for (const grade of ['light', 'soft', 'hero'] as const)
      expect(
        MAM_VARIATIONS.some(
          (v) => v.intent === 'CELEBRATE' && v.grade === grade,
        ),
        grade,
      ).toBe(true)
  })
})
