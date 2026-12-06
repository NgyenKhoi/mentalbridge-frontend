// Ported from mentalbridge/features/mam/mam-party.ts; keep in sync.
// Mầm's party (persona day 14, owner 2026-12-02; docs/ADR_MAM_RIVE_V2_CONTRACT.md "Party scene"). When the user says the
// chặng feels lighter, she leaps across the screen, strikes a pose at each landing (the last one a moonwalk) while the
// owner's confetti (public/mam/mam-confetti.json) bursts over the page, and hops home. Pure: the travel controller
// samples `partyFrame`, the confetti layer plays `PARTY_CONFETTI`, and the variation's one-shots fire at `PARTY_STOPS`,
// all on the same clock.

import type { MamSceneFrame } from './mam-scenes'

export const MAM_PARTY = 'party'

type Point = Readonly<{ x: number; y: number }>

/** One stop: she lands at `at`, holds the pose until `until`, then takes off for the next one. */
const STOPS = [
  { at: 950, until: 2950, fx: 0.66, fy: 0.46, turns: 1 },
  { at: 3600, until: 5100, fx: 0.4, fy: 0.3, turns: 0 },
  // The moonwalk stop (owner 2026-12-02): she holds it for the whole 6.9 s glide, then hops straight home.
  { at: 5800, until: 12700, fx: 0.2, fy: 0.52, turns: -1 },
] as const
const CROUCH_MS = 250
const HOME_AT = 13500
export const PARTY_MS = 13850
/** She grows on the first leap and shrinks back on the last, so the party reads from across the screen. */
export const PARTY_GROW = 1.92

/** When each landing pose starts (the variation fires its one-shot then). */
export const PARTY_STOPS = STOPS.map((stop) => stop.at)

/** One confetti burst: the whole composition over the viewport from `at`, mirrored when `flip`. */
export type PartyConfetti = Readonly<{ at: number; flip: boolean }>

/** The confetti composition's length (126 frames at 25 fps). */
export const CONFETTI_MS = 5040

/**
 * A burst on each of the first two landings and two over the moonwalk, alternately mirrored. The party ends when she
 * is home (owner 2026-12-02): the confetti still falling then fades with the scene.
 */
export const PARTY_CONFETTI: readonly PartyConfetti[] = [
  STOPS[0].at,
  STOPS[1].at,
  STOPS[2].at,
  9100,
].map((at, i) => ({ at, flip: i % 2 === 1 }))

/** The look-back answer that starts the party: the chặng rated lighter, with no screening band moderate or above. */
export const isPartyAnswer = (detail: unknown) => {
  const answer = detail as
    | Readonly<{ kind?: unknown; value?: unknown; moderatePlus?: unknown }>
    | null
    | undefined
  return (
    answer?.kind === 'rating' &&
    answer.value === 'LIGHTER' &&
    answer.moderatePlus === false
  )
}

export type PartyPlan = Readonly<{
  /** Her box at each stop, as offsets from the dock (px). Index 0 is the dock itself. */
  spots: readonly Point[]
  /** Arc height of the leap into each spot (px above the higher end). */
  heights: readonly number[]
}>

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

/**
 * The route for this viewport. `dock` is her box at the dock (viewport px), `size` its side, `contentLeft` the left
 * edge of the page content (she stays right of the sidebar). Every spot keeps her whole box, and every arc's top, on screen.
 */
export function buildPartyPlan({
  vw,
  vh,
  dock,
  size,
  contentLeft = 0,
}: Readonly<{
  vw: number
  vh: number
  dock: Readonly<{ left: number; top: number }>
  size: number
  contentLeft?: number
}>): PartyPlan {
  const margin = 8
  const left = Math.min(contentLeft, vw - size - margin * 2)
  const width = vw - left
  // Her grown box (scaled about its centre, plus the landing squash) stays inside the viewport, with room for the arc.
  const grown = (size * (PARTY_GROW * 1.16 - 1)) / 2
  const minX = left + margin + grown
  const maxX = vw - size - margin - grown
  const minY = size * 0.5 + margin + grown
  const maxY = vh - size - margin - grown
  const spots: Point[] = [{ x: 0, y: 0 }]
  for (const stop of STOPS) {
    const x = clamp(left + width * stop.fx - size / 2, minX, maxX)
    const y = clamp(vh * stop.fy - size / 2, minY, maxY)
    spots.push({ x: x - dock.left, y: y - dock.top })
  }
  spots.push({ x: 0, y: 0 })
  // Each arc rises with the distance it covers, never above the top margin.
  const heights = spots.slice(1).map((to, i) => {
    const from = spots[i]!
    const distance = Math.hypot(to.x - from.x, to.y - from.y)
    const topOfBox = Math.min(from.y, to.y) + dock.top - grown
    return clamp(distance * 0.3 + 70, 48, Math.max(24, topOfBox - margin))
  })
  return { spots, heights }
}

const easeInOut = (t: number) =>
  t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2

/** A squash that eases back to round: 1 at the impact, 0 after `length` ms. */
const settle = (ms: number, length: number) =>
  ms < 0 || ms > length ? 0 : Math.pow(1 - ms / length, 2)

/** How much she has grown at `ms` (1 at the dock, `PARTY_GROW` from the first landing until the last leap). */
function growAt(ms: number) {
  const first = STOPS[0]
  const last = STOPS[STOPS.length - 1]!
  const up = easeInOut(clamp((ms - CROUCH_MS) / (first.at - CROUCH_MS), 0, 1))
  const down = easeInOut(
    clamp((ms - last.until) / (HOME_AT - last.until), 0, 1),
  )
  return 1 + (PARTY_GROW - 1) * up * (1 - down)
}

/** Her box at `ms`: a crouch at the dock, five leaps (two of them turn over), a squash on every landing, home at the end. */
export function partyFrame(plan: PartyPlan, ms: number): MamSceneFrame {
  const frame = partyMotion(plan, ms)
  const grow = growAt(ms)
  return grow === 1
    ? frame
    : { ...frame, sx: frame.sx * grow, sy: frame.sy * grow }
}

function partyMotion(plan: PartyPlan, ms: number): MamSceneFrame {
  const { spots, heights } = plan
  const home = { x: 0, y: 0, rot: 0, sx: 1, sy: 1 }
  if (ms <= 0 || ms >= PARTY_MS) return home
  if (ms < CROUCH_MS) {
    const k = Math.sin((Math.PI * ms) / CROUCH_MS) * 0.5
    return { ...home, sx: 1 + 0.1 * k, sy: 1 - 0.14 * k }
  }
  const takeoffs = [CROUCH_MS, ...STOPS.map((stop) => stop.until)]
  const landings = [...STOPS.map((stop) => stop.at), HOME_AT]
  for (let i = 0; i < landings.length; i += 1) {
    // Index i is the leap from spot i to spot i + 1, then the stand there.
    const from = spots[i]!
    const to = spots[i + 1]!
    if (ms >= takeoffs[i]! && ms < landings[i]!) {
      const p = (ms - takeoffs[i]!) / (landings[i]! - takeoffs[i]!)
      const along = easeInOut(p)
      const turns = i < STOPS.length ? STOPS[i]!.turns : 0
      const stretch = settle(ms - takeoffs[i]!, 120)
      return {
        x: from.x + (to.x - from.x) * along,
        y: from.y + (to.y - from.y) * along - heights[i]! * 4 * p * (1 - p),
        rot: turns * 360 * easeInOut(clamp((p - 0.15) / 0.7, 0, 1)),
        sx: 1 - 0.1 * stretch,
        sy: 1 + 0.14 * stretch,
      }
    }
    const landed = landings[i]!
    const leaves = i < STOPS.length ? STOPS[i]!.until : PARTY_MS
    if (ms >= landed && ms < leaves) {
      const squash = settle(ms - landed, i < STOPS.length ? 220 : 300)
      return {
        // `|| 0`: home is exactly (0, 0), never -0.
        x: to.x || 0,
        y: to.y || 0,
        rot: 0,
        sx: 1 + 0.16 * squash,
        sy: 1 - 0.2 * squash,
      }
    }
  }
  return home
}
