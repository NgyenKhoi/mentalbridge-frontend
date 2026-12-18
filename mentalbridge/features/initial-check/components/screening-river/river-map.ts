// Geometry of the screening river map (viewBox 0 0 640 700): two reaches, a bridge between them, a harbor,
// seeded bank decoration and the route planner for the boat. Pure and answer-free; the scene is decorative.

export const PHQ9_COUNT = 9
export const GAD7_COUNT = 7
export const RIVER_STATIONS = PHQ9_COUNT + GAD7_COUNT
export const VIEW_W = 640
export const VIEW_H = 700

export interface Pt {
  x: number
  y: number
}
export interface Frame extends Pt {
  ang: number
  nx: number
  ny: number
}
export interface Reach {
  d: string
  length: number
  at(l: number): Frame
}
/** Where the boat floats: a reach and a distance along it. */
export interface Pos {
  reach: 1 | 2
  l: number
}
export type Leg =
  | { kind: 'sail'; reach: 1 | 2; from: number; to: number }
  | { kind: 'walk'; pts: Pt[] }

type Seg = [Pt, Pt, Pt, Pt]
const p = (x: number, y: number): Pt => ({ x, y })

const SEGS_1: Seg[] = [
  [p(320, 96), p(170, 130), p(170, 175), p(300, 205)],
  [p(300, 205), p(430, 235), p(470, 265), p(340, 300)],
  [p(340, 300), p(210, 335), p(170, 335), p(205, 352)],
]
const SEGS_2: Seg[] = [
  [p(412, 418), p(520, 445), p(520, 490), p(372, 515)],
  [p(372, 515), p(224, 540), p(160, 558), p(250, 596)],
  [p(250, 596), p(340, 634), p(440, 636), p(336, 690)],
]

const STEPS_PER_SEG = 48

function bez([a, b, c, d]: Seg, t: number): Pt {
  const u = 1 - t
  return {
    x:
      u * u * u * a.x +
      3 * u * u * t * b.x +
      3 * u * t * t * c.x +
      t * t * t * d.x,
    y:
      u * u * u * a.y +
      3 * u * u * t * b.y +
      3 * u * t * t * c.y +
      t * t * t * d.y,
  }
}

function buildReach(segs: Seg[]): Reach {
  const table: Array<Pt & { l: number }> = []
  let acc = 0
  segs.forEach((seg, si) => {
    for (let i = si === 0 ? 0 : 1; i <= STEPS_PER_SEG; i++) {
      const q = bez(seg, i / STEPS_PER_SEG)
      const last = table[table.length - 1]
      if (last) acc += Math.hypot(q.x - last.x, q.y - last.y)
      table.push({ ...q, l: acc })
    }
  })
  const length = acc
  const d =
    `M${segs[0][0].x} ${segs[0][0].y}` +
    segs
      .map(([, b, c, e]) => ` C${b.x} ${b.y} ${c.x} ${c.y} ${e.x} ${e.y}`)
      .join('')
  return {
    d,
    length,
    at(l) {
      const target = Math.max(0, Math.min(length, l))
      let lo = 0
      let hi = table.length - 1
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1
        if (table[mid].l <= target) lo = mid
        else hi = mid
      }
      const a = table[lo]
      const b = table[hi]
      const span = b.l - a.l || 1
      const f = (target - a.l) / span
      const ang = Math.atan2(b.y - a.y, b.x - a.x)
      return {
        x: a.x + (b.x - a.x) * f,
        y: a.y + (b.y - a.y) * f,
        ang,
        nx: -Math.sin(ang),
        ny: Math.cos(ang),
      }
    },
  }
}

export const REACH_1 = buildReach(SEGS_1)
export const REACH_2 = buildReach(SEGS_2)
export const reachOf = (reach: 1 | 2) => (reach === 1 ? REACH_1 : REACH_2)

export const BRIDGE_START = p(212, 362)
export const BRIDGE_END = p(404, 410)
export const SIGN_1 = p(392, 78)
export const SIGN_2 = p(452, 392)
export const HARBOR = p(420, 676)

export const DOCK_1_L = REACH_1.length - 2
export const DOCK_2_L = 4
export const HARBOR_L = REACH_2.length - 8
export const dock1 = () => REACH_1.at(DOCK_1_L)
export const dock2 = () => REACH_2.at(DOCK_2_L)

/** Station i (0..15) sits on reach 1 for PHQ-9 and reach 2 for GAD-7. */
export function stationPos(step: number): Pos {
  const i = Math.max(0, Math.min(RIVER_STATIONS - 1, step))
  return i < PHQ9_COUNT
    ? { reach: 1, l: REACH_1.length * (0.06 + (0.8 * i) / (PHQ9_COUNT - 1)) }
    : {
        reach: 2,
        l:
          REACH_2.length *
          (0.13 + (0.72 * (i - PHQ9_COUNT)) / (GAD7_COUNT - 1)),
      }
}
export const stationFrame = (step: number) => {
  const pos = stationPos(step)
  return reachOf(pos.reach).at(pos.l)
}
export const HARBOR_POS: Pos = { reach: 2, l: HARBOR_L }

/** One questionnaire on its own: the map frames only its reach, so the river shows that part's stations. */
export type RiverPart = 'PHQ9' | 'GAD7'
export const PART_VIEWBOX: Record<RiverPart, string> = {
  PHQ9: '0 44 640 316',
  GAD7: '0 384 640 316',
}
/** The [first, end) station range a map draws. */
export const partStations = (part?: RiverPart): [number, number] =>
  part === 'PHQ9'
    ? [0, PHQ9_COUNT]
    : part === 'GAD7'
      ? [PHQ9_COUNT, RIVER_STATIONS]
      : [0, RIVER_STATIONS]
/** Stations are about this far apart on a reach; a sail of this length takes about a second. */
export const STATION_SPACING = REACH_1.length * (0.8 / (PHQ9_COUNT - 1))

/** Mầm's walking points between the two docks, over the bridge (never under it). */
export function walkPoints(forward: boolean): Pt[] {
  const a = dock1()
  const b = dock2()
  const pts = [
    p(a.x, a.y - 4),
    p(BRIDGE_START.x + 6, BRIDGE_START.y),
    p(BRIDGE_END.x - 6, BRIDGE_END.y),
    p(b.x, b.y - 4),
  ]
  return forward ? pts : pts.reverse()
}

const sail = (reach: 1 | 2, from: number, to: number): Leg[] =>
  Math.abs(to - from) < 0.5 ? [] : [{ kind: 'sail', reach, from, to }]

/** Same reach: one sail along the river. Across the parts: sail to the dock, walk the bridge, sail on. */
export function planRoute(from: Pos, to: Pos): Leg[] {
  if (from.reach === to.reach) return sail(to.reach, from.l, to.l)
  const forward = from.reach === 1
  return [
    ...sail(from.reach, from.l, forward ? DOCK_1_L : DOCK_2_L),
    { kind: 'walk', pts: walkPoints(forward) },
    ...sail(to.reach, forward ? DOCK_2_L : DOCK_1_L, to.l),
  ]
}

// ---------- seeded scenery ----------

let seed = 11
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

export interface Rock {
  x: number
  y: number
  rx: number
  ry: number
}
export const RAPIDS = { cx: 305, cy: 386, rx: 150, ry: 26 }
export const RAPIDS_ROCKS: Rock[] = Array.from({ length: 9 }, (_, k) => {
  const x = 180 + k * 30 + rnd() * 10
  const y = 380 + rnd() * 12
  return { x, y, rx: 7 + rnd() * 5, ry: 5 + rnd() * 3 }
})

export type DecoKind =
  'tree' | 'pine' | 'bamboo' | 'bush' | 'flowers' | 'rock' | 'reeds' | 'house'
export interface Deco {
  k: DecoKind
  x: number
  y: number
  s: number
  /** Animation delay in s for kinds that sway; null for the still ones. */
  sway: number | null
  /** Variant draws: tree [colour, ...blossom x/y], flowers [colour, ...x/y per flower]. */
  v: number[]
}

const SWAYING: DecoKind[] = ['tree', 'bamboo', 'reeds', 'pine']
const KINDS: DecoKind[] = [
  'tree',
  'tree',
  'pine',
  'bamboo',
  'bush',
  'flowers',
  'flowers',
  'rock',
  'reeds',
]

const riverSamples: Pt[] = []
for (const reach of [REACH_1, REACH_2])
  for (let l = 0; l <= reach.length; l += 6) riverSamples.push(reach.at(l))
const distRiver = (x: number, y: number) =>
  riverSamples.reduce((m, s) => Math.min(m, Math.hypot(s.x - x, s.y - y)), 1e9)

function variant(k: DecoKind): number[] {
  if (k === 'tree') {
    const v = [Math.floor(rnd() * 3)]
    if (rnd() > 0.5)
      for (let i = 0; i < 3; i++) v.push(-8 + rnd() * 16, -28 + rnd() * 16)
    return v
  }
  if (k === 'flowers') {
    const v = [Math.floor(rnd() * 4)]
    for (let i = 0; i < 5; i++) v.push(-9 + rnd() * 18, -3 - rnd() * 6)
    return v
  }
  return []
}

function buildDecorations(): Deco[] {
  const placed: Array<{ x: number; y: number; k: DecoKind }> = []
  let houses = 0
  // Both banks, never on the water, the rapids, the harbor or a signpost; at most three small houses.
  for (let tries = 0; tries < 900 && placed.length < 95; tries++) {
    const x = -220 + rnd() * 1080
    const y = 104 + rnd() * 590
    const dr = distRiver(x, y)
    if (dr < 40) continue
    if (Math.hypot((x - 305) / 1.2, (y - 386) * 2.2) < 175) continue
    if (
      Math.hypot(x - HARBOR.x, y - 670) < 70 ||
      Math.hypot(x - SIGN_2.x, y - 385) < 34 ||
      Math.hypot(x - SIGN_1.x, y - 70) < 40
    )
      continue
    if (placed.some((q) => Math.hypot(q.x - x, q.y - y) < 30)) continue
    let k: DecoKind =
      dr < 52
        ? rnd() > 0.5
          ? 'reeds'
          : 'rock'
        : KINDS[Math.floor(rnd() * KINDS.length)]
    if (dr > 90 && houses < 3 && rnd() > 0.9) {
      k = 'house'
      houses++
    }
    placed.push({ x, y, k })
  }
  return placed
    .sort((a, b) => a.y - b.y)
    .map(({ x, y, k }) => {
      const s = 0.9 + rnd() * 0.35
      const sway = SWAYING.includes(k) ? -rnd() * 4 : null
      return { k, x, y, s, sway, v: variant(k) }
    })
}

export const DECORATIONS = buildDecorations()

export const DUCKS = [
  {
    reach: 1 as const,
    base: REACH_1.length * 0.32,
    amp: 60,
    sp: 0.22,
    side: 13,
    ph: 0,
  },
  {
    reach: 1 as const,
    base: REACH_1.length * 0.36,
    amp: 58,
    sp: 0.22,
    side: 6,
    ph: 0.5,
  },
  {
    reach: 2 as const,
    base: REACH_2.length * 0.55,
    amp: 70,
    sp: 0.18,
    side: -12,
    ph: 0,
  },
]
export const BUTTERFLIES = [
  { x: 110, y: 250, color: '#ffb38a' },
  { x: 520, y: 330, color: '#c9a3ff' },
  { x: 130, y: 560, color: '#ff8fb5' },
  { x: 560, y: 560, color: '#ffd45c' },
]
export const FROG = (() => {
  const a = REACH_2.at(REACH_2.length * 0.42)
  return p(a.x - a.nx * 14, a.y - a.ny * 14)
})()
