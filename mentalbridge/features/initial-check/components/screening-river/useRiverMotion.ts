'use client'

import { useEffect, useRef } from 'react'

import { BIRD_POOL, SPARK_POOL, type RiverRefs } from './RiverMap'
import {
  BUTTERFLIES,
  DOCK_1_L,
  DOCK_2_L,
  DUCKS,
  HARBOR,
  HARBOR_POS,
  REACH_1,
  REACH_2,
  STATION_SPACING,
  planRoute,
  reachOf,
  stationPos,
  type Leg,
  type Pos,
} from './river-map'

export type RiverEvent =
  | { type: 'walk'; forward: boolean }
  | { type: 'arrive'; target: number | 'harbor'; crossed: boolean }

export interface RiverMotionOptions {
  refs: RiverRefs
  stepIndex: number
  /** GAD-7 is being sent: the boat sails into the harbor. */
  finishing: boolean
  reducedMotion: boolean
  /** Resumed at GAD-7: the boat starts at the reach 2 dock and sails to station 1. */
  startAtDock: boolean
  /** Soft sparkles at the harbor; never while calm. */
  sparkles: boolean
  /** Mầm's feet in px relative to the stage, the boat's tilt in rad and the map scale. */
  onBoat: (x: number, y: number, tilt: number, zoom: number) => void
  onEvent: (event: RiverEvent) => void
}

type Side = 'r1' | 'walk' | 'r2'
interface Tween {
  t0: number | null
  ms: number
  step: (e: number) => void
  done: () => void
}
interface Motion {
  pos: Pos
  targetKey: string
  x: number
  y: number
  ang: number
  mode: 'idle' | 'sail' | 'walk'
  side: Side
  walkProgress: number
  tween: Tween | null
  token: number
  nextBird: number
  nextFish: number
  birds: Array<{ x: number; y: number; v: number } | null>
  fish: { x: number; y: number; ang: number; t: number; dir: 1 | -1 } | null
  ripples: Array<{ x: number; y: number; t: number } | null>
  sparks: Array<{
    x: number
    y: number
    vy: number
    ph: number
    life: number
  } | null>
}

const DEG = 180 / Math.PI
const ease = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v))
const sleep = (ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, ms))
const sideOf = (pos: Pos): Side => (pos.reach === 1 ? 'r1' : 'r2')

function initialMotion(stepIndex: number, startAtDock: boolean): Motion {
  const pos: Pos = startAtDock
    ? { reach: 2, l: DOCK_2_L }
    : stationPos(stepIndex)
  const a = reachOf(pos.reach).at(pos.l)
  return {
    pos,
    targetKey: startAtDock ? '' : String(stepIndex),
    x: a.x,
    y: a.y - 4,
    ang: a.ang,
    mode: 'idle',
    side: sideOf(pos),
    walkProgress: 0,
    tween: null,
    token: 0,
    nextBird: 1,
    nextFish: 2,
    birds: Array.from({ length: BIRD_POOL }, () => null),
    fish: null,
    ripples: [null, null],
    sparks: Array.from({ length: SPARK_POOL }, () => null),
  }
}

/**
 * Drives the river map without React renders: the boat along the reaches and across the bridge, the animals
 * and the harbor sparkles. Under reduced motion the boat snaps and no animal moves.
 */
export function useRiverMotion(options: RiverMotionOptions) {
  const opts = useRef(options)
  const motion = useRef<Motion | null>(null)

  useEffect(() => {
    opts.current = options
  })

  // One loop for everything that moves.
  useEffect(() => {
    const m = (motion.current ??= initialMotion(
      opts.current.stepIndex,
      opts.current.startAtDock,
    ))
    const rand = Math.random
    let raf = 0
    let last: number | null = null

    function layoutAnimals(t: number) {
      const { refs } = opts.current
      DUCKS.forEach((d, i) => {
        const g = refs.ducks[i]
        if (!g) return
        const l = d.base + Math.sin(t * d.sp + d.ph) * d.amp
        const a = reachOf(d.reach).at(l)
        const dir = Math.cos(t * d.sp + d.ph) >= 0 ? 1 : -1
        g.setAttribute(
          'transform',
          `translate(${(a.x + a.nx * d.side).toFixed(1)} ${(a.y + a.ny * d.side + Math.sin(t * 2 + d.base) * 0.8).toFixed(1)}) rotate(${(a.ang * DEG + (dir < 0 ? 180 : 0)).toFixed(1)}) scale(1 ${dir < 0 ? -1 : 1})`,
        )
      })
      BUTTERFLIES.forEach((b, k) => {
        const part = refs.butterflies[k]
        if (!part.g || !part.w1 || !part.w2) return
        const ph = k * 1.7
        const s = 0.35 + 0.65 * Math.abs(Math.sin(t * 13 + ph))
        part.g.setAttribute(
          'transform',
          `translate(${(b.x + Math.sin(t * 1.1 + ph) * 22).toFixed(1)} ${(b.y + Math.sin(t * 1.9 + ph) * 12).toFixed(1)})`,
        )
        part.w1.setAttribute('rx', String(3.5 * s))
        part.w2.setAttribute('rx', String(3.5 * s))
        part.w1.setAttribute('cx', String(-3 * s))
        part.w2.setAttribute('cx', String(3 * s))
      })
    }

    function ripple(x: number, y: number) {
      const slot = m.ripples.findIndex((r) => r === null)
      if (slot >= 0) m.ripples[slot] = { x, y, t: 0 }
    }

    function animateWildlife(dt: number, t: number) {
      const { refs } = opts.current
      layoutAnimals(t)

      if ((m.nextBird -= dt) <= 0) {
        const free = m.birds.findIndex((b) => b === null)
        if (free >= 0)
          m.birds[free] = { x: -240, y: 14 + rand() * 36, v: 38 + rand() * 14 }
        m.nextBird = 7 + rand() * 6
      }
      m.birds.forEach((b, i) => {
        const slot = refs.birds[i]
        if (!slot.g) return
        if (!b) return slot.g.setAttribute('visibility', 'hidden')
        b.x += b.v * dt
        slot.g.setAttribute('visibility', 'visible')
        slot.wings.forEach((w, k) => {
          const flap = Math.sin(t * 9 + k) * 4
          const x = b.x - k * 16
          const y = b.y + (k % 2) * 8
          w?.setAttribute(
            'd',
            `M${x - 6} ${y - flap} Q${x - 3} ${y - 1} ${x} ${y} Q${x + 3} ${y - 1} ${x + 6} ${y - flap}`,
          )
        })
        if (b.x > 900) m.birds[i] = null
      })

      if (!m.fish && (m.nextFish -= dt) <= 0) {
        const reach = rand() > 0.5 ? REACH_1 : REACH_2
        const a = reach.at(reach.length * (0.15 + rand() * 0.7))
        m.fish = {
          x: a.x,
          y: a.y,
          ang: a.ang,
          t: 0,
          dir: rand() > 0.5 ? 1 : -1,
        }
        m.nextFish = 2.4 + rand() * 2.4
      }
      const fish = m.fish
      if (refs.fish) {
        if (!fish) refs.fish.setAttribute('visibility', 'hidden')
        else {
          if (fish.t === 0) ripple(fish.x, fish.y + 2)
          fish.t += dt / 0.9
          const p = Math.min(1, fish.t)
          const x = fish.x + Math.cos(fish.ang) * (p - 0.5) * 34 * fish.dir
          const y =
            fish.y +
            Math.sin(fish.ang) * (p - 0.5) * 34 * fish.dir -
            Math.sin(Math.PI * p) * 20
          refs.fish.setAttribute('visibility', 'visible')
          refs.fish.setAttribute(
            'transform',
            `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(fish.ang * DEG + (fish.dir < 0 ? 180 : 0) + (p - 0.5) * 110 * fish.dir).toFixed(1)}) scale(${fish.dir < 0 ? '1 -1' : '1 1'})`,
          )
          if (p >= 1) {
            ripple(x, y + 2)
            m.fish = null
          }
        }
      }
      m.ripples.forEach((r, i) => {
        const el = refs.ripples[i]
        if (!el) return
        if (!r) return el.setAttribute('opacity', '0')
        r.t += dt / 0.7
        el.setAttribute('cx', r.x.toFixed(1))
        el.setAttribute('cy', r.y.toFixed(1))
        el.setAttribute('r', String(2 + r.t * 14))
        el.setAttribute('opacity', String(Math.max(0, 1 - r.t)))
        if (r.t >= 1) m.ripples[i] = null
      })
    }

    function animateSparks(dt: number, t: number) {
      const { refs } = opts.current
      m.sparks.forEach((s, i) => {
        const el = refs.sparks[i]
        if (!el || !s) return
        s.life -= dt
        s.y += s.vy * dt
        el.setAttribute('cx', (s.x + Math.sin(t * 2 + s.ph) * 6).toFixed(1))
        el.setAttribute('cy', s.y.toFixed(1))
        el.setAttribute(
          'opacity',
          String(
            Math.max(0, Math.min(1, s.life)) *
              (0.5 + 0.5 * Math.sin(t * 6 + s.ph)),
          ),
        )
        if (s.life <= 0) {
          el.setAttribute('opacity', '0')
          m.sparks[i] = null
        }
      })
    }

    function placeBoat(t: number, calmBob: boolean) {
      const { refs, onBoat } = opts.current
      const bob = calmBob ? Math.sin(t * 2.2) * 1.4 : 0
      const walking = m.mode === 'walk'
      refs.boat?.setAttribute('visibility', walking ? 'hidden' : 'visible')
      refs.boat?.setAttribute(
        'transform',
        `translate(${m.x.toFixed(1)} ${(m.y + bob).toFixed(1)}) rotate(${(m.ang * DEG * 0.12).toFixed(1)})`,
      )
      refs.hull?.setAttribute('fill', m.side === 'r2' ? '#c98a2c' : '#1e7a52')
      refs.parked?.setAttribute('opacity', m.side === 'r1' ? '0' : '1')
      refs.waiting?.setAttribute('opacity', m.side === 'r2' ? '0' : '1')

      const svg = refs.svg
      const stage = svg?.parentElement
      const ctm = svg?.getScreenCTM?.()
      if (!svg || !stage || !ctm) return
      const box = stage.getBoundingClientRect()
      const fx = m.x
      const fy = m.y + bob + 2
      onBoat(
        ctm.a * fx + ctm.c * fy + ctm.e - box.left,
        ctm.b * fx + ctm.d * fy + ctm.f - box.top,
        walking ? 0 : m.ang * 0.12,
        ctm.a,
      )
    }

    function frame(now: number) {
      const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000)
      last = now
      const t = now / 1000
      const tween = m.tween
      if (tween) {
        tween.t0 ??= now
        const p = Math.min(1, (now - tween.t0) / tween.ms)
        tween.step(ease(p))
        if (p >= 1) {
          m.tween = null
          tween.done()
        }
      }
      const reduced = opts.current.reducedMotion
      if (!reduced) {
        animateWildlife(dt, t)
        animateSparks(dt, t)
      }
      placeBoat(t, !reduced && !m.tween)
      raf = requestAnimationFrame(frame)
    }

    layoutAnimals(0)
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  // The boat follows the step: along the river, over the bridge between the parts, into the harbor to finish.
  const { stepIndex, finishing } = options
  useEffect(() => {
    const m = (motion.current ??= initialMotion(
      opts.current.stepIndex,
      opts.current.startAtDock,
    ))
    const key = finishing ? 'harbor' : String(stepIndex)
    if (m.targetKey === key) return
    m.targetKey = key
    const target = finishing ? HARBOR_POS : stationPos(stepIndex)
    const token = ++m.token
    const reduced = opts.current.reducedMotion

    const run = (ms: number, step: (e: number) => void) =>
      new Promise<void>((resolve) => {
        if (reduced) {
          step(1)
          return resolve()
        }
        m.tween = { t0: null, ms, step, done: resolve }
      })
    const at = (pos: Pos) => {
      const a = reachOf(pos.reach).at(pos.l)
      m.pos = pos
      m.x = a.x
      m.y = a.y - 4
      m.ang = a.ang
    }

    // Interrupted on the bridge: she is put on the nearer dock.
    m.tween?.done()
    m.tween = null
    if (m.mode === 'walk') {
      at(
        m.walkProgress < 0.5
          ? { reach: 1, l: DOCK_1_L }
          : { reach: 2, l: DOCK_2_L },
      )
      m.side = sideOf(m.pos)
    }
    m.mode = 'sail'
    const legs: Leg[] = planRoute(m.pos, target)
    const crossed = legs.some((leg) => leg.kind === 'walk')

    ;(async () => {
      for (const leg of legs) {
        if (token !== m.token) return
        if (leg.kind === 'sail') {
          m.mode = 'sail'
          m.side = leg.reach === 1 ? 'r1' : 'r2'
          const ms = clamp(
            (1000 * Math.abs(leg.to - leg.from)) / STATION_SPACING,
            450,
            1150,
          )
          await run(ms, (e) =>
            at({ reach: leg.reach, l: leg.from + (leg.to - leg.from) * e }),
          )
        } else {
          const forward = leg.pts[0].x < leg.pts[leg.pts.length - 1].x
          opts.current.onEvent({ type: 'walk', forward })
          if (!reduced) await sleep(300)
          if (token !== m.token) return
          m.mode = 'walk'
          m.side = 'walk'
          m.ang = 0
          for (let s = 0; s < leg.pts.length - 1; s++) {
            const from = leg.pts[s]
            const to = leg.pts[s + 1]
            const d = Math.hypot(to.x - from.x, to.y - from.y)
            await run(d * 9, (e) => {
              m.x = from.x + (to.x - from.x) * e
              m.y =
                from.y +
                (to.y - from.y) * e -
                Math.abs(Math.sin((e * d) / 7)) * 3.5
              m.walkProgress = (s + e) / (leg.pts.length - 1)
            })
            if (token !== m.token) return
          }
        }
      }
      if (token !== m.token) return
      at(target)
      m.mode = 'idle'
      m.side = sideOf(target)
      if (finishing && opts.current.sparkles && !reduced) {
        m.sparks.forEach((_, i) => {
          m.sparks[i] = {
            x: HARBOR.x + (Math.random() - 0.5) * 120,
            y: 640 + (Math.random() - 0.5) * 60,
            vy: -6 - Math.random() * 10,
            ph: Math.random() * 6,
            life: 4 + Math.random() * 3,
          }
        })
      }
      opts.current.onEvent({
        type: 'arrive',
        target: finishing ? 'harbor' : stepIndex,
        crossed,
      })
    })()
    // Options other than the step are read through `opts`, so only the step restarts the route.
  }, [stepIndex, finishing])
}
