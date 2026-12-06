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

export function emitMamTouch(touch: MamTouch) {
  listeners.forEach((listener) => listener(touch))
}
