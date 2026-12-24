// Ported from mentalbridge/features/mam/mam-travel.ts; keep in sync.
// Mầm's living motion (MB-814 design §C, §D): drag and throw, hop home, sleep, the welcome flight and timed scenes.
// A framework-free controller: the host feeds it the dock's origin and renders the values it writes (shared values on
// mobile, motion values on the web); it reports what React must know through `hooks`. Every sequence carries a
// token, so snapping home or starting another sequence cancels the old one. Nothing runs while idle.
// The climb to a card and the perch: the host hands over a card to measure (window coordinates, since the page
// belongs to the screen, not to us) and the controller rides it while the screen scrolls; no DOM, no page scroll.
import {
  MAM_ONE_SHOT_MS,
  type MamLoopingBehavior,
  type MamOneShot,
} from './mam-contract'
import {
  BOTTOM_ROOM,
  climbRoom,
  ease,
  hopSteps,
  isFastThrow,
  perchLeft,
  sampleVelocity,
  stepFlight,
  throwFrom,
  type MamEase,
  type VelocitySample,
} from './mam-motion'
import type { MamSceneFrame } from './mam-scenes'
import { sampleFlight, type FlightPlan } from './mam-welcome-flight'

export type MamTravelMode =
  | 'dock'
  | 'perch'
  | 'drag'
  | 'fly'
  | 'home'
  // MB-894: the welcome flight (docs/ADR_MAM_RIVE_V2_CONTRACT.md).
  | 'welcome'
  // MB-896: a cinematic scene the orchestrator asks for (the parachute descent), in front of the page like the flight.
  | 'scene'
  // MB-896: a hop on the spot (dance, spin): she stays in the dock layer, tappable.
  | 'hop'

/** Viewport geometry of the perched character, for the bubble. */
export type MamPerch = Readonly<{
  left: number
  top: number
  cardTop: number
  size: number
}>

/** A card's top edge in window coordinates. */
export type MamClimbRect = Readonly<{
  left: number
  top: number
  right: number
  bottom: number
}>

/** What the climb needs of a card: where its top edge is now, null when it is gone, empty or does not answer. */
export interface MamClimbCard {
  measure(): Promise<MamClimbRect | null>
}

export type MamTravelHooks = Readonly<{
  mode: (mode: MamTravelMode) => void
  /** A behaviour of the travel itself; null hands it back to the host. */
  behavior: (behavior: MamLoopingBehavior | null) => void
  /** A Rive one-shot of the travel itself (drowsy, wake); null cuts it short. */
  oneShot: (kind: MamOneShot | null) => void
  attention: (direction: number) => void
  perch?: (perch: MamPerch | null) => void
  asleep: (asleep: boolean) => void
  /** A cloud puff dropped at a point of the character box (px), while the welcome plane is airborne. */
  puff?: (x: number, y: number, scale: number) => void
}>

/** Where a motion value goes: a Reanimated shared value on mobile. */
export interface MamValue {
  set(next: number): void
}

export const MAM_TRAVEL_VALUES = [
  'x',
  'y',
  'rotate',
  'scaleX',
  'scaleY',
  // The welcome plane (MB-894): offsets from the docked centre, like x and y.
  'planeX',
  'planeY',
  'planeRotate',
  'planeDir',
  'planeSquash',
  'planeGroundBlob',
  'planeOpacity',
  // 1 once Mầm has left the cockpit: she is then drawn over the plane's front layer.
  'moverZ',
  // The paws on the card's edge, in the same offsets as x and y; `pawScale` 0 hides them.
  'pawLeft',
  'pawRight',
  'pawY',
  'pawScale',
  // The window band Mầm is drawn in while perched (she is hidden below the card's top edge and above the header).
  'clipTop',
  'clipBottom',
] as const
export type MamTravelValues = Record<
  (typeof MAM_TRAVEL_VALUES)[number],
  MamValue
>

/** The dock's box, in the host's own coordinate space (the full-screen overlay). */
export interface MamTravelFrame {
  /** Top-left of the docked character. */
  origin: () => { left: number; top: number }
  size: number
  width: () => number
  height: () => number
  /** The bottom of the screen's header: nothing is drawn above it. Default 0. */
  visibleTop?: () => number
  /** Reduced motion: she is placed on the card and leaves it at once, with no travel. */
  reduced?: () => boolean
  /** The screen scrolled or resized: the perched card moved. Returns the unsubscribe. */
  onScroll?: (listener: () => void) => () => void
}

const EDGE_SLACK = 8
// The perch follows a scroll this long after its last signal, which covers a flick's momentum.
const FOLLOW_MS = 1200
// The clip band when she is not perched: far larger than any window.
export const MAM_NO_CLIP = 100_000

/**
 * Whether a card has room for Mầm to climb to it: her head fits under the header and the edge is on screen. The bubble
 * needs no reserve of its own: on a narrow screen it goes above her, or over the card under her when the header is near.
 */
export function mamCardHasRoom(
  rect: MamClimbRect,
  window: Readonly<{ width: number; height: number; visibleTop: number }>,
  size: number,
) {
  const room = climbRoom(size)
  return (
    rect.right - rect.left > 0 &&
    rect.right > 0 &&
    rect.left < window.width &&
    rect.top >= window.visibleTop + room &&
    rect.top <= window.height - BOTTOM_ROOM
  )
}

type Key = 'dockOff' | 'perchOff' | 'dy' | 'rot' | 'sx' | 'sy' | 'hands'

// The upright `drowsy` one-shot is 2.5 s long (asset v0.6); the lie-down follows it.
const DROWSY_MS = 2500
const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

export function createMamTravel(
  hooks: MamTravelHooks,
  values: MamTravelValues,
) {
  const st = {
    mode: 'dock' as MamTravelMode,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    spin: 0,
    dockOff: 0,
    perchOff: 0,
    dy: 0,
    rot: 0,
    sx: 1,
    sy: 1,
    hands: 0,
  }
  const ids: Partial<Record<Key, number>> = {}
  // Pending frame and timer handles, so `dispose` can release them.
  const frames = new Set<number>()
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const raf = (callback: () => void) => {
    const id = requestAnimationFrame(() => {
      frames.delete(id)
      callback()
    })
    frames.add(id)
    return id
  }
  const wait = (ms: number) =>
    new Promise<void>((resolve) => {
      const id = setTimeout(() => {
        timers.delete(id)
        resolve()
      }, ms)
      timers.add(id)
    })
  let frame: MamTravelFrame = {
    origin: () => ({ left: 0, top: 0 }),
    size: 96,
    width: () => 0,
    height: () => 0,
  }
  let origin = { left: 0, top: 0 }
  let token = 0
  let asleep = false
  // The upright yawn before the lie-down is playing.
  let drowsing = false
  // The throw that just ended was fast: land harder and shake off.
  let thrownFast = false
  // Mầm was dropped on a card: the climb takes it from where it was let go.
  let dropped = false
  // The perch: the card she sits on, its last measured edge, and whether the bubble may open.
  let target: MamClimbCard | null = null
  let lastRect: MamClimbRect | null = null
  let ready = false
  let lostSent = false
  // A summon is diving toward its card (not yet perched).
  let climbing = false
  let following = 0
  let followUntil = 0
  let stopListening: (() => void) | null = null
  // The card left, or went out of reach, while Mầm was perched.
  let onLost = () => {}
  let drag: { ox: number; oy: number; samples: VelocitySample[] } | null = null
  // Settles a running welcome flight or scene when the controller is disposed.
  let settleScene: ((finished: boolean) => void) | null = null
  let puffTo: (x: number, y: number, scale: number) => void =
    hooks.puff ?? (() => {})

  const alive = (t: number) => t === token
  const measure = () => {
    origin = frame.origin()
  }
  const setMode = (mode: MamTravelMode) => {
    st.mode = mode
    hooks.mode(mode)
  }
  const visibleTop = () => frame.visibleTop?.() ?? 0
  // How far left of the card's right end Mầm perches; the host has no ink map of the screen, so she sits at the end.
  const shift = 0

  function render() {
    let cx: number
    let cy: number
    const rect = st.mode === 'perch' ? lastRect : null
    if (st.mode === 'dock') {
      cx = origin.left
      cy = origin.top + st.dockOff
    } else if (rect) {
      cx = Math.max(8, perchLeft(rect.right, frame.size, frame.width()) - shift)
      cy = rect.top + st.perchOff
      values.pawLeft.set(cx + frame.size / 2 - 30 - origin.left)
      values.pawRight.set(cx + frame.size / 2 + 12 - origin.left)
      values.pawY.set(rect.top - 9 - origin.top)
      values.pawScale.set(st.hands)
    } else {
      cx = st.x
      cy = st.y
    }
    values.clipTop.set(rect ? visibleTop() : -MAM_NO_CLIP)
    // Sunk below the dock (on the way to a card, or back from one) she goes behind the dock's ground line.
    values.clipBottom.set(
      rect
        ? rect.top
        : st.mode === 'dock' && st.dockOff > 0
          ? origin.top + frame.size
          : MAM_NO_CLIP,
    )
    st.x = cx
    st.y = cy
    values.x.set(cx - origin.left)
    values.y.set(cy - origin.top + st.dy)
    values.rotate.set(st.rot)
    values.scaleX.set(st.sx)
    values.scaleY.set(st.sy)
  }

  // `owner` is the sequence's own token: a cancelled continuation must never
  // pick up the token of whatever replaced it.
  function tween(
    key: Key,
    to: number,
    ms: number,
    curve: MamEase = ease.out,
    owner = token,
  ) {
    if (owner !== token) return Promise.resolve()
    const id = (ids[key] = (ids[key] ?? 0) + 1)
    const from = st[key]
    const start = performance.now()
    if (ms <= 0) {
      st[key] = to
      render()
      return Promise.resolve()
    }
    return new Promise<void>((resolve) => {
      const step = () => {
        if (ids[key] !== id || owner !== token) return resolve()
        const p = Math.min(1, (performance.now() - start) / ms)
        st[key] = from + (to - from) * curve(p)
        render()
        if (p < 1) raf(step)
        else resolve()
      }
      raf(step)
    })
  }

  const squash = (k: number, owner = token) => {
    if (owner !== token) return Promise.resolve()
    st.sy = k
    st.sx = 2 - k
    void tween('sy', 1, 320, ease.back, owner)
    return tween('sx', 1, 320, ease.back, owner)
  }

  // ---- Perch: follow the card, close when it cannot be followed ----------

  function check() {
    const rect = lastRect
    if (!ready || !rect) return
    const gone = rect.bottom <= visibleTop() || rect.top >= frame.height()
    // The edge went under the header, or so near it that Mầm would be cut off: the card is out of reach.
    const tooHigh = rect.top < visibleTop() + climbRoom(frame.size) - EDGE_SLACK
    if (gone || tooHigh) {
      if (!lostSent) onLost()
      lostSent = true
    } else
      hooks.perch?.({
        left: st.x,
        top: st.y,
        cardTop: rect.top,
        size: frame.size,
      })
  }

  async function refresh() {
    const card = target
    if (!card) return
    const rect = await card.measure()
    if (st.mode !== 'perch' || card !== target) return
    if (!rect) {
      if (ready && !lostSent) onLost()
      if (ready) lostSent = true
      return
    }
    lastRect = rect
    measure()
    render()
    check()
  }

  // One measure per frame for as long as the screen keeps moving; a flick's momentum has no event of its own.
  function follow() {
    followUntil = performance.now() + FOLLOW_MS
    if (following) return
    const step = () => {
      following = 0
      if (st.mode !== 'perch' || !target) return
      void refresh().then(() => {
        if (
          st.mode === 'perch' &&
          performance.now() < followUntil &&
          !following
        )
          following = raf(step)
      })
    }
    following = raf(step)
  }

  const listen = (on: boolean) => {
    stopListening?.()
    stopListening = on ? (frame.onScroll?.(follow) ?? null) : null
  }

  const retreatDown = async (t: number) => {
    hooks.behavior('gentle')
    void tween('hands', 0, 200, ease.in, t)
    await tween('perchOff', 12, 230, ease.inBack, t)
    return alive(t)
  }

  function leavePerch() {
    ready = false
    listen(false)
    target = null
    lastRect = null
    st.perchOff = 0
    st.hands = 0
    st.dockOff = frame.size + 60
    values.pawScale.set(0)
    setMode('dock')
    render()
  }

  async function wakeSteps(t: number, quick: boolean) {
    // Leaving `sleep` takes the blanket off; the one-shot rubs the eyes and stretches (1.2 s).
    hooks.behavior(null)
    hooks.oneShot('wake')
    await wait(180)
    if (!alive(t)) return
    asleep = false
    hooks.asleep(false)
    void tween('dy', -28, 220, ease.out, t)
    await tween('rot', 10, 300, ease.back, t)
    if (!alive(t)) return
    void tween('rot', 0, 260, ease.back, t)
    await tween('dy', 0, 260, ease.in, t)
    if (!alive(t) || quick) return
    await squash(0.84, t)
    if (!alive(t)) return
    hooks.behavior('happy')
    await wait(900)
  }

  // ---- Public sequences ---------------------------------------------------

  /** Instantly home: route change, modal, suppression, reduced motion. */
  function snap() {
    // Always invalidate: sleep, wake and the tip hop all run in dock mode with
    // zero displacement, and must be cancellable too.
    token += 1
    drag = null
    drowsing = false
    thrownFast = false
    dropped = false
    hooks.oneShot(null)
    climbing = false
    ready = false
    lostSent = false
    listen(false)
    target = null
    lastRect = null
    Object.assign(st, {
      dockOff: 0,
      perchOff: 0,
      hands: 0,
      sx: 1,
      sy: 1,
      vx: 0,
      vy: 0,
      spin: 0,
    })
    // A sleeping Mầm stays asleep, in the settled pose, not mid-transform.
    Object.assign(
      st,
      asleep ? { dy: frame.size * 0.2, rot: -78 } : { dy: 0, rot: 0 },
    )
    values.moverZ.set(0)
    values.pawScale.set(0)
    setMode('dock')
    hooks.perch?.(null)
    hooks.attention(0)
    hooks.behavior(asleep ? 'sleep' : null)
    render()
  }

  // ---- Climb to a card, perch, and the way home (MB-814 §A) -----------------

  /** Reduced motion: perched on the card without a sequence. */
  async function place(card: MamClimbCard) {
    snap()
    const t = (token += 1)
    measure()
    const rect = await card.measure()
    if (!alive(t) || !rect) return
    target = card
    lastRect = rect
    Object.assign(st, { perchOff: -frame.size * 0.64, hands: 1 })
    setMode('perch')
    listen(true)
    ready = true
    render()
    follow()
    check()
  }

  async function climb(card: MamClimbCard) {
    if (frame.reduced?.()) return place(card)
    const fromDrop = dropped && st.mode === 'home'
    if (!fromDrop && st.mode !== 'dock' && st.mode !== 'perch') snap()
    const t = (token += 1)
    ready = false
    lostSent = false
    climbing = true
    hooks.perch?.(null)
    measure()
    if (asleep && st.mode === 'dock') await wakeSteps(t, true)
    if (!alive(t)) return
    hooks.behavior('curious')
    if (fromDrop) {
      // Let go over the card: Mầm drops out of sight, then comes up behind the card.
      dropped = false
      await tween('dy', frame.height() - st.y + frame.size, 260, ease.inBack, t)
      if (!alive(t)) return
      Object.assign(st, {
        dy: 0,
        rot: 0,
        sx: 1,
        sy: 1,
        dockOff: frame.size + 60,
      })
      setMode('dock')
      render()
    } else if (st.mode === 'perch') {
      if (!(await retreatDown(t))) return
      hooks.behavior('curious')
    } else await tween('dockOff', frame.size + 60, 260, ease.inBack, t)
    if (!alive(t)) return
    const rect = await card.measure()
    if (!alive(t)) return
    if (!rect) {
      // The card went while she dived: she comes back up rather than stay sunk below the dock.
      climbing = false
      await tween('dockOff', 0, 460, ease.back, t)
      if (alive(t)) hooks.behavior(null)
      return
    }
    // Place Mầm behind the card (the clip hides her), then climb in two steps.
    target = card
    lastRect = rect
    st.perchOff = 10
    st.hands = 0
    Object.assign(st, { dockOff: 0, dy: 0, rot: 0, sx: 1, sy: 1 })
    if (st.mode !== 'perch') {
      setMode('perch')
      listen(true)
    }
    hooks.attention(-0.6)
    measure()
    render()
    await tween('hands', 1, 200, ease.back, t)
    await wait(110)
    if (!alive(t)) return
    st.rot = -5
    void tween('rot', 0, 360, ease.back, t)
    await tween('perchOff', -frame.size * 0.3, 190, ease.out, t)
    await wait(90)
    if (!alive(t)) return
    await tween('perchOff', -frame.size * 0.64, 330, ease.back, t)
    if (!alive(t)) return
    climbing = false
    ready = true
    hooks.behavior(null)
    follow()
    check()
  }

  /** Back to the dock; `thanks` first plays the happy squash. */
  async function home(thanks: boolean) {
    if (frame.reduced?.()) return snap()
    // A drop whose climb never began (the summon closed first): go home at once.
    if (dropped && !climbing) return snap()
    if (st.mode !== 'perch') {
      if (!climbing) return
      // Dismissed during the dive: cancel the climb and bring Mầm back up from where she is.
      const t = (token += 1)
      climbing = false
      hooks.perch?.(null)
      hooks.attention(0)
      const below = st.dockOff > 0
      await tween(
        'dockOff',
        0,
        below ? 460 : 200,
        below ? ease.back : ease.out,
        t,
      )
      if (alive(t)) hooks.behavior(null)
      return
    }
    const t = (token += 1)
    climbing = false
    ready = false
    hooks.perch?.(null)
    if (thanks) {
      hooks.behavior('happy')
      await squash(0.9, t)
      await wait(260)
      if (!alive(t)) return
    }
    if (!(await retreatDown(t))) return
    leavePerch()
    hooks.attention(0)
    await tween('dockOff', 0, 460, ease.back, t)
    if (alive(t)) hooks.behavior(null)
  }

  /** Let go over a card (MB-819): no throw; the summon's climb takes over. */
  function dragDrop() {
    if (!drag) return
    token += 1
    drag = null
    dropped = true
    thrownFast = false
    setMode('home')
    hooks.behavior('curious')
  }

  // ---- Welcome flight (MB-894) --------------------------------------------

  const PUFF_EVERY_MS = 110

  /**
   * Flies the plan: Mầm seated in the plane (`pilot`, `pilot_wave`), a landing, the `hop_down`
   * one-shot, then home. Resolves true when it ran to the end, false when `snap` (or anything that
   * takes the token) cut it short. Needs a measured dock and a docked, awake Mầm.
   */
  async function welcome(plan: FlightPlan) {
    if (st.mode !== 'dock' || asleep || st.dockOff !== 0) return false
    const t = (token += 1)
    measure()
    // Reset here, not on the way out: the exiting plane keeps its last opacity, so the unmount fade has one source.
    values.planeOpacity.set(1)
    setMode('welcome')
    let cue: string | null = null
    let nextPuff = 0
    const start = performance.now()
    return new Promise<boolean>((resolve) => {
      settleScene = resolve
      const step = () => {
        if (!alive(t)) return resolve(false)
        const ms = performance.now() - start
        const s = sampleFlight(plan, ms)
        const { plane, seat } = s
        values.planeX.set(plane.x)
        values.planeY.set(plane.y)
        values.planeRotate.set(plane.rot)
        values.planeDir.set(plane.dirX * plane.scale)
        values.planeSquash.set(plane.squashY * plane.scale)
        values.planeGroundBlob.set(plane.groundBlob)
        values.planeOpacity.set(plane.opacity)
        values.moverZ.set(seat.free ? 1 : 0)
        Object.assign(st, {
          x: origin.left + seat.x,
          y: origin.top + seat.y,
          rot: seat.rot,
          sx: seat.dirX * seat.scale,
          sy: seat.scale,
        })
        if (s.cue !== cue) {
          cue = s.cue
          // The loop hands over to the one-shot in one commit (the renderer reads behaviour first).
          if (s.cue === 'hop') {
            hooks.behavior(null)
            hooks.oneShot('hop_down')
          } else hooks.behavior(s.cue)
        }
        if (s.airborne && ms >= nextPuff) {
          nextPuff = ms + PUFF_EVERY_MS
          // The tail, in box px: it flips and scales with the plane about the seat (artboard units, 512 = the box).
          const k = plane.scale
          puffTo(
            (256 + (-70 - 256) * plane.dirX * k) * plan.scale + plane.x,
            (317 + (420 - 317) * k) * plan.scale + plane.y,
            k,
          )
        }
        render()
        if (ms < plan.duration) return void raf(step)
        // Home: back on the dock for the greeting; the plane is gone.
        Object.assign(st, { dockOff: 0, dy: 0, rot: 0, sx: 1, sy: 1 })
        values.moverZ.set(0)
        setMode('dock')
        hooks.behavior(null)
        hooks.oneShot(null)
        render()
        resolve(true)
      }
      // The first frame is set now, so Mầm is already in the plane when the host shows her.
      step()
    })
  }

  /**
   * Plays a timed scene (MB-896): `sample` gives her offset from the dock for each millisecond until `duration`,
   * then she is home. Resolves true at the end, false when `snap` (or a newer sequence) cut it short.
   * `mode` 'scene' is the cinematic one (front layer, click-through); 'hop' keeps her in the dock layer.
   * Needs a measured, docked, awake Mầm, like the welcome flight.
   */
  async function scene(
    duration: number,
    sample: (ms: number) => MamSceneFrame,
    mode: 'scene' | 'hop' = 'scene',
  ) {
    if (st.mode !== 'dock' || asleep || st.dockOff !== 0) return false
    const t = (token += 1)
    measure()
    setMode(mode)
    const start = performance.now()
    return new Promise<boolean>((resolve) => {
      settleScene = resolve
      const step = () => {
        if (!alive(t)) return resolve(false)
        const ms = performance.now() - start
        const next = sample(Math.min(ms, duration))
        Object.assign(st, {
          x: origin.left + next.x,
          y: origin.top + next.y,
          rot: next.rot,
          sx: next.sx,
          sy: next.sy,
        })
        render()
        if (ms < duration) return void raf(step)
        Object.assign(st, { dockOff: 0, dy: 0, rot: 0, sx: 1, sy: 1 })
        setMode('dock')
        render()
        resolve(true)
      }
      step()
    })
  }

  async function sleep() {
    if (asleep || drowsing || st.mode !== 'dock' || st.dockOff !== 0) return
    const t = (token += 1)
    drowsing = true
    hooks.oneShot('drowsy')
    await wait(DROWSY_MS)
    if (!alive(t)) return
    drowsing = false
    asleep = true
    hooks.asleep(true)
    // `drowsy` ends on the sleep face; `sleep` (and its blanket) takes over as Mầm lies down.
    hooks.behavior('sleep')
    hooks.oneShot(null)
    void tween('dy', frame.size * 0.2, 700, ease.inOut, t)
    await tween('rot', -78, 800, ease.inOut, t)
  }

  /** Input during the yawn: Mầm perks up (the `wake` one-shot) instead of falling asleep. */
  function stir() {
    if (!drowsing) return
    token += 1
    drowsing = false
    hooks.oneShot('wake')
  }

  async function wake(quick = false) {
    if (!asleep) return
    const t = (token += 1)
    await wakeSteps(t, quick)
    if (alive(t)) hooks.behavior(null)
  }

  function wakeQuiet() {
    if (!asleep) return
    token += 1
    asleep = false
    hooks.oneShot(null)
    hooks.asleep(false)
    hooks.behavior(null)
    Object.assign(st, { dy: 0, rot: 0 })
    render()
  }

  /** The one-time tip: the hop with `hop_down`, then a `point` once it has landed (owner animation map #16). */
  async function tipHop() {
    if (st.mode !== 'dock' || asleep) return
    const t = (token += 1)
    hooks.oneShot('hop_down')
    await tween('dockOff', -26, 200, ease.out, t)
    if (!alive(t)) return
    await tween('dockOff', 0, 300, ease.back, t)
    await wait(MAM_ONE_SHOT_MS.hop_down - 500)
    if (alive(t)) hooks.oneShot('point')
  }

  // ---- Drag, throw, hop home (design §C) ----------------------------------

  /** `x`, `y` and `at` are where and when the press began. */
  function dragStart(x: number, y: number, at = performance.now()) {
    if (st.mode !== 'dock') return false
    token += 1
    drowsing = false
    hooks.oneShot(null)
    measure()
    wakeQuiet()
    st.x = origin.left
    st.y = origin.top + st.dockOff
    st.dockOff = 0
    drag = { ox: x - st.x, oy: y - st.y, samples: [{ t: at, x, y }] }
    setMode('drag')
    hooks.behavior('dangle') // held by the finger: legs kick, arms up
    render()
    return true
  }

  function dragMove(x: number, y: number) {
    if (!drag) return
    const now = performance.now()
    drag.samples = [...drag.samples, { t: now, x, y }].filter(
      (sample) => now - sample.t < 90,
    )
    const left = x - drag.ox
    const pull = left - st.x
    st.x = left
    st.y = Math.min(y - drag.oy, origin.top)
    st.rot += (clamp(-pull * 1.6, -28, 28) - st.rot) * 0.25
    render()
  }

  /** `at` is when the finger lifted (a drop check may have measured cards since). */
  function dragEnd(x?: number, y?: number, at = performance.now()) {
    if (!drag) return
    // Age the samples against the release, and add the release point: a hold
    // longer than 90 ms leaves nothing to throw with.
    const now = at
    const samples = [
      ...drag.samples,
      ...(x === undefined || y === undefined ? [] : [{ t: now, x, y }]),
    ].filter((sample) => now - sample.t < 90)
    const { vx, vy } = sampleVelocity(samples)
    drag = null
    thrownFast = isFastThrow(vx, vy)
    Object.assign(st, throwFrom(vx, vy))
    setMode('fly')
    hooks.behavior('happy')
    const owner = token
    let last = performance.now()
    const loop = () => {
      if (st.mode !== 'fly' || owner !== token) return
      const now = performance.now()
      const dt = Math.min(0.032, (now - last) / 1000)
      last = now
      const { flight, event } = stepFlight(st, dt, {
        minX: 4,
        maxX: frame.width() - frame.size - 4,
        floor: origin.top,
      })
      Object.assign(st, flight)
      hooks.behavior(st.vy > 0 ? 'curious' : 'happy')
      if (event === 'bounce') void squash(thrownFast ? 0.7 : 0.82, owner)
      render()
      if (event === 'land') void land()
      else raf(loop)
    }
    raf(loop)
  }

  async function land() {
    const t = (token += 1)
    setMode('home')
    Object.assign(st, { vx: 0, vy: 0, spin: 0 })
    hooks.behavior('gentle')
    if (thrownFast) {
      // A hard landing: bigger squash, then a quick shake-off (transform only, never dizzy).
      void squash(0.62, t)
      for (const [deg, ms] of [
        [9, 70],
        [-8, 100],
        [5, 90],
        [0, 90],
      ] as const)
        await tween('rot', deg, ms, ease.out, t)
      thrownFast = false
      await wait(150)
    } else {
      void squash(0.74, t)
      void tween('rot', 0, 380, ease.back, t)
      await wait(520)
    }
    if (!alive(t)) return
    hooks.behavior('happy')
    hooks.oneShot('hop_down')
    for (const step of hopSteps(st.x, origin.left)) {
      if (!alive(t)) return
      const direction = Math.sign(step)
      hooks.attention(direction * 0.8)
      const from = st.x
      const start = performance.now()
      await new Promise<void>((resolve) => {
        const hop = () => {
          if (!alive(t)) return resolve()
          const p = Math.min(1, (performance.now() - start) / 250)
          st.x = from + step * p
          st.dy = -22 * Math.sin(Math.PI * p)
          st.rot = direction * 6 * Math.sin(Math.PI * p)
          render()
          if (p < 1) raf(hop)
          else resolve()
        }
        raf(hop)
      })
      if (!alive(t)) return
      Object.assign(st, { dy: 0, rot: 0 })
      void squash(0.9, t)
      await wait(40)
    }
    if (!alive(t)) return
    hooks.attention(0)
    Object.assign(st, { dockOff: 0, dy: 0, rot: 0 })
    setMode('dock')
    hooks.behavior(null)
    render()
  }

  return {
    /** Where the dock sits and how big it is; call again when either changes. */
    attach(next: MamTravelFrame) {
      frame = next
      measure()
    },
    snap,
    welcome,
    scene,
    sleep,
    wake,
    wakeQuiet,
    stir,
    tipHop,
    dragStart,
    dragMove,
    dragEnd,
    dragDrop,
    climb,
    home,
    /** The card left or went out of reach while she was perched. */
    onLost(handler: () => void) {
      onLost = handler
    },
    /** Where the welcome plane drops its cloud puffs; the host registers its trail here. */
    onPuff(handler: (x: number, y: number, scale: number) => void) {
      puffTo = handler
    },
    isAsleep: () => asleep,
    mode: () => st.mode,
    dispose() {
      token += 1
      settleScene?.(false)
      settleScene = null
      drag = null
      listen(false)
      following = 0
      frames.forEach((id) => cancelAnimationFrame(id))
      timers.forEach((id) => clearTimeout(id))
      frames.clear()
      timers.clear()
    },
  }
}

export type MamTravel = ReturnType<typeof createMamTravel>
