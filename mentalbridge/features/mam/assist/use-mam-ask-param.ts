'use client'

import { useEffect, useRef } from 'react'

/**
 * A link from the other page ("/specialists?mam=book", "/support-plan?mam=tasks") asks Mầm to start here. The server
 * page reads the param and passes `requested`; `ask` runs once (it is null while Mầm may not be asked, so it waits),
 * then the param leaves the address bar without a navigation.
 */
export function useMamAskParam(requested: boolean, ask: (() => void) | null) {
  const done = useRef(false)
  useEffect(() => {
    if (!requested) {
      done.current = false
      return
    }
    if (!ask || done.current) return
    done.current = true
    ask()
    window.history.replaceState(null, '', window.location.pathname)
  }, [requested, ask])
}
