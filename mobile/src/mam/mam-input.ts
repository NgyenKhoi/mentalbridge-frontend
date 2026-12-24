// Every touch on the screen, seen by Mầm without taking it from the screen's own controls: the user layout hands
// `onTouchStart` / `onTouchMove` of its root view to `emitMamTouch`. It replaces the web's window pointer, key, wheel
// and scroll listeners (idle sleep, gaze, the cancel of a cinematic look, a drowsy Mầm stirring).
export type MamTouch = Readonly<{
  /** Window coordinates of the touch. */
  x: number
  y: number
  /** A new finger down; a move is a scroll or a drag. */
  start: boolean
}>

const listeners = new Set<(touch: MamTouch) => void>()

export function subscribeMamTouch(listener: (touch: MamTouch) => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

// A finger reports a move every frame (up to 120 a second); Mầm's gaze, yield and travel listeners need a tenth of it.
export const MAM_TOUCH_MOVE_MS = 100
let lastMoveAt = 0
let trailing: ReturnType<typeof setTimeout> | undefined
let held: MamTouch | null = null

const dispatch = (touch: MamTouch) =>
  listeners.forEach((listener) => listener(touch))

/**
 * A touch start goes out at once. Moves go out at most every 100 ms: the first at once (leading), then the latest
 * one that arrived in between (trailing), so the last point of a scroll is never lost.
 */
export function emitMamTouch(touch: MamTouch) {
  if (touch.start) {
    clearTimeout(trailing)
    trailing = undefined
    held = null
    lastMoveAt = Date.now()
    return dispatch(touch)
  }
  const wait = lastMoveAt + MAM_TOUCH_MOVE_MS - Date.now()
  if (wait <= 0) {
    lastMoveAt = Date.now()
    return dispatch(touch)
  }
  held = touch
  trailing ??= setTimeout(() => {
    trailing = undefined
    lastMoveAt = Date.now()
    const last = held
    held = null
    if (last) dispatch(last)
  }, wait)
}
