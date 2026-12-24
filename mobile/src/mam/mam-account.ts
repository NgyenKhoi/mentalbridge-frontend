import { useSyncExternalStore } from 'react'

// Who Mầm is for: the signed-in USER account the dock host serves. A screen that reports a verified save has no
// React path to the host, so it asks here (the web's `slottedMamAccountId`).
let current: string | null = null
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const setMamAccountId = (accountId: string | null) => {
  if (current === accountId) return
  current = accountId
  listeners.forEach((listener) => listener())
}
export const currentMamAccountId = () => current

/** The signed-in account while the dock host is mounted (the web's `useMamAccountId`). */
export const useMamAccountId = () =>
  useSyncExternalStore(subscribe, currentMamAccountId, () => null)
