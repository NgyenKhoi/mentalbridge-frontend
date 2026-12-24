// Ported from mentalbridge/features/mam/mam-saved.ts; keep in sync.
import { useEffect, useRef, useState } from 'react'

import { createMamBus } from './core/mam-bus'
import { MAM_ONE_SHOT_MS } from './core/mam-contract'
import type { MamOneShotCommand } from './use-mam-shot'

// A feature reports a save the backend has confirmed (never a pending or failed one); the dock answers with one
// `nod` (MB-818: the same nod for every content, never a celebration) when every condition holds.
const savedBus = createMamBus<undefined>()

export const dispatchMamSaved = () => savedBus.emit(undefined)

/** The one-shot to feed `MamCharacter`; null while idle or once cut short. */
export function useMamSaved(
  allowed: boolean,
  pathname: string,
): MamOneShotCommand | null {
  const [playing, setPlaying] = useState<MamOneShotCommand | null>(null)
  const [route, setRoute] = useState(pathname)
  if (route !== pathname) {
    setRoute(pathname)
    if (playing) setPlaying(null)
  }
  // Withdrawn eligibility (a modal, a hide zone) discards the pending save, so a remounted character never replays it.
  if (!allowed && playing) setPlaying(null)
  const count = useRef(0)
  const allowedRef = useRef(allowed)
  useEffect(() => {
    allowedRef.current = allowed
  })
  useEffect(
    () =>
      savedBus.subscribe(() => {
        if (!allowedRef.current) return
        count.current += 1
        setPlaying({ kind: 'nod', key: `saved:${count.current}` })
      }),
    [],
  )
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => setPlaying(null), MAM_ONE_SHOT_MS.nod)
    return () => clearTimeout(timer)
  }, [playing])
  return allowed ? playing : null
}
