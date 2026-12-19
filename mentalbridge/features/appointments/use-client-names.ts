'use client'

import { useEffect, useMemo, useState } from 'react'

import { consultationBriefBrowserClient } from './api/consultation-brief-browser-client'

export type ClientRef = Readonly<{ accountId: string; name: string }>

/**
 * Appointment id → the client's account and display name for the signed-in specialist.
 * Consultation has no client name; Care's continuity list carries it. Failure keeps callers on their generic label.
 */
export function useClients(enabled = true) {
  const [clients, setClients] = useState<Readonly<Record<string, ClientRef>>>(
    {},
  )
  useEffect(() => {
    if (!enabled) return
    let live = true
    consultationBriefBrowserClient
      .specialistContinuity()
      .then((list) => {
        if (live)
          setClients(
            Object.fromEntries(
              list.items.map((item) => [
                item.appointmentId,
                { accountId: item.userAccountId, name: item.userDisplayName },
              ]),
            ),
          )
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [enabled])
  return clients
}

/** Appointment id → client display name. */
export function useClientNames(enabled = true) {
  const clients = useClients(enabled)
  return useMemo(
    () =>
      Object.fromEntries(
        Object.entries(clients).map(([id, client]) => [id, client.name]),
      ),
    [clients],
  )
}
