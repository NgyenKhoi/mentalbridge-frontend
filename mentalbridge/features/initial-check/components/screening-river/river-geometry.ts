// Geometry and motion of the screening river (2D). Ported from the AI Studio reference; the scene is
// decorative, so nothing here reads an answer value.

export const PHQ9_COUNT = 9
export const GAD7_COUNT = 7
export const RIVER_STATIONS = PHQ9_COUNT + GAD7_COUNT

export type RiverActionStyle =
  | 'gentle_glide'
  | 'oar_wave'
  | 'spin_eddy'
  | 'skiff_hop'
  | 'lean_carve'
  | 'fork_bridge_glide'

export interface RiverPaletteColors {
  skyTopHex: string
  skyHex: string
  waterHex: string
  waterDeepHex: string
  waterLightHex: string
  bankHex: string
  lanternHex: string
  lotusHex: string
  ringActiveHex: string
}

export interface River2DWaypoint {
  index: number
  instrument: 'PHQ9' | 'GAD7'
  x: number
  yOffset: number // from the water centreline (negative is up)
  isForkLanding: boolean
}

export interface River2DMotionSample {
  x: number
  yOffset: number
  tiltRad: number
  scaleX: number
  scaleY: number
  spinAngleRad: number
  paddlePhase: number
  wakeIntensity: number
}

/** 16 stations from west to east: a winding PHQ-9 creek, then GAD-7 past the fork bridge. */
export function buildRiver2DWaypoints(
  totalSteps = RIVER_STATIONS,
): River2DWaypoint[] {
  const nodes: River2DWaypoint[] = []
  for (let i = 0; i < totalSteps; i++) {
    const isGad = i >= PHQ9_COUNT
    // Extra breath at the PHQ-9 -> GAD-7 fork (index 8 -> 9).
    const x = 180 + i * 168 + (isGad ? 70 : 0)
    let yOffset: number
    if (!isGad) {
      const t = i / Math.max(1, PHQ9_COUNT - 1)
      yOffset = Math.sin(t * Math.PI * 1.65) * 44
    } else {
      const u = (i - PHQ9_COUNT) / Math.max(1, totalSteps - PHQ9_COUNT - 1)
      yOffset = 34 + Math.sin(u * Math.PI * 1.45) * 38
    }
    nodes.push({
      index: i,
      instrument: isGad ? 'GAD7' : 'PHQ9',
      x: Number(x.toFixed(2)),
      yOffset: Number(yOffset.toFixed(2)),
      isForkLanding: i === PHQ9_COUNT - 1 || i === PHQ9_COUNT,
    })
  }
  return nodes
}

/** The quiet upper creek that splits off between station 9 and 10 (the bridge crosses it). */
export function buildRiver2DForkCreek(nodes: River2DWaypoint[]) {
  const junction = nodes[PHQ9_COUNT - 1] ?? nodes[0]
  if (!junction) return []
  return [
    { x: junction.x + 12, yOffset: junction.yOffset },
    { x: junction.x + 120, yOffset: junction.yOffset - 52 },
    { x: junction.x + 255, yOffset: junction.yOffset - 86 },
  ]
}

const SAIL_CYCLE: RiverActionStyle[] = [
  'gentle_glide',
  'oar_wave',
  'spin_eddy',
  'skiff_hop',
  'lean_carve',
]

/** Style of one sail. Going back is always a gentle glide; finishing is no celebration, so it is one too. */
export function getRiverActionForTransition(
  fromIndex: number,
  toIndex: number,
): RiverActionStyle {
  if (toIndex < fromIndex) return 'gentle_glide'
  if (fromIndex <= PHQ9_COUNT - 1 && toIndex >= PHQ9_COUNT)
    return 'fork_bridge_glide'
  return SAIL_CYCLE[Math.abs(toIndex) % SAIL_CYCLE.length]
}

export function getRiverActionDurationSec(
  style: RiverActionStyle,
  stepDistance = 1,
): number {
  const distBoost = Math.min(0.28, Math.max(0, stepDistance - 1) * 0.08)
  switch (style) {
    case 'fork_bridge_glide':
      return 1.08 + distBoost
    case 'spin_eddy':
      return 0.88 + distBoost
    case 'lean_carve':
      return 0.84 + distBoost
    default:
      return 0.72 + distBoost
  }
}

export function sampleRiver2DMotion(
  from: { x: number; yOffset: number },
  to: { x: number; yOffset: number },
  rawProgress: number,
  style: RiverActionStyle,
): River2DMotionSample {
  const t = Math.max(0, Math.min(1, rawProgress))
  const smooth = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2

  const dx = to.x - from.x
  const dy = to.yOffset - from.yOffset
  const x = from.x + dx * smooth
  let yOffset = from.yOffset + dy * smooth

  let tiltRad =
    Math.atan2(dy, Math.max(40, Math.abs(dx))) * 0.45 * Math.sin(Math.PI * t)
  let scaleX = 1
  let scaleY = 1
  let spinAngleRad = 0
  let paddlePhase = t * Math.PI * 4
  let wakeIntensity = Math.sin(Math.PI * t)

  if (style === 'gentle_glide') {
    yOffset += Math.sin(t * Math.PI * 2) * 5
  } else if (style === 'oar_wave') {
    paddlePhase = t * Math.PI * 7
    tiltRad += Math.sin(t * Math.PI * 3) * 0.06
  } else if (style === 'spin_eddy') {
    spinAngleRad = smooth * Math.PI * 2
    yOffset -= Math.sin(Math.PI * t) * 14
    wakeIntensity = 1.25
  } else if (style === 'skiff_hop') {
    const hop = Math.abs(Math.sin(t * Math.PI * 2))
    yOffset -= hop * 34
    scaleY =
      1 +
      hop * 0.14 -
      (t > 0.88 ? Math.sin(((t - 0.88) / 0.12) * Math.PI) * 0.12 : 0)
    scaleX = 1 / Math.sqrt(Math.max(0.75, scaleY))
    tiltRad -= Math.cos(t * Math.PI * 2) * 0.14
  } else if (style === 'lean_carve') {
    yOffset += Math.sin(t * Math.PI * 2) * 26
    tiltRad += Math.cos(t * Math.PI * 2) * 0.18
    wakeIntensity = 1.15
  } else if (style === 'fork_bridge_glide') {
    yOffset -= Math.sin(Math.PI * t) * 12
    paddlePhase = t * Math.PI * 5
    wakeIntensity = 1.3
  }

  return {
    x: Number(x.toFixed(2)),
    yOffset: Number(yOffset.toFixed(2)),
    tiltRad: Number(tiltRad.toFixed(4)),
    scaleX: Number(scaleX.toFixed(4)),
    scaleY: Number(scaleY.toFixed(4)),
    spinAngleRad: Number(spinAngleRad.toFixed(4)),
    paddlePhase: Number(paddlePhase.toFixed(4)),
    wakeIntensity: Number(wakeIntensity.toFixed(4)),
  }
}

// Saturated, sunlit zones: deeper water with lighter highlight bands, warm banks, red and amber lanterns.
const RIVER_ZONE_PALETTES: RiverPaletteColors[] = [
  {
    skyTopHex: '#69c6ef',
    skyHex: '#e4f7ee',
    waterHex: '#1fa3b8',
    waterDeepHex: '#0b7a98',
    waterLightHex: '#7fe3e0',
    bankHex: '#c9e37e',
    lanternHex: '#ee4638',
    lotusHex: '#ff8fb5',
    ringActiveHex: '#0f9d6e',
  },
  {
    skyTopHex: '#5cc0ee',
    skyHex: '#e6f8e3',
    waterHex: '#18a6a6',
    waterDeepHex: '#08786f',
    waterLightHex: '#76e6cf',
    bankHex: '#bfe070',
    lanternHex: '#f0592f',
    lotusHex: '#ff7fae',
    ringActiveHex: '#0b8f5f',
  },
  {
    skyTopHex: '#7ec8ea',
    skyHex: '#fff1cd',
    waterHex: '#1e9fb4',
    waterDeepHex: '#0d7391',
    waterLightHex: '#8fe6dc',
    bankHex: '#e5de72',
    lanternHex: '#f4902a',
    lotusHex: '#ff9bb8',
    ringActiveHex: '#d97706',
  },
  {
    skyTopHex: '#4fa6ec',
    skyHex: '#e0f1fb',
    waterHex: '#2490d6',
    waterDeepHex: '#1565b0',
    waterLightHex: '#82d4f4',
    bankHex: '#b4de80',
    lanternHex: '#e8453c',
    lotusHex: '#f48fc8',
    ringActiveHex: '#1d7fc4',
  },
  {
    skyTopHex: '#76b6ec',
    skyHex: '#ffe6bd',
    waterHex: '#229cc0',
    waterDeepHex: '#117496',
    waterLightHex: '#8ee0e6',
    bankHex: '#e8d878',
    lanternHex: '#f26a2a',
    lotusHex: '#ffa6bd',
    ringActiveHex: '#e08a12',
  },
]

export function getRiverPalette(
  stepIndex: number,
  totalSteps = RIVER_STATIONS,
): RiverPaletteColors {
  if (stepIndex <= 2) return RIVER_ZONE_PALETTES[0]
  if (stepIndex <= 6) return RIVER_ZONE_PALETTES[1]
  if (stepIndex <= 9) return RIVER_ZONE_PALETTES[2]
  if (stepIndex < totalSteps - 2) return RIVER_ZONE_PALETTES[3]
  return RIVER_ZONE_PALETTES[4]
}
