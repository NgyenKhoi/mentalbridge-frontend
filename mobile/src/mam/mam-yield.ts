// Mầm yields to the page's own controls (web `MamDockHost` overlap check): every control registers its view here, and
// the dock host measures them against her box. React Native has no DOM to scan, so what registers is what she can
// yield to: the house `Pressable` (`@/mam/Pressable`, which every feature imports), `PressableScale`, `PrimaryButton`,
// the screen footer and the floating safety button. The host re-measures when this set changes (a screen or a list
// row mounts or unmounts) and on scroll, keyboard and focus events, not on a fixed beat.
import { createContext, useContext, useEffect, type RefObject } from 'react'
import type { View } from 'react-native'

import { useScreenFocused } from './use-screen-focused'

export type MamRect = Readonly<{
  x: number
  y: number
  width: number
  height: number
}>

type ActionRef = RefObject<View | null>
const actions = new Set<ActionRef>()
const listeners = new Set<() => void>()

/** The host hears that a page control appeared or went (a screen, a list row): time to look again. */
export function subscribeMamActions(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
const changed = () => listeners.forEach((listener) => listener())

/** Mầm's own menu and bubbles are not page actions: their subtree turns registration off. */
export const MamYieldIgnore = createContext(false)

/**
 * Registers a page control for as long as it is mounted and its screen is the focused one: a screen stays attached
 * under the one pushed over it, and its controls must not make her yield over the screen the user sees.
 */
export function useMamPageAction(ref: ActionRef, enabled = true) {
  const ignored = useContext(MamYieldIgnore)
  const focused = useScreenFocused()
  useEffect(() => {
    if (ignored || !enabled || !focused) return
    actions.add(ref)
    changed()
    return () => {
      actions.delete(ref)
      changed()
    }
  }, [ref, ignored, enabled, focused])
}

/** Where a view is in the window now; null when it is detached, empty or does not answer. */
export function measureMamRect(node: View | null): Promise<MamRect | null> {
  return new Promise((resolve) => {
    if (!node) return resolve(null)
    // A detached view may never call back.
    const timer = setTimeout(() => resolve(null), 120)
    try {
      node.measureInWindow((x, y, width, height) => {
        clearTimeout(timer)
        resolve(
          [x, y, width, height].every(Number.isFinite) &&
            width > 0 &&
            height > 0
            ? { x, y, width, height }
            : null,
        )
      })
    } catch {
      clearTimeout(timer)
      resolve(null)
    }
  })
}

export const mamRectsOverlap = (a: MamRect, b: MamRect) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height

/** The first registered control that is on screen under `covered`, or null. */
export async function mamActionHit(
  covered: MamRect,
  screen: Readonly<{ width: number; height: number }>,
): Promise<MamRect | null> {
  const rects = await Promise.all(
    [...actions].map((ref) => measureMamRect(ref.current)),
  )
  return (
    rects.find(
      (rect): rect is MamRect =>
        rect !== null &&
        rect.x + rect.width > 0 &&
        rect.y + rect.height > 0 &&
        rect.x < screen.width &&
        rect.y < screen.height &&
        mamRectsOverlap(covered, rect),
    ) ?? null
  )
}

export const registeredMamActionCount = () => actions.size

/** Her drawn body inside the dock box: the box's transparent margin (sides and top) is not under any control. */
export const MAM_BODY_INSET = { x: 0.12, top: 0.15 } as const
export const mamBodyRect = (box: MamRect): MamRect => ({
  x: box.x + box.width * MAM_BODY_INSET.x,
  y: box.y + box.height * MAM_BODY_INSET.top,
  width: box.width * (1 - 2 * MAM_BODY_INSET.x),
  height: box.height * (1 - MAM_BODY_INSET.top),
})

/**
 * Where a control sat under her, as a comparable key. She only peeks once the same control sits in the same place on
 * two looks in a row (a page at rest): a row sliding past under a scroll never does.
 */
export const mamHitKey = (hit: MamRect | null) =>
  hit ? [hit.x, hit.y, hit.width, hit.height].map(Math.round).join(',') : null
