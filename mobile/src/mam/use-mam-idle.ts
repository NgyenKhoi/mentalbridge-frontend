// Ported from mentalbridge/features/mam/use-mam-idle.ts; keep in sync.
import { useEffect, useRef } from 'react'

import { subscribeMamTouch } from './mam-input'

// Design §D: input is a touch or a scroll (the web also counts keys, wheel and pointer moves).
const IDLE_MS = 60_000

/**
 * Calls `onIdle` once after 60 s without input while `enabled`. Any input
 * restarts the wait; turning `enabled` off drops it, turning it on starts anew.
 */
export function useMamIdle(enabled: boolean, onIdle: () => void) {
  const latest = useRef(onIdle)
  useEffect(() => {
    latest.current = onIdle
  })
  useEffect(() => {
    if (!enabled) return
    let timer = setTimeout(() => latest.current(), IDLE_MS)
    const unsubscribe = subscribeMamTouch(({ start }) => {
      // A finger that stays down moves for a while: only a new touch restarts the wait.
      if (!start) return
      clearTimeout(timer)
      timer = setTimeout(() => latest.current(), IDLE_MS)
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [enabled])
}
