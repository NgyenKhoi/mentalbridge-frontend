// Ported from mentalbridge/features/mam/mam-gaze.ts; keep in sync.
// The eased gaze source. The pointer hooks and the DOM typing check stay on the web; mobile feeds it the last touch point.
import { useSyncExternalStore } from 'react'

/** Pointer gaze (MB-818): written straight to the asset, so a moving pointer never re-renders React. */
export interface MamGazeSource {
  get(): number
  subscribe(listener: () => void): () => void
}

// MB-818 goal 1: the pointer within this distance of the dock turns Mầm's eyes.
export const GAZE_RADIUS_PX = 320
// A pointer this far to one side turns the eyes all the way (clamped -1…1).
const GAZE_FULL_PX = 160
export const GAZE_RESET_MS = 2000
const GAZE_EASE = 0.28
const GAZE_SNAP = 0.01

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

/** Horizontal gaze for a pointer offset from the dock centre; 0 beyond the radius. */
export const gazeTarget = (dx: number, dy: number) =>
  Math.hypot(dx, dy) > GAZE_RADIUS_PX ? 0 : clamp(dx / GAZE_FULL_PX, -1, 1)

export type MamGaze = MamGazeSource & {
  /** Where the dock centre is, read once per animation frame while the eyes move. */
  bind(center: () => { x: number; y: number } | null): void
  /** The pointer is within the radius of the dock (owner animation map #7: she looks curious while it is). */
  near(): boolean
  subscribeNear(listener: () => void): () => void
  move(x: number, y: number): void
  /** Back to the centre: eased after 2 s without moves, at once (`snap`) on disable. */
  reset(snap?: boolean): void
  dispose(): void
}

/**
 * Eased pointer gaze. It runs one animation frame per change and none at rest:
 * a move only stores the point, the next frame reads the dock and eases.
 */
export function createMamGaze(
  initialCenter: () => { x: number; y: number } | null = () => null,
): MamGaze {
  let center = initialCenter
  const listeners = new Set<() => void>()
  const nearListeners = new Set<() => void>()
  let near = false
  const setNear = (next: boolean) => {
    if (next === near) return
    near = next
    nearListeners.forEach((listener) => listener())
  }
  let value = 0
  let target = 0
  let point: { x: number; y: number } | null = null
  let frame = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const step = () => {
    frame = 0
    if (point) {
      const c = center()
      target = c ? gazeTarget(point.x - c.x, point.y - c.y) : 0
      setNear(!!c && Math.hypot(point.x - c.x, point.y - c.y) <= GAZE_RADIUS_PX)
      point = null
    }
    const next =
      Math.abs(target - value) < GAZE_SNAP
        ? target
        : value + (target - value) * GAZE_EASE
    if (next !== value) {
      value = next
      listeners.forEach((listener) => listener())
    }
    if (value !== target) frame = requestAnimationFrame(step)
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(step)
  }
  const reset = (snap = false) => {
    clearTimeout(timer)
    point = null
    target = 0
    setNear(false)
    if (!snap) return schedule()
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    if (value !== 0) {
      value = 0
      listeners.forEach((listener) => listener())
    }
  }

  return {
    get: () => value,
    bind(next) {
      center = next
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    near: () => near,
    subscribeNear(listener) {
      nearListeners.add(listener)
      return () => void nearListeners.delete(listener)
    },
    move(x, y) {
      point = { x, y }
      clearTimeout(timer)
      timer = setTimeout(() => reset(), GAZE_RESET_MS)
      schedule()
    },
    reset,
    dispose() {
      clearTimeout(timer)
      if (frame) cancelAnimationFrame(frame)
      frame = 0
      listeners.clear()
      nearListeners.clear()
    },
  }
}

/** Whether the touch is near the dock; re-renders only when that flips. */
export const useMamGazeNear = (gaze: MamGaze) =>
  useSyncExternalStore(gaze.subscribeNear, gaze.near, () => false)
