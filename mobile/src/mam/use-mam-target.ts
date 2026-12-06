// Ported from mentalbridge/features/mam/use-mam-target.ts; keep in sync.
// Cards and the page register here from props (a kind and allowlisted ids, never screen text). The dock host reads
// them; with no host nothing listens, so registering costs nothing. A card is a view: the host measures it in window
// coordinates when Mầm climbs to it or a drag is released over it.
import {
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react'
import { AccessibilityInfo, findNodeHandle, type View } from 'react-native'

import { TourScrollContext } from '@/onboarding/tour-target'

import type { MamClimbCard } from './core/mam-travel'
import {
  resolveMamTarget,
  type MamAnswer,
  type MamIntent,
  type MamTarget,
  type MamTargetDescriptor,
  type MamTargetKind,
} from './core/mam-targets'
import { measureMamRect } from './mam-yield'
import { useScreenFocused } from './use-screen-focused'

/**
 * A target's own answer for a starter (SupportPlan). Null falls through to the
 * reviewed copy; a rejection becomes the target's fallback text.
 */
export type MamResolver = (
  intent: MamIntent,
  context: Readonly<{
    signal: AbortSignal
    isRegistered: (kind: MamTargetKind) => boolean
  }>,
) => Promise<MamAnswer | null>

export type CardRef = RefObject<View | null>

const elements = new Map<CardRef, MamTarget>()
// The scroll of the screen a card sits in, so "Đưa mình tới đó" can bring it into view.
const reveals = new Map<CardRef, (node: View) => void>()
const resolvers = new WeakMap<MamTarget, MamResolver>()
let pageTarget: MamTarget | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

export function subscribeMamTargets(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The card as the climb sees it: its top edge in window coordinates, null when it is gone or empty. */
export const climbCardOf = (ref: CardRef): MamClimbCard => ({
  async measure() {
    const rect = await measureMamRect(ref.current)
    return rect
      ? {
          left: rect.x,
          top: rect.y,
          right: rect.x + rect.width,
          bottom: rect.y + rect.height,
        }
      : null
  },
})

/** The ref of a registered card of this kind, or null. */
export function findMamTargetRef(kind: MamTargetKind): CardRef | null {
  for (const [ref, target] of elements)
    if (target.kind === kind && ref.current) return ref
  return null
}

/**
 * The registered card under a window point: what a drag released there would summon on. The smallest card wins, so
 * a card inside a section answers for itself. Page targets never match.
 */
export async function mamDropTargetAt(x: number, y: number) {
  const hits = await Promise.all(
    [...elements].map(async ([ref, target]) => {
      const rect = await measureMamRect(ref.current)
      return rect &&
        x >= rect.x &&
        x <= rect.x + rect.width &&
        y >= rect.y &&
        y <= rect.y + rect.height
        ? { ref, target, area: rect.width * rect.height, rect }
        : null
    }),
  )
  const hit = hits
    .filter((entry) => entry !== null)
    .sort((a, b) => a.area - b.area)[0]
  return hit ? { ref: hit.ref, target: hit.target, rect: hit.rect } : null
}

/** Whether this card is still registered (mounted, on the focused screen). */
export const isMamTargetMounted = (ref: CardRef) =>
  elements.has(ref) && ref.current !== null

/** Scrolls the card into view in its own screen and moves the screen reader there. */
export function revealMamTarget(ref: CardRef) {
  const node = ref.current
  if (!node) return
  reveals.get(ref)?.(node)
  const handle = findNodeHandle(node)
  if (handle) AccessibilityInfo.setAccessibilityFocus(handle)
}

export const getMamPageTarget = () => pageTarget
export const getMamResolver = (target: MamTarget) => resolvers.get(target)

/** True while at least one card is registered (the tip needs a card to point at). */
export function useHasMamElementTarget() {
  return useSyncExternalStore(
    subscribeMamTargets,
    () => elements.size > 0,
    () => false,
  )
}

// The registered resolver always calls the latest one, so a re-render never re-registers the target.
function useLatestResolver(resolver: MamResolver | undefined) {
  const latest = useRef(resolver)
  useEffect(() => {
    latest.current = resolver
  })
  const [stable] = useState(
    (): MamResolver => (intent, context) =>
      latest.current ? latest.current(intent, context) : Promise.resolve(null),
  )
  return resolver ? stable : undefined
}

/**
 * Registers the view the returned ref lands on. Only the kind and allowlisted context ids are kept; an invalid
 * descriptor, or null (a safety state), registers nothing. A screen stays mounted under the one pushed over it, so a
 * card registers only while its screen is the focused one: a drop or a page answer never finds a card out of sight.
 */
export function useMamTarget(
  descriptor: MamTargetDescriptor | null,
  resolver?: MamResolver,
) {
  const ref = useRef<View>(null)
  const kind = descriptor?.kind ?? null
  const context = JSON.stringify(descriptor?.context ?? {})
  const stableResolver = useLatestResolver(resolver)
  const reveal = useContext(TourScrollContext)
  const focused = useScreenFocused()
  useEffect(() => {
    const target =
      kind && focused
        ? resolveMamTarget({ kind, context: JSON.parse(context) })
        : null
    if (!target) return
    elements.set(ref, target)
    if (reveal) reveals.set(ref, reveal)
    if (stableResolver) resolvers.set(target, stableResolver)
    notify()
    return () => {
      elements.delete(ref)
      reveals.delete(ref)
      notify()
    }
  }, [kind, context, stableResolver, reveal, focused])
  return ref
}

/**
 * Registers the page-level target behind "Hỏi Mầm về trang này". A changed `identity` (the tab, the focus)
 * re-registers it, which closes an open answer about the old one without starting a request.
 */
export function useMamPageTarget(
  descriptor: MamTargetDescriptor | null,
  resolver?: MamResolver,
  identity?: string,
) {
  const kind = descriptor?.kind ?? null
  const stableResolver = useLatestResolver(resolver)
  const focused = useScreenFocused()
  useEffect(() => {
    const target = kind && focused ? resolveMamTarget({ kind }) : null
    if (!target?.page) return
    pageTarget = target
    if (stableResolver) resolvers.set(target, stableResolver)
    notify()
    return () => {
      if (pageTarget === target) pageTarget = null
      notify()
    }
  }, [kind, stableResolver, identity, focused])
}

export function useMamPageTargetValue() {
  return useSyncExternalStore(subscribeMamTargets, getMamPageTarget, () => null)
}

export const registeredMamTargetCount = () => elements.size
