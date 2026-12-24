// Ported from mentalbridge/features/mam/use-mam-shot.ts; keep in sync.
import { useCallback, useEffect, useRef, useState } from 'react'

import { MAM_ONE_SHOT_MS, type MamOneShot } from './core/mam-contract'

export interface MamOneShotCommand {
  kind: MamOneShot
  /**
   * Give every command its own key and keep it stable across re-renders. Only the
   * last fired key is remembered: a re-render with it never replays, a different
   * key fires, so reusing an older key (A, B, A) fires again.
   */
  key: string | number
}

/**
 * The host's own one-shot channel (MB-818: drowsy, wake, poke, idle actions).
 * A new command replaces the last one; each drops itself when the asset is done.
 */
// `channel` prefixes the command keys: two channels feed one character, which remembers only the last key.
export function useMamShot(channel = 'local') {
  const [shot, setShot] = useState<MamOneShotCommand | null>(null)
  const count = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const cancel = useCallback(() => {
    clearTimeout(timer.current)
    setShot(null)
  }, [])
  const play = useCallback(
    (kind: MamOneShot) => {
      clearTimeout(timer.current)
      count.current += 1
      setShot({ kind, key: `${channel}:${count.current}` })
      timer.current = setTimeout(() => setShot(null), MAM_ONE_SHOT_MS[kind])
    },
    [channel],
  )
  useEffect(() => () => clearTimeout(timer.current), [])
  return { shot, play, cancel }
}
