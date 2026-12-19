'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'

import { mamDaypart } from './mam-daypart'

// Design §D: input is a pointer move or press, a key, a wheel turn, a touch or a scroll.
const IDLE_MS = 60_000
/** Late at night Mầm dozes off soon after the user goes still (owner 2026-12-06). */
export const MAM_NIGHT_IDLE_MS = 8_000
export const MAM_INPUT_EVENTS = [
  'pointermove',
  'pointerdown',
  'keydown',
  'wheel',
  'touchstart',
  'scroll',
] as const

/**
 * Calls `onIdle` once after `ms` (60 s) without input while `enabled`. Any input
 * restarts the wait; turning `enabled` off drops it, turning it on starts anew.
 */
export function useMamIdle(
  enabled: boolean,
  onIdle: () => void,
  ms: number = IDLE_MS,
) {
  const latest = useRef(onIdle)
  useEffect(() => {
    latest.current = onIdle
  })
  useEffect(() => {
    if (!enabled) return
    let timer = setTimeout(() => latest.current(), ms)
    const restart = () => {
      clearTimeout(timer)
      timer = setTimeout(() => latest.current(), ms)
    }
    for (const type of MAM_INPUT_EVENTS)
      window.addEventListener(type, restart, { capture: true, passive: true })
    return () => {
      clearTimeout(timer)
      for (const type of MAM_INPUT_EVENTS)
        window.removeEventListener(type, restart, { capture: true })
    }
  }, [enabled, ms])
}

const everyMinute = (onChange: () => void) => {
  const timer = setInterval(onChange, 60_000)
  return () => clearInterval(timer)
}

/** True from 22:00 to 05:00 local time, read again each minute; false on the server. */
export const useMamLateNight = () =>
  useSyncExternalStore(
    everyMinute,
    () => mamDaypart() === 'LATE_NIGHT',
    () => false,
  )
