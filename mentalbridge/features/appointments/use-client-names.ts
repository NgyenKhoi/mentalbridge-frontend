'use client'

import { useEffect, useState } from 'react'

import { consultationBriefBrowserClient } from './api/consultation-brief-browser-client'

/**
 * Appointment id → client display name for the signed-in specialist.
 * Consultation has no client name; Care's continuity list carries it. Failure keeps callers on their generic label.
 */
export function useClientNames(enabled = true) {
  const [names, setNames] = useState<Readonly<Record<string, string>>>({})
  useEffect(() => {
    if (!enabled) return
    let live = true
    consultationBriefBrowserClient
      .specialistContinuity()
      .then((list) => {
        if (live)
          setNames(
            Object.fromEntries(
              list.items.map((item) => [
                item.appointmentId,
                item.userDisplayName,
              ]),
            ),
          )
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [enabled])
  return names
}
