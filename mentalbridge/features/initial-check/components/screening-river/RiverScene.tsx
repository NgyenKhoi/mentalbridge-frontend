'use client'

import { useEffect, useRef } from 'react'

import {
  buildRiver2DForkCreek,
  buildRiver2DWaypoints,
  getRiverActionDurationSec,
  getRiverActionForTransition,
  getRiverPalette,
  sampleRiver2DMotion,
  type River2DWaypoint,
  type RiverActionStyle,
  type RiverPaletteColors,
} from './river-geometry'

export interface RiverSceneProps {
  /** 0..15: the station the boat sits at. */
  stepIndex: number
  /** Stations whose question has any answer; every value looks the same. */
  answered: readonly number[]
  reducedMotion: boolean
  /** The boat's deck in CSS pixels inside the scene; the host moves Mầm with it (no React render per frame). */
  onBoat: (x: number, y: number, tiltRad: number, zoom: number) => void
  /** No 2D context: the host keeps its gradient and Mầm; answering is never blocked. */
  onUnavailable: () => void
}

type Pt = { x: number; y: number }
type Ctx = CanvasRenderingContext2D
type Sprite = {
  c: HTMLCanvasElement
  w: number
  h: number
  ox: number
  oy: number
}

interface Ripple {
  x: number
  y: number
  radius: number
  maxRadius: number
  alpha: number
  color: string
}
interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  color: string
}
interface Fish {
  x0: number
  y0: number
  dir: number
  t: number
}
interface Flock {
  x: number
  y: number
}

const MAX_PARTICLES = 48
const MAX_RIPPLES = 12
const FRAME_MS = 24 // about 40 fps: the motion is slow, so a lighter loop is enough

function parseColorRgb(color: string): [number, number, number] {
  if (color.startsWith('rgb')) {
    const match = color.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/)
    if (match) return [Number(match[1]), Number(match[2]), Number(match[3])]
  }
  const num = parseInt(color.replace('#', ''), 16)
  if (Number.isNaN(num)) return [226, 239, 231]
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

function lerpColor(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseColorRgb(a)
  const [br, bg, bb] = parseColorRgb(b)
  return `rgb(${Math.round(ar + (br - ar) * t)}, ${Math.round(ag + (bg - ag) * t)}, ${Math.round(ab + (bb - ab) * t)})`
}

function withAlpha(color: string, alpha: number): string {
  const [r, g, b] = parseColorRgb(color)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function traceSmoothSpline(ctx: Ctx, pts: Pt[]) {
  if (pts.length === 0) return
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 0; i < pts.length - 1; i++) {
    const curr = pts[i]
    const next = pts[i + 1]
    ctx.quadraticCurveTo(
      curr.x,
      curr.y,
      (curr.x + next.x) * 0.5,
      (curr.y + next.y) * 0.5,
    )
  }
  const last = pts[pts.length - 1]
  ctx.lineTo(last.x, last.y)
}

function makeSprite(
  w: number,
  h: number,
  ox: number,
  oy: number,
  scale: number,
  draw: (ctx: Ctx) => void,
): Sprite | null {
  const c = document.createElement('canvas')
  c.width = Math.ceil(w * scale)
  c.height = Math.ceil(h * scale)
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.scale(scale, scale)
  ctx.translate(ox, oy)
  draw(ctx)
  return { c, w, h, ox, oy }
}

function blit(ctx: Ctx, sp: Sprite | null, x: number, y: number, s = 1) {
  if (sp) ctx.drawImage(sp.c, x - sp.ox * s, y - sp.oy * s, sp.w * s, sp.h * s)
}

// ---- static sprites, drawn once into offscreen canvases ---------------------------------------------

function drawTree(ctx: Ctx) {
  ctx.fillStyle = '#8a5a34'
  ctx.beginPath()
  ctx.moveTo(-5, 0)
  ctx.lineTo(-3, -34)
  ctx.lineTo(3, -34)
  ctx.lineTo(5, 0)
  ctx.fill()
  const puffs = [
    { x: 0, y: -46, r: 23, c: '#3fa65a' },
    { x: -15, y: -40, r: 17, c: '#58bf6c' },
    { x: 15, y: -41, r: 18, c: '#58bf6c' },
    { x: 3, y: -58, r: 16, c: '#7ad486' },
  ]
  puffs.forEach((p) => {
    ctx.fillStyle = p.c
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
    ctx.fill()
  })
  ctx.fillStyle = '#ffb3c8'
  ;[
    [-10, -50],
    [9, -46],
    [2, -62],
    [-18, -38],
  ].forEach(([x, y]) => {
    ctx.beginPath()
    ctx.arc(x, y, 2.6, 0, Math.PI * 2)
    ctx.fill()
  })
}

function drawBamboo(ctx: Ctx) {
  ;[
    { dx: -10, h: 68, tilt: -0.07 },
    { dx: 0, h: 86, tilt: 0.03 },
    { dx: 11, h: 60, tilt: 0.1 },
  ].forEach((s) => {
    ctx.save()
    ctx.translate(s.dx, 0)
    ctx.rotate(s.tilt)
    ctx.strokeStyle = '#55a850'
    ctx.lineWidth = 4.5
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(0, -s.h)
    ctx.stroke()
    ctx.strokeStyle = '#b6e07a'
    ctx.lineWidth = 1.6
    for (let ny = -18; ny > -s.h; ny -= 18) {
      ctx.beginPath()
      ctx.moveTo(-3, ny)
      ctx.lineTo(3, ny)
      ctx.stroke()
    }
    ctx.fillStyle = '#4fb85c'
    ctx.beginPath()
    ctx.ellipse(0, -s.h - 4, 15, 9, -0.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#7fd56e'
    ctx.beginPath()
    ctx.ellipse(7, -s.h - 10, 11, 7, 0.35, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  })
}

function drawStoneLantern(ctx: Ctx) {
  ctx.fillStyle = '#ece4d0'
  ctx.fillRect(-10, -5, 20, 5)
  ctx.fillRect(-3.5, -24, 7, 19)
  ctx.fillStyle = '#ffb347'
  ctx.beginPath()
  ctx.arc(0, -29, 6, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#c0392b'
  ctx.beginPath()
  ctx.moveTo(-14, -33)
  ctx.lineTo(0, -44)
  ctx.lineTo(14, -33)
  ctx.closePath()
  ctx.fill()
}

function drawCloud(ctx: Ctx) {
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(-36, 12)
  ctx.bezierCurveTo(-44, 12, -46, -2, -32, -4)
  ctx.bezierCurveTo(-28, -20, -6, -24, 6, -12)
  ctx.bezierCurveTo(18, -22, 38, -14, 38, 0)
  ctx.bezierCurveTo(48, 2, 46, 12, 34, 12)
  ctx.closePath()
  ctx.fill()
}

/**
 * Wooden footbridge across the main river, seen from above: the deck runs from the far bank to the near one.
 * It is drawn on the front canvas, above Mầm, so the boat passes under it between PHQ-9 and GAD-7.
 */
function drawDeckBridge(ctx: Ctx, cx: number, cy: number) {
  const half = 30
  const top = cy - 112
  const bottom = cy + 112
  // the deck bows out a little mid-river, so it reads as an arch
  const edge = (side: -1 | 1, y: number) =>
    cx + side * (half + Math.sin(((y - top) / (bottom - top)) * Math.PI) * 7)
  const outline = () => {
    ctx.beginPath()
    for (let y = top; y <= bottom; y += 8) ctx.lineTo(edge(-1, y), y)
    for (let y = bottom; y >= top; y -= 8) ctx.lineTo(edge(1, y), y)
    ctx.closePath()
  }
  ctx.fillStyle = '#b97b45'
  outline()
  ctx.fill()
  ctx.save()
  outline()
  ctx.clip()
  // planks, lighter at the crown of the arch
  for (let y = top + 6; y < bottom; y += 10) {
    const crown = Math.sin(((y - top) / (bottom - top)) * Math.PI)
    ctx.fillStyle = lerpColor('#c8935e', '#e2b583', crown * 0.8)
    ctx.fillRect(cx - half - 8, y - 4, half * 2 + 16, 8)
  }
  ctx.restore()
  // rails and posts on both sides
  ;([-1, 1] as const).forEach((side) => {
    ctx.strokeStyle = '#7a4a26'
    ctx.lineWidth = 3
    for (let y = top + 4; y <= bottom - 4; y += 26) {
      const x = edge(side, y)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + side * 3, y - 9)
      ctx.stroke()
    }
    ctx.strokeStyle = '#a8663a'
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    ctx.beginPath()
    for (let y = top; y <= bottom; y += 8)
      ctx.lineTo(edge(side, y) + side * 3, y - 9)
    ctx.stroke()
    // red lanterns at both ends of the rail
    ;[top + 4, bottom - 4].forEach((y) => {
      ctx.fillStyle = '#ee4638'
      ctx.beginPath()
      ctx.arc(edge(side, y) + side * 3, y - 14, 5, 0, Math.PI * 2)
      ctx.fill()
    })
  })
}

function balloonPainter(stripeA: string, stripeB: string) {
  return (ctx: Ctx) => {
    // ropes and basket
    ctx.strokeStyle = 'rgba(92, 64, 40, 0.8)'
    ctx.lineWidth = 1
    ;[-7, 7].forEach((dx) => {
      ctx.beginPath()
      ctx.moveTo(dx * 1.4, 4)
      ctx.lineTo(dx * 0.6, 18)
      ctx.stroke()
    })
    ctx.fillStyle = '#8c5a30'
    ctx.fillRect(-6, 17, 12, 8)
    // striped envelope
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(-10, 4)
    ctx.bezierCurveTo(-26, -8, -22, -38, 0, -38)
    ctx.bezierCurveTo(22, -38, 26, -8, 10, 4)
    ctx.closePath()
    ctx.clip()
    for (let k = -3; k <= 3; k++) {
      ctx.fillStyle = k % 2 === 0 ? stripeA : stripeB
      ctx.fillRect(k * 7 - 3.5, -40, 7, 46)
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)'
    ctx.fillRect(-24, -40, 14, 46)
    ctx.restore()
  }
}

function drawPier(ctx: Ctx) {
  ctx.fillStyle = '#7a4a26'
  ;[-44, -16, 12, 40].forEach((px) => ctx.fillRect(px, -4, 6, 34))
  ctx.fillStyle = '#c28a55'
  ctx.fillRect(-52, -12, 112, 10)
  ctx.strokeStyle = '#8c5a30'
  ctx.lineWidth = 1.4
  for (let px = -40; px < 60; px += 14) {
    ctx.beginPath()
    ctx.moveTo(px, -12)
    ctx.lineTo(px, -2)
    ctx.stroke()
  }
  ctx.strokeStyle = '#d9c39a'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(40, -12)
  ctx.quadraticCurveTo(52, -2, 58, 14)
  ctx.stroke()
}

function drawBoathouse(ctx: Ctx) {
  // dock
  ctx.fillStyle = '#7a4a26'
  ;[-20, 14, 48, 82].forEach((px) => ctx.fillRect(px, -4, 6, 32))
  ctx.fillStyle = '#c28a55'
  ctx.fillRect(-28, -12, 124, 10)
  // pillars and walls
  ctx.fillStyle = '#fbf1d6'
  ctx.fillRect(2, -64, 64, 52)
  ctx.fillStyle = '#d83a2e'
  ;[0, 30, 60].forEach((px) => ctx.fillRect(px + 1, -68, 7, 58))
  ctx.fillStyle = '#7fc4d8'
  ctx.fillRect(14, -52, 14, 22)
  ctx.fillRect(40, -52, 14, 22)
  // two-tier pagoda roof with upturned eaves
  ;[
    { y: -66, w: 58, h: 22 },
    { y: -86, w: 40, h: 18 },
  ].forEach((tier) => {
    ctx.fillStyle = '#2f7f86'
    ctx.beginPath()
    ctx.moveTo(34 - tier.w - 6, tier.y + 4)
    ctx.quadraticCurveTo(34 - tier.w * 0.5, tier.y + 2, 34, tier.y - tier.h)
    ctx.quadraticCurveTo(
      34 + tier.w * 0.5,
      tier.y + 2,
      34 + tier.w + 6,
      tier.y + 4,
    )
    ctx.quadraticCurveTo(34 + tier.w - 4, tier.y + 9, 34, tier.y + 7)
    ctx.quadraticCurveTo(
      34 - tier.w + 4,
      tier.y + 9,
      34 - tier.w - 6,
      tier.y + 4,
    )
    ctx.fill()
    ctx.strokeStyle = '#f2c14e'
    ctx.lineWidth = 2
    ctx.stroke()
  })
  ctx.fillStyle = '#f2c14e'
  ctx.beginPath()
  ctx.arc(34, -106, 3.2, 0, Math.PI * 2)
  ctx.fill()
  // hanging lanterns
  ;[8, 60].forEach((lx) => {
    ctx.fillStyle = '#ee4638'
    ctx.beginPath()
    ctx.ellipse(lx, -56, 5, 6.5, 0, 0, Math.PI * 2)
    ctx.fill()
  })
}

// ---- component --------------------------------------------------------------------------------------

export function RiverScene({
  stepIndex,
  answered,
  reducedMotion,
  onBoat,
  onUnavailable,
}: RiverSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const frontRef = useRef<HTMLCanvasElement | null>(null)
  const propsRef = useRef({ stepIndex, answered, reducedMotion })
  const callbacksRef = useRef({ onBoat, onUnavailable })
  const controlRef = useRef<{
    sail: (from: number, to: number) => void
    refresh: () => void
  } | null>(null)
  const prevStepRef = useRef(stepIndex)

  // React props -> animation engine, without tearing the canvas down.
  useEffect(() => {
    callbacksRef.current = { onBoat, onUnavailable }
  }, [onBoat, onUnavailable])
  useEffect(() => {
    propsRef.current = { stepIndex, answered, reducedMotion }
    const prev = prevStepRef.current
    prevStepRef.current = stepIndex
    if (prev !== stepIndex) controlRef.current?.sail(prev, stepIndex)
    else controlRef.current?.refresh()
  }, [stepIndex, answered, reducedMotion])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) {
      callbacksRef.current.onUnavailable()
      return
    }
    const parent = canvas.parentElement
    const frontCanvas = frontRef.current
    const front = frontCanvas?.getContext('2d') ?? null
    const dprCap = Math.min(window.devicePixelRatio || 1, 2)

    const waypoints = buildRiver2DWaypoints()
    const forkCreek = buildRiver2DForkCreek(waypoints)
    const mainPts: Pt[] = waypoints.map((w) => ({ x: w.x, y: w.yOffset }))
    const first = mainPts[0]
    const last = mainPts[mainPts.length - 1]
    const extendedPts: Pt[] = [
      { x: -780, y: first.y + 38 },
      { x: -240, y: first.y + 18 },
      ...mainPts,
      { x: last.x + 260, y: last.y },
      { x: last.x + 880, y: last.y - 18 },
    ]
    const forkPts: Pt[] = forkCreek.map((f) => ({ x: f.x, y: f.yOffset }))
    const shift = (pts: Pt[], dy: number) =>
      pts.map((p) => ({ x: p.x, y: p.y + dy }))
    const lightBandA = shift(extendedPts, -22)
    const lightBandB = shift(extendedPts, 26)
    const riverY = (x: number) => {
      for (let i = 0; i < mainPts.length - 1; i++)
        if (x <= mainPts[i + 1].x) {
          const t = Math.max(
            0,
            (x - mainPts[i].x) / (mainPts[i + 1].x - mainPts[i].x),
          )
          return mainPts[i].y + (mainPts[i + 1].y - mainPts[i].y) * t
        }
      return last.y
    }

    // Seeded, so the scene is the same on every visit and never calls Math.random in render.
    let seed = 7
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const lilies = Array.from({ length: 9 }, (_, i) => ({
      x: 300 + i * 270 + rnd() * 80,
      dy: (rnd() > 0.5 ? 1 : -1) * (48 + rnd() * 18),
      r: 9 + rnd() * 5,
      ph: rnd() * 6.28,
      flower: rnd() > 0.55,
    }))
    const petals = Array.from({ length: 12 }, (_, i) => ({
      x: 120 + i * 260 + rnd() * 120,
      dy: (rnd() - 0.5) * 70,
      ph: rnd() * 6.28,
      speed: 5 + rnd() * 4,
      color: rnd() > 0.5 ? '#ff9fbe' : '#fff1f5',
    }))
    const reeds = Array.from({ length: 34 }, (_, i) => ({
      x: -200 + i * 128 + rnd() * 60,
      side: i % 2 === 0 ? -1 : 1,
      h: 26 + rnd() * 18,
      ph: rnd() * 6.28,
      cattail: rnd() > 0.45,
    }))
    const clouds = Array.from({ length: 5 }, (_, i) => ({
      x: i * 330,
      y: 0.08 + (i % 3) * 0.06,
      s: 0.75 + (i % 2) * 0.3,
      v: 4 + i * 1.1,
    }))
    // Hot-air balloons drift high above the far bank: the bright thing to look up at.
    const balloons = [
      { x: 420, y: 0.04, s: 1.2, v: 3.2, ph: 0.4, k: 0 },
      { x: 860, y: 0.12, s: 0.85, v: 2.4, ph: 2.1, k: 1 },
      { x: 1280, y: 0.02, s: 1, v: 2.8, ph: 4.2, k: 2 },
    ]
    // The footbridge spans the main river between the last PHQ-9 and the first GAD-7 station.
    const gadStart = waypoints.findIndex((w) => w.instrument === 'GAD7')
    const bridgeX =
      gadStart > 0
        ? (waypoints[gadStart - 1].x + waypoints[gadStart].x) / 2
        : -1
    const bankProps: {
      x: number
      y: number
      type: 'tree' | 'bamboo' | 'lantern'
      s: number
    }[] = [
      { x: 20, y: -100, type: 'tree', s: 1.05 },
      { x: 350, y: -102, type: 'bamboo', s: 0.95 },
      { x: 640, y: -108, type: 'lantern', s: 1 },
      { x: 860, y: -98, type: 'tree', s: 0.95 },
      { x: 1140, y: -112, type: 'bamboo', s: 1.08 },
      { x: 1410, y: -100, type: 'lantern', s: 1 },
      { x: 1700, y: -104, type: 'tree', s: 1 },
      { x: 1940, y: -104, type: 'tree', s: 1 },
      { x: 2210, y: -110, type: 'bamboo', s: 1.02 },
      { x: 2490, y: -98, type: 'lantern', s: 1 },
    ]

    const spriteScale = dprCap
    const sprites = {
      tree: makeSprite(80, 90, 40, 78, spriteScale, drawTree),
      bamboo: makeSprite(70, 118, 35, 108, spriteScale, drawBamboo),
      lantern: makeSprite(40, 56, 20, 50, spriteScale, drawStoneLantern),
      cloud: makeSprite(100, 44, 50, 26, spriteScale, drawCloud),
      balloons: [
        makeSprite(
          56,
          70,
          28,
          44,
          spriteScale,
          balloonPainter('#ee6b4d', '#ffd45c'),
        ),
        makeSprite(
          56,
          70,
          28,
          44,
          spriteScale,
          balloonPainter('#1fa3b8', '#ffffff'),
        ),
        makeSprite(
          56,
          70,
          28,
          44,
          spriteScale,
          balloonPainter('#ff8fb5', '#fff1f5'),
        ),
      ],
      pier: makeSprite(124, 56, 62, 18, spriteScale, drawPier),
      boathouse: makeSprite(150, 150, 36, 118, spriteScale, drawBoathouse),
    }

    const anim = {
      sailActive: false,
      sailFrom: propsRef.current.stepIndex,
      sailTo: propsRef.current.stepIndex,
      sailProgress: 1,
      sailDuration: 0.78,
      sailStyle: 'gentle_glide' as RiverActionStyle,
      camX: 0,
      camZoom: 1,
      boat: { x: 0, y: 0 },
      bloom: new Array<number>(waypoints.length).fill(0),
      bloomVel: new Array<number>(waypoints.length).fill(0),
      ripples: [] as Ripple[],
      particles: [] as Particle[],
      lastOarRippleAt: 0,
      palette: {
        ...getRiverPalette(propsRef.current.stepIndex),
      } as RiverPaletteColors,
      target: getRiverPalette(propsRef.current.stepIndex),
      fish: null as Fish | null,
      nextFishAt: 7,
      flock: null as Flock | null,
      nextFlockAt: 9,
    }

    let width = 0
    let height = 0
    let dpr = dprCap
    let disposed = false
    let frameId = 0
    let lastMs = 0
    let startMs = 0
    let inView = true
    let running = false

    const camera = () => {
      const narrow = width < 600
      return {
        midY: height * (narrow ? 0.7 : 0.68),
        anchorX: width * (narrow ? 0.38 : 0.4),
        zoom: narrow ? 0.8 : 1,
      }
    }

    const snapToStation = () => {
      const wp = waypoints[propsRef.current.stepIndex] ?? waypoints[0]
      anim.boat = { x: wp.x, y: wp.yOffset }
      anim.camX = wp.x + 56
      anim.camZoom = camera().zoom
      anim.palette = { ...getRiverPalette(propsRef.current.stepIndex) }
      anim.target = getRiverPalette(propsRef.current.stepIndex)
      propsRef.current.answered.forEach((i) => {
        if (i >= 0 && i < anim.bloom.length) anim.bloom[i] = 1
      })
      anim.bloom.forEach((_, i) => {
        if (!propsRef.current.answered.includes(i)) anim.bloom[i] = 0
      })
    }

    const resize = () => {
      if (!parent) return
      width = Math.max(1, parent.clientWidth)
      height = Math.max(1, parent.clientHeight)
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      if (frontCanvas) {
        frontCanvas.width = canvas.width
        frontCanvas.height = canvas.height
        frontCanvas.style.width = canvas.style.width
        frontCanvas.style.height = canvas.style.height
      }
      if (!running) draw(0, 0, true)
    }

    const spawnBurst = (x: number, y: number, color: string, count: number) => {
      if (anim.ripples.length < MAX_RIPPLES)
        anim.ripples.push({
          x,
          y,
          radius: 12,
          maxRadius: 64,
          alpha: 0.6,
          color,
        })
      for (let i = 0; i < count && anim.particles.length < MAX_PARTICLES; i++) {
        const ang = (i / count) * Math.PI * 2
        anim.particles.push({
          x,
          y: y - 4,
          vx: Math.cos(ang) * (26 + (i % 3) * 8),
          vy: -34 - (i % 4) * 8,
          life: 0,
          maxLife: 0.8 + (i % 3) * 0.15,
          size: 2.4 + (i % 3),
          color,
        })
      }
    }

    // ---- per-frame drawing helpers (animated things only) ----

    const drawLotus = (
      wp: River2DWaypoint,
      bloom: number,
      active: boolean,
      t: number,
      pal: RiverPaletteColors,
    ) => {
      const bob = Math.sin(t * 1.4 + wp.index * 0.7) * 1.8
      ctx.save()
      ctx.translate(wp.x, wp.yOffset + bob)
      if (active) {
        const pulse = 1 + Math.sin(t * 2.2) * 0.06
        // white halo under a strong coloured ring: the current station is the most visible thing on the water
        ctx.lineWidth = 7
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)'
        ctx.beginPath()
        ctx.ellipse(0, 6, 40 * pulse, 18 * pulse, 0, 0, Math.PI * 2)
        ctx.stroke()
        ctx.lineWidth = 3.6
        ctx.strokeStyle = pal.ringActiveHex
        ctx.beginPath()
        ctx.ellipse(0, 6, 40 * pulse, 18 * pulse, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
      // lily pad
      ctx.fillStyle = '#3fae62'
      ctx.beginPath()
      ctx.ellipse(0, 4, 27, 11, 0, 0.3, Math.PI * 2 - 0.3)
      ctx.lineTo(0, 4)
      ctx.fill()
      // warm glow once the question has an answer
      if (bloom > 0.08) {
        const grad = ctx.createRadialGradient(0, -12, 2, 0, -12, 34 * bloom)
        grad.addColorStop(0, withAlpha(pal.lanternHex, 0.5 * bloom))
        grad.addColorStop(1, withAlpha(pal.lanternHex, 0))
        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(0, -12, 34 * bloom, 0, Math.PI * 2)
        ctx.fill()
      }
      // petals: a closed bud while unanswered, pink and white when open
      const open = 0.22 + bloom * 0.78
      const outer =
        bloom > 0.15
          ? lerpColor('#e8f5e0', pal.lotusHex, Math.min(1, bloom))
          : '#e8f5e0'
      const inner =
        bloom > 0.15
          ? lerpColor('#f4faee', '#ffffff', Math.min(1, bloom))
          : '#f4faee'
      ;[-1.0, -0.55, 0.55, 1.0].forEach((ang) => {
        ctx.save()
        ctx.translate(0, -3)
        ctx.rotate(ang * open)
        ctx.fillStyle = outer
        ctx.beginPath()
        ctx.ellipse(0, -11, 5.6, 12, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      })
      ;[-0.28, 0, 0.28].forEach((ang, i) => {
        ctx.save()
        ctx.translate(0, -3)
        ctx.rotate(ang * open)
        ctx.fillStyle = inner
        ctx.beginPath()
        ctx.ellipse(0, -11 - (i === 1 ? 2 : 0), 5.2, 12, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = 'rgba(160, 60, 90, 0.2)'
        ctx.lineWidth = 0.9
        ctx.stroke()
        ctx.restore()
      })
      // yellow centre
      ctx.fillStyle = bloom > 0.15 ? '#ffd23f' : '#cfe3a8'
      ctx.beginPath()
      ctx.arc(0, -8, 3.4 + bloom * 2.2, 0, Math.PI * 2)
      ctx.fill()
      // lit lantern beside the lotus
      if (bloom > 0.3) {
        ctx.strokeStyle = '#7a4a26'
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.moveTo(24, 2)
        ctx.lineTo(24, -20)
        ctx.stroke()
        ctx.fillStyle = withAlpha(pal.lanternHex, Math.min(1, bloom))
        ctx.beginPath()
        ctx.ellipse(24, -26, 6, 7.5, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = withAlpha('#ffe08a', 0.9 * bloom)
        ctx.beginPath()
        ctx.ellipse(24, -26, 2.6, 3.8, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      if (active) {
        ctx.fillStyle = '#ffffff'
        ctx.strokeStyle = withAlpha(pal.ringActiveHex, 0.55)
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.roundRect(-34, 18, 22, 15, 6)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#12382a'
        ctx.font = '700 10px "Plus Jakarta Sans", sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(`${wp.index + 1}`, -23, 25.5)
      }
      ctx.restore()
    }

    const drawBoat = (
      motion: ReturnType<typeof sampleRiver2DMotion>,
      t: number,
      sailing: boolean,
      still: boolean,
      pal: RiverPaletteColors,
    ) => {
      const bob = sailing || still ? 0 : Math.sin(t * 2) * 2.6
      const rock = sailing || still ? 0 : Math.sin(t * 1.5) * 0.03
      ctx.save()
      ctx.translate(anim.boat.x, anim.boat.y + bob)
      // V-wake
      ctx.strokeStyle = `rgba(255, 255, 255, ${sailing ? 0.55 : 0.28})`
      ctx.lineWidth = 2.4
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(-26, 8)
      ctx.quadraticCurveTo(-50, 2, -72 - motion.wakeIntensity * 16, 13)
      ctx.moveTo(-26, 13)
      ctx.quadraticCurveTo(-50, 19, -70 - motion.wakeIntensity * 16, 20)
      ctx.stroke()
      ctx.fillStyle = 'rgba(8, 60, 70, 0.22)'
      ctx.beginPath()
      ctx.ellipse(0, 15, 40, 9, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.rotate(motion.tiltRad + rock)
      const flat = 0.55 + 0.45 * Math.abs(Math.cos(motion.spinAngleRad))
      ctx.scale(motion.scaleX * flat, motion.scaleY)
      // leaf hull
      ctx.fillStyle = '#3f9c55'
      ctx.beginPath()
      ctx.moveTo(-40, 2)
      ctx.quadraticCurveTo(-18, 22, 10, 20)
      ctx.quadraticCurveTo(36, 18, 46, -2)
      ctx.quadraticCurveTo(20, 6, -40, 2)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = '#8fdc9c'
      ctx.lineWidth = 2.6
      ctx.stroke()
      ctx.strokeStyle = '#b07a46'
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.moveTo(-30, 6)
      ctx.quadraticCurveTo(4, 14, 38, 5)
      ctx.stroke()
      // bow lantern
      ctx.strokeStyle = '#5ea96b'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(42, 0)
      ctx.quadraticCurveTo(48, -11, 53, -6)
      ctx.stroke()
      const glow = ctx.createRadialGradient(53, -1, 1, 53, -1, 13)
      glow.addColorStop(0, withAlpha(pal.lanternHex, 0.9))
      glow.addColorStop(1, withAlpha(pal.lanternHex, 0))
      ctx.fillStyle = glow
      ctx.beginPath()
      ctx.arc(53, -1, 13, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffe08a'
      ctx.beginPath()
      ctx.arc(53, -1, 3.6, 0, Math.PI * 2)
      ctx.fill()
      // oar (Mầm herself is the Rive overlay above the boat)
      const oar = sailing
        ? Math.sin(motion.paddlePhase) * 0.5
        : still
          ? 0
          : Math.sin(t * 1.5) * 0.08
      ctx.save()
      ctx.translate(12, 2)
      ctx.rotate(oar)
      ctx.strokeStyle = '#99683a'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(-6, -8)
      ctx.lineTo(10, 24)
      ctx.stroke()
      ctx.fillStyle = '#58b872'
      ctx.beginPath()
      ctx.ellipse(11, 26, 4, 8, -0.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      ctx.restore()
    }

    const drawBird = (x: number, y: number, flap: number, s: number) => {
      ctx.beginPath()
      ctx.moveTo(x - 9 * s, y - flap * 4 * s)
      ctx.quadraticCurveTo(x - 4 * s, y - 3 * s - flap * 2 * s, x, y)
      ctx.quadraticCurveTo(
        x + 4 * s,
        y - 3 * s - flap * 2 * s,
        x + 9 * s,
        y - flap * 4 * s,
      )
      ctx.stroke()
    }

    const drawButterfly = (x: number, y: number, t: number, color: string) => {
      const flap = 0.55 + 0.45 * Math.abs(Math.sin(t * 7))
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.ellipse(x - 4 * flap, y - 2, 4.5 * flap, 3.6, -0.4, 0, Math.PI * 2)
      ctx.ellipse(x + 4 * flap, y - 2, 4.5 * flap, 3.6, 0.4, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#4a2a2a'
      ctx.fillRect(x - 0.7, y - 4, 1.4, 7)
    }

    const draw = (nowMs: number, dt: number, still: boolean) => {
      const {
        reducedMotion: reduced,
        stepIndex: step,
        answered: answeredList,
      } = propsRef.current
      const t = still ? 0 : (nowMs - startMs) / 1000
      const { midY, anchorX, zoom: targetZoom } = camera()
      const pal = anim.palette

      // palette easing between river zones
      const pt = still ? 1 : Math.min(1, dt * 3.5)
      ;(Object.keys(pal) as (keyof RiverPaletteColors)[]).forEach((k) => {
        pal[k] = lerpColor(pal[k], anim.target[k], pt)
      })

      // boat motion
      let motion = sampleRiver2DMotion(
        { x: anim.boat.x, yOffset: anim.boat.y },
        { x: anim.boat.x, yOffset: anim.boat.y },
        1,
        'gentle_glide',
      )
      if (anim.sailActive && !still) {
        anim.sailProgress += dt / anim.sailDuration
        const from = waypoints[anim.sailFrom] ?? waypoints[0]
        const to = waypoints[anim.sailTo] ?? waypoints[0]
        if (anim.sailProgress >= 1) {
          anim.sailActive = false
          anim.boat = { x: to.x, y: to.yOffset }
          spawnBurst(to.x, to.yOffset + 6, '#ffffff', 8)
        } else {
          motion = sampleRiver2DMotion(
            from,
            to,
            anim.sailProgress,
            anim.sailStyle,
          )
          anim.boat = { x: motion.x, y: motion.yOffset }
          if (
            t - anim.lastOarRippleAt > 0.3 &&
            anim.ripples.length < MAX_RIPPLES
          ) {
            anim.lastOarRippleAt = t
            anim.ripples.push({
              x: anim.boat.x - 10,
              y: anim.boat.y + 12,
              radius: 8,
              maxRadius: 46,
              alpha: 0.45,
              color: '#ffffff',
            })
          }
        }
      } else if (!anim.sailActive) {
        const wp = waypoints[step] ?? waypoints[0]
        anim.boat = { x: wp.x, y: wp.yOffset }
      }

      // lotus bloom springs (answered stations open; the value never matters)
      const answeredSet = new Set(answeredList)
      for (let i = 0; i < waypoints.length; i++) {
        const target = answeredSet.has(i) ? 1 : 0
        if (still) {
          anim.bloom[i] = target
          continue
        }
        const force = 120 * (target - anim.bloom[i]) - 14 * anim.bloomVel[i]
        anim.bloomVel[i] += force * dt
        anim.bloom[i] = Math.min(
          1,
          Math.max(0, anim.bloom[i] + anim.bloomVel[i] * dt),
        )
      }

      // camera
      const targetCamX = anim.boat.x + 56
      if (still) {
        anim.camX = targetCamX
        anim.camZoom = targetZoom
      } else {
        anim.camX += (targetCamX - anim.camX) * (1 - Math.exp(-6 * dt))
        anim.camZoom += (targetZoom - anim.camZoom) * (1 - Math.exp(-7 * dt))
      }
      const z = anim.camZoom
      const left = anim.camX - anchorX / z - 80
      const right = anim.camX + (width - anchorX) / z + 80

      // occasional events, never closer than 6 s apart
      if (!reduced && !still) {
        if (!anim.fish && t > anim.nextFishAt) {
          const side = rnd() > 0.5 ? 1 : -1
          const fx = anim.boat.x + side * (170 + rnd() * 200)
          if (fx > left + 40 && fx < right - 40)
            anim.fish = {
              x0: fx,
              y0: riverY(fx) + (rnd() - 0.5) * 40,
              dir: side,
              t: 0,
            }
          anim.nextFishAt = t + 7 + rnd() * 6
        }
        if (!anim.flock && t > anim.nextFlockAt) {
          anim.flock = { x: -60, y: height * (0.1 + rnd() * 0.12) }
          anim.nextFlockAt = t + 9 + rnd() * 6
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      // sky, sun, clouds, birds
      const sky = ctx.createLinearGradient(0, 0, 0, height)
      sky.addColorStop(0, pal.skyTopHex)
      sky.addColorStop(0.6, pal.skyHex)
      sky.addColorStop(1, pal.bankHex)
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, width, height)
      const sunX = width * 0.78 - (anim.camX - 180) * 0.02
      const sunY = height * 0.2
      const sun = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 90)
      sun.addColorStop(0, 'rgba(255, 250, 214, 0.98)')
      sun.addColorStop(0.3, 'rgba(255, 224, 120, 0.55)')
      sun.addColorStop(1, 'rgba(255, 224, 120, 0)')
      ctx.fillStyle = sun
      ctx.beginPath()
      ctx.arc(sunX, sunY, 90, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#fff6c8'
      ctx.beginPath()
      ctx.arc(sunX, sunY, 15, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 0.85
      clouds.forEach((c) => {
        const span = width + 260
        const cx =
          ((((c.x + t * c.v - anim.camX * 0.1) % span) + span) % span) - 130
        blit(ctx, sprites.cloud, cx, height * c.y + 14, c.s)
      })
      ctx.globalAlpha = 1
      if (anim.flock) {
        const f = anim.flock
        f.x += dt * 34
        ctx.strokeStyle = 'rgba(40, 70, 80, 0.7)'
        ctx.lineWidth = 1.6
        ctx.lineCap = 'round'
        const flap = Math.sin(t * 4)
        drawBird(f.x, f.y, flap, 1)
        drawBird(f.x - 22, f.y + 9, Math.sin(t * 4 + 1), 0.85)
        drawBird(f.x - 40, f.y - 4, Math.sin(t * 4 + 2), 0.9)
        if (f.x > width + 80) anim.flock = null
      }

      // distant mountains, then the balloons in front of them
      const horizon = midY - 88 * z
      ;[
        {
          speed: 0.05,
          base: horizon - 64 * z,
          amp: 46,
          freq: 0.0036,
          mix: 0.42,
        },
        {
          speed: 0.09,
          base: horizon - 40 * z,
          amp: 30,
          freq: 0.0058,
          mix: 0.6,
        },
      ].forEach((m) => {
        ctx.fillStyle = lerpColor(pal.skyHex, '#6f9cc4', m.mix)
        ctx.beginPath()
        ctx.moveTo(0, height)
        for (let x = 0; x <= width + 16; x += 16) {
          const w = (x + anim.camX * m.speed) * m.freq
          const peak = Math.pow(Math.abs(Math.sin(w)), 0.7)
          ctx.lineTo(
            x,
            m.base -
              (peak * 0.75 + Math.abs(Math.sin(w * 2.3)) * 0.25) * m.amp * z,
          )
        }
        ctx.lineTo(width, height)
        ctx.closePath()
        ctx.fill()
      })

      // hills
      ;[
        {
          speed: 0.16,
          base: horizon - 50 * z,
          amp: 24,
          freq: 0.0042,
          col: lerpColor(pal.bankHex, '#6fc27d', 0.55),
        },
        {
          speed: 0.3,
          base: horizon - 22 * z,
          amp: 16,
          freq: 0.0062,
          col: lerpColor(pal.bankHex, '#4fb066', 0.5),
        },
      ].forEach((h) => {
        ctx.fillStyle = h.col
        ctx.beginPath()
        ctx.moveTo(0, height)
        for (let x = 0; x <= width + 24; x += 24) {
          const w = (x + anim.camX * h.speed) * h.freq
          ctx.lineTo(
            x,
            h.base +
              Math.sin(w) * h.amp * z +
              Math.cos(w * 1.7) * h.amp * 0.45 * z,
          )
        }
        ctx.lineTo(width, height)
        ctx.closePath()
        ctx.fill()
      })
      // balloons float over the hills so they stay in view on a short stage;
      // two on a narrow stage, so the progress pill stays clear
      balloons.slice(0, width < 600 ? 2 : 3).forEach((b) => {
        const span = width + 160
        const bx =
          ((((b.x + t * b.v - anim.camX * 0.06) % span) + span) % span) - 80
        const by =
          height * b.y + 40 + (reduced ? 0 : Math.sin(t * 0.6 + b.ph) * 4)
        blit(ctx, sprites.balloons[b.k], bx, by, b.s * (width < 600 ? 0.8 : 1))
      })

      // world space
      ctx.save()
      ctx.translate(anchorX, midY)
      ctx.scale(z, z)
      ctx.translate(-anim.camX, 0)

      // sunlit meadow
      const meadow = ctx.createLinearGradient(0, -100, 0, 200)
      meadow.addColorStop(0, lerpColor(pal.bankHex, '#ffffff', 0.18))
      meadow.addColorStop(1, lerpColor(pal.bankHex, '#5fb35a', 0.4))
      ctx.fillStyle = meadow
      ctx.beginPath()
      ctx.moveTo(left - 100, 2000)
      for (
        let mx = Math.floor((left - 100) / 140) * 140;
        mx <= right + 140;
        mx += 140
      )
        ctx.lineTo(mx, -88 + Math.sin(mx * 0.0045) * 9)
      ctx.lineTo(right + 140, 2000)
      ctx.closePath()
      ctx.fill()

      // river: sandy lip, shallows, body, deep core, light highlight bands
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.strokeStyle = '#f0e6b4'
      ctx.lineWidth = 172
      ctx.beginPath()
      traceSmoothSpline(ctx, extendedPts)
      ctx.stroke()
      ctx.lineWidth = 104
      ctx.beginPath()
      traceSmoothSpline(ctx, forkPts)
      ctx.stroke()
      ctx.strokeStyle = lerpColor(pal.waterHex, pal.waterLightHex, 0.45)
      ctx.lineWidth = 148
      ctx.beginPath()
      traceSmoothSpline(ctx, extendedPts)
      ctx.stroke()
      ctx.lineWidth = 84
      ctx.beginPath()
      traceSmoothSpline(ctx, forkPts)
      ctx.stroke()
      ctx.strokeStyle = pal.waterHex
      ctx.lineWidth = 118
      ctx.beginPath()
      traceSmoothSpline(ctx, extendedPts)
      ctx.stroke()
      ctx.lineWidth = 62
      ctx.beginPath()
      traceSmoothSpline(ctx, forkPts)
      ctx.stroke()
      ctx.strokeStyle = withAlpha(pal.waterDeepHex, 0.55)
      ctx.lineWidth = 56
      ctx.beginPath()
      traceSmoothSpline(ctx, extendedPts)
      ctx.stroke()
      // slowly drifting light bands
      ctx.strokeStyle = withAlpha(pal.waterLightHex, 0.5)
      ctx.lineWidth = 5
      ctx.setLineDash([54, 110])
      ctx.lineDashOffset = -t * 9
      ctx.beginPath()
      traceSmoothSpline(ctx, lightBandA)
      ctx.stroke()
      ctx.lineDashOffset = -t * 7 - 60
      ctx.beginPath()
      traceSmoothSpline(ctx, lightBandB)
      ctx.stroke()
      ctx.setLineDash([])

      // the footbridge's shadow on the water
      if (bridgeX > left && bridgeX < right) {
        const by = riverY(bridgeX)
        // soft-edged: a wide faint pass under a narrow darker one
        ctx.fillStyle = 'rgba(8, 60, 72, 0.1)'
        ctx.fillRect(bridgeX - 30, by - 100, 72, 216)
        ctx.fillStyle = 'rgba(8, 60, 72, 0.14)'
        ctx.fillRect(bridgeX - 22, by - 92, 56, 200)
      }

      // bank props
      bankProps.forEach((bp) => {
        if (bp.x < left - 60 || bp.x > right + 60) return
        blit(
          ctx,
          bp.type === 'tree'
            ? sprites.tree
            : bp.type === 'bamboo'
              ? sprites.bamboo
              : sprites.lantern,
          bp.x,
          bp.y,
          bp.s,
        )
      })

      // start pier and end harbour
      blit(ctx, sprites.pier, 60, first.y - 24)
      const harborX = last.x + 120
      blit(ctx, sprites.boathouse, harborX, last.y + 4)
      // fork bridge
      if (forkPts.length >= 3) {
        blit(ctx, sprites.lantern, forkPts[2].x + 18, forkPts[2].y - 34, 0.9)
      }

      // reeds and cattails on both edges
      const sway = reduced ? 0 : Math.sin(t * 1.1)
      reeds.forEach((r) => {
        if (r.x < left - 20 || r.x > right + 20) return
        const base = riverY(r.x) + r.side * 80
        const lean =
          (sway * 4 + Math.sin(t * 0.9 + r.ph) * 2.5) * (reduced ? 0 : 1)
        ctx.strokeStyle = '#4fa856'
        ctx.lineWidth = 2.2
        ;[-5, 0, 5].forEach((dx, i) => {
          ctx.beginPath()
          ctx.moveTo(r.x + dx, base)
          ctx.quadraticCurveTo(
            r.x + dx + lean * 0.5,
            base - r.h * 0.5,
            r.x + dx * 1.6 + lean,
            base - r.h * (0.8 + i * 0.1),
          )
          ctx.stroke()
        })
        if (r.cattail) {
          ctx.strokeStyle = '#6b4a2a'
          ctx.lineWidth = 5
          ctx.beginPath()
          ctx.moveTo(r.x + lean * 0.9, base - r.h * 0.78)
          ctx.lineTo(r.x + lean * 1.1, base - r.h * 1.02)
          ctx.stroke()
        }
      })

      // lily pads and drifting petals on the water
      lilies.forEach((l) => {
        if (l.x < left - 30 || l.x > right + 30) return
        const drift = reduced ? 0 : Math.sin(t * 0.35 + l.ph) * 8
        const lx = l.x + drift
        const ly =
          riverY(l.x) + l.dy + (reduced ? 0 : Math.cos(t * 0.3 + l.ph) * 2)
        ctx.fillStyle = '#35a85a'
        ctx.beginPath()
        ctx.ellipse(lx, ly, l.r * 1.5, l.r * 0.6, 0, 0.3, Math.PI * 2 - 0.3)
        ctx.lineTo(lx, ly)
        ctx.fill()
        if (l.flower) {
          ctx.fillStyle = '#ffd1e0'
          ctx.beginPath()
          ctx.ellipse(lx, ly - 4, 4, 5, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = '#ffd23f'
          ctx.beginPath()
          ctx.arc(lx, ly - 4, 1.8, 0, Math.PI * 2)
          ctx.fill()
        }
      })
      petals.forEach((p) => {
        const span = 3600
        const px = reduced ? p.x : (p.x + t * p.speed) % span
        if (px < left - 10 || px > right + 10) return
        ctx.fillStyle = p.color
        ctx.beginPath()
        ctx.ellipse(
          px,
          riverY(px) + p.dy + (reduced ? 0 : Math.sin(t * 0.5 + p.ph) * 3),
          4.2,
          2.2,
          p.ph,
          0,
          Math.PI * 2,
        )
        ctx.fill()
      })

      // 16 lotus stations
      waypoints.forEach((wp) => {
        if (wp.x < left - 50 || wp.x > right + 50) return
        drawLotus(wp, anim.bloom[wp.index] ?? 0, wp.index === step, t, pal)
      })

      // ripples
      for (let i = anim.ripples.length - 1; i >= 0; i--) {
        const r = anim.ripples[i]
        if (!still) {
          r.radius += dt * 50
          r.alpha -= dt * 0.6
        }
        if (r.alpha <= 0 || r.radius >= r.maxRadius || reduced) {
          anim.ripples.splice(i, 1)
          continue
        }
        ctx.strokeStyle = withAlpha(r.color, Math.max(0, r.alpha))
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.ellipse(r.x, r.y + 4, r.radius, r.radius * 0.42, 0, 0, Math.PI * 2)
        ctx.stroke()
      }

      // a fish now and then: one arc and a ripple where it lands
      if (anim.fish && !reduced) {
        const f = anim.fish
        f.t += dt / 0.95
        if (f.t >= 1) {
          spawnBurst(f.x0 + f.dir * 46, f.y0 + 4, '#ffffff', 6)
          anim.fish = null
        } else {
          const fx = f.x0 + f.dir * 46 * f.t
          const fy = f.y0 - Math.sin(Math.PI * f.t) * 30
          ctx.save()
          ctx.translate(fx, fy)
          ctx.rotate(-Math.cos(Math.PI * f.t) * 0.9 * f.dir)
          ctx.scale(f.dir, 1)
          ctx.fillStyle = '#ff8a3d'
          ctx.beginPath()
          ctx.ellipse(0, 0, 9, 4, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.beginPath()
          ctx.moveTo(-8, 0)
          ctx.lineTo(-15, -4.5)
          ctx.lineTo(-15, 4.5)
          ctx.fill()
          ctx.fillStyle = '#fff3d6'
          ctx.fillRect(2, -1, 3, 2)
          ctx.restore()
        }
      }

      drawBoat(motion, t, anim.sailActive, reduced || still, pal)

      // splash droplets (capped)
      for (let i = anim.particles.length - 1; i >= 0; i--) {
        const p = anim.particles[i]
        if (!still) {
          p.life += dt
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.vy += 120 * dt
        }
        if (p.life >= p.maxLife || reduced) {
          anim.particles.splice(i, 1)
          continue
        }
        ctx.fillStyle = withAlpha(p.color, (1 - p.life / p.maxLife) * 0.85)
        ctx.beginPath()
        ctx.arc(
          p.x,
          p.y,
          p.size * (1 - (p.life / p.maxLife) * 0.4),
          0,
          Math.PI * 2,
        )
        ctx.fill()
      }

      // butterflies over the banks (still, but visible, under reduced motion)
      ;[0, 1].forEach((k) => {
        const bx =
          anim.camX + (k === 0 ? -150 : 210) + Math.sin(t * 0.45 + k * 2) * 46
        const by = -128 - k * 16 + Math.sin(t * 0.7 + k) * 14
        drawButterfly(
          bx,
          by,
          reduced ? 0.2 : t,
          k === 0 ? '#ff9a4d' : '#ffe14d',
        )
      })

      ctx.restore() // world

      // front layer: only the footbridge, above Mầm
      if (front) {
        front.setTransform(dpr, 0, 0, dpr, 0, 0)
        front.clearRect(0, 0, width, height)
        if (bridgeX > left && bridgeX < right) {
          front.save()
          front.translate(anchorX, midY)
          front.scale(z, z)
          front.translate(-anim.camX, 0)
          drawDeckBridge(front, bridgeX, riverY(bridgeX))
          front.restore()
        }
      }

      // boat deck in scene pixels for the Mầm overlay
      const deckX = anchorX + (anim.boat.x - anim.camX) * z
      const deckY =
        midY +
        (anim.boat.y +
          (anim.sailActive || reduced || still ? 0 : Math.sin(t * 2) * 2.6)) *
          z
      callbacksRef.current.onBoat(
        deckX,
        deckY,
        anim.sailActive ? motion.tiltRad * 0.7 : 0,
        z,
      )
    }

    const loop = (nowMs: number) => {
      if (disposed || !running) return
      frameId = requestAnimationFrame(loop)
      const elapsedMs = nowMs - lastMs
      if (elapsedMs < FRAME_MS) return
      lastMs = nowMs
      draw(nowMs, Math.min(0.08, elapsedMs / 1000), false)
    }

    const sync = () => {
      const shouldRun =
        !disposed &&
        inView &&
        !document.hidden &&
        !propsRef.current.reducedMotion
      if (shouldRun && !running) {
        running = true
        lastMs = performance.now()
        frameId = requestAnimationFrame(loop)
      } else if (!shouldRun && running) {
        running = false
        cancelAnimationFrame(frameId)
      }
      if (!running) draw(0, 0, true)
    }

    controlRef.current = {
      sail: (from, to) => {
        const style = getRiverActionForTransition(from, to)
        if (propsRef.current.reducedMotion) {
          anim.sailActive = false
          snapToStation()
        } else {
          // restart from where the boat is now, so a quick second press never jumps
          const fromWp = waypoints[from] ?? waypoints[0]
          anim.sailFrom = from
          anim.sailTo = to
          anim.sailStyle = style
          anim.sailActive = true
          anim.sailProgress = 0
          anim.sailDuration = getRiverActionDurationSec(
            style,
            Math.abs(to - from),
          )
          anim.boat = { x: fromWp.x, y: fromWp.yOffset }
          anim.target = getRiverPalette(to)
        }
        sync()
      },
      refresh: () => {
        anim.target = getRiverPalette(propsRef.current.stepIndex)
        if (propsRef.current.reducedMotion) snapToStation()
        sync()
      },
    }

    startMs = performance.now()
    snapToStation()
    resize()
    const resizeObserver =
      typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null
    if (parent) resizeObserver?.observe(parent)
    const intersection =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver((entries) => {
            inView = entries.some((e) => e.isIntersecting)
            sync()
          })
        : null
    intersection?.observe(canvas)
    document.addEventListener('visibilitychange', sync)
    sync()

    return () => {
      disposed = true
      running = false
      cancelAnimationFrame(frameId)
      controlRef.current = null
      resizeObserver?.disconnect()
      intersection?.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  return (
    <>
      <canvas
        ref={canvasRef}
        className="sr-canvas"
        aria-hidden="true"
        data-testid="river-canvas"
      />
      <canvas
        ref={frontRef}
        className="sr-canvas sr-canvas-front"
        aria-hidden="true"
      />
    </>
  )
}
