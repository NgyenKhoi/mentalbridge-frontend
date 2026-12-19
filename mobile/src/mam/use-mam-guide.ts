// Ported from mentalbridge/features/mam/use-mam-guide.ts; keep in sync.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { mamEventBus } from './core/mam-events'
import {
  actGuide,
  mamGuideBus,
  parseMamGuideEvent,
  readGuide,
  reduceGuide,
  sequenceFor,
  startGuideSession,
  syncGuideFromServer,
  writeGuide,
  writeGuideLocal,
  type MamBubbleSpec,
  type MamGuideAction,
  type MamGuideMotion,
  type MamGuideState,
} from './core/mam-guide'
import type { AiConsent } from './mam-consent'

const CONSENT_MOTION: MamGuideMotion = { loop: 'gentle' }

// "Once per page session" is once per app run on mobile: the memory below lives until the app is closed.
const sessionSeen = new Set<string>()
const indexes = new Map<string, number>()
const storedIndex = (accountId: string) => indexes.get(accountId) ?? 0
const storeIndex = (accountId: string, index: number) => {
  if (index > 0) indexes.set(accountId, index)
  else indexes.delete(accountId)
}

/** Tests only: a fresh app run. */
export const resetMamGuideSessionForTests = () => {
  sessionSeen.clear()
  indexes.clear()
}

export interface MamGuideView {
  bubble: MamBubbleSpec | null
  /** For the dock's data attribute: no guide, nothing pending, or a sequence waiting. */
  status: 'none' | 'idle' | 'pending'
  /** The bubble's place in its sequence; keys the in-place text swap. */
  step: number
  /** Whether Mầm may say what she read: L2 granted, so the story can use its context line. */
  context: boolean
  /** Where the bubble sits in its sequence, for the progress dots. */
  progress: Readonly<{ at: number; total: number }>
  /** What Mầm does while the bubble is up (the consent bubble: a gentle look). */
  motion: MamGuideMotion | null
  /** Stable per bubble: the dock plays its one-shot once. */
  key: string
  next(): void
  act(action: MamGuideAction): void
  consented(result: AiConsent | 'later'): void
  close(): void
}

/**
 * The guide for the signed-in account: listens to guide events (and the verified `resource-done`), keeps
 * the state in storage and walks the pending sequence one bubble at a time. `allowed` false (Mầm away,
 * hidden, a modal, the safety page) holds the sequence where it is; it resumes when Mầm is back.
 */
export function useMamGuide(
  accountId: string | null,
  allowed: boolean,
): MamGuideView {
  const [state, setState] = useState<MamGuideState | null>(null)
  const [index, setIndex] = useState(0)
  const [context, setContext] = useState(false)
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  })

  const save = useCallback(
    (next: MamGuideState | null) => {
      if (!accountId || !next || next === stateRef.current) return
      writeGuide(accountId, next)
      setState(next)
    },
    [accountId],
  )

  // Storage is read after mount (it differs from the server render), like the other Mầm state. Then the
  // server copy is read once: it wins over the local cache (a new device picks up where the user left off).
  useEffect(() => {
    let cancelled = false
    const begin = (id: string, guide: MamGuideState | null) => {
      let loaded = guide
      if (loaded && !sessionSeen.has(id)) {
        sessionSeen.add(id)
        const session = startGuideSession(loaded)
        if (session !== loaded) writeGuide(id, (loaded = session))
      }
      return loaded
    }
    const timer = setTimeout(() => {
      if (!accountId) {
        setState(null)
        return
      }
      const local = begin(accountId, readGuide(accountId))
      // The ref moves now, not after the render: the server answer is compared against it.
      stateRef.current = local
      setState(local)
      setIndex(storedIndex(accountId))
      void syncGuideFromServer(accountId).then((remote) => {
        // An answer given while the server was read is newer than that copy: keep it.
        if (cancelled || !remote || stateRef.current !== local) return
        writeGuideLocal(accountId, remote)
        setState(begin(accountId, remote))
        setIndex(storedIndex(accountId))
      })
    }, 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [accountId])

  useEffect(() => {
    if (!accountId) return
    const now = () => new Date().toISOString()
    const onGuide = (detail: unknown) => {
      const parsed = parseMamGuideEvent(detail, accountId)
      if (!parsed) return
      const current = stateRef.current ?? readGuide(accountId)
      const next = reduceGuide(current, parsed, now())
      if (next && next.pending !== current?.pending) {
        setIndex(0)
        storeIndex(accountId, 0)
      }
      if (next && next !== current) {
        writeGuide(accountId, next)
        setState(next)
      }
    }
    // A resource finished or a plan activity marked done (Care confirmed it) count as the guide's practice step.
    const offGuide = mamGuideBus.subscribe(onGuide)
    const offEvents = mamEventBus.subscribe((event) => {
      if (event.type === 'resource-done')
        onGuide({ type: 'resource-done', accountId })
      else if (event.type === 'support-done')
        onGuide({ type: 'plan-activity-done', accountId })
    })
    return () => {
      offGuide()
      offEvents()
    }
  }, [accountId])

  const bubbles = useMemo(
    () =>
      state?.pending && !state.graduatedAt
        ? sequenceFor(state.pending, state)
        : [],
    [state],
  )
  const bubble = allowed ? (bubbles[index] ?? null) : null

  const finish = useCallback(
    (next: MamGuideState) => {
      if (!accountId) return
      setIndex(0)
      storeIndex(accountId, 0)
      save(next)
    },
    [accountId, save],
  )

  const next = useCallback(() => {
    if (!accountId || !stateRef.current) return
    const at = index + 1
    if (at >= bubbles.length) {
      finish({ ...stateRef.current, pending: null })
      return
    }
    setIndex(at)
    storeIndex(accountId, at)
  }, [accountId, bubbles.length, finish, index])

  const act = useCallback(
    (action: MamGuideAction) => {
      const current = stateRef.current
      if (!current) return
      // Navigating actions are links: the bubble's Link moves the page, this records the answer.
      finish(actGuide(current, action.go, new Date().toISOString()))
    },
    [finish],
  )

  const consented = useCallback(
    (result: AiConsent | 'later') => {
      setContext(result !== 'later' && result.l2)
      next()
    },
    [next],
  )

  /** The close button: "Để sau đi" for the step on offer; Mầm offers it again once, next session. */
  const close = useCallback(() => {
    const current = stateRef.current
    if (!current) return
    finish(actGuide(current, 'decline', new Date().toISOString()))
  }, [finish])

  const status = !state
    ? 'none'
    : state.pending && !state.graduatedAt
      ? 'pending'
      : 'idle'
  return {
    bubble,
    status,
    step: index,
    context,
    progress: { at: index, total: bubbles.length },
    motion: !bubble
      ? null
      : bubble.kind === 'consent'
        ? CONSENT_MOTION
        : (bubble.motion ?? null),
    key: `${state?.pending?.after ?? ''}:${index}`,
    next,
    act,
    consented,
    close,
  }
}
