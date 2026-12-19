// Ported from mentalbridge/features/mam/use-mam-award-reads.ts; keep in sync.
import { useEffect } from 'react'
import { AppState } from 'react-native'

import { isMamCelebrationRoute } from './core/mam-routes'
import { useMamPreferences } from './mam-preferences'

// ADR "Reward watcher": reads on dock-route entry and when the app returns to the foreground, never
// closer than 5 min, no background polling.
const MIN_GAP_MS = 5 * 60_000

// Module level so every host mount and route change shares one cadence.
let lastRead: { accountId: string; at: number } | null = null

/**
 * The read only feeds the director: the reward API reports each successful response as an owner read
 * (`mam-celebrations` bus); a failure here is silent and never baselines. Bingo is not read here: its
 * snapshots come from the Resources and Rewards screens.
 */
export function useMamAwardReads({
  accountId,
  pathname,
  readAchievements,
}: Readonly<{
  accountId: string | null
  pathname: string
  readAchievements: () => Promise<unknown>
}>) {
  const { hidden } = useMamPreferences()
  const active =
    accountId !== null && !hidden && isMamCelebrationRoute(pathname)

  useEffect(() => {
    if (!active) return
    const read = () => {
      const now = Date.now()
      if (lastRead?.accountId === accountId && now - lastRead.at < MIN_GAP_MS)
        return
      // Stamped before the request: a failing backend is not retried within 5 min.
      lastRead = { accountId, at: now }
      void readAchievements().catch(() => undefined)
    }
    read()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') read()
    })
    return () => subscription.remove()
  }, [active, accountId, pathname, readAchievements])
}

export const resetMamAwardReads = () => {
  lastRead = null
}
