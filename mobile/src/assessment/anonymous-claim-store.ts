import * as SecureStore from 'expo-secure-store'

import type { AnonymousSession } from './assessment-contract'

const KEY = 'mentalbridge.anonymous-assessment-claim'
const TTL_MS = 2 * 60 * 60 * 1000
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
}

export type PendingAnonymousClaim = Readonly<{
  sessionId: string
  sessionToken: string
  expiresAt: string
  savedAt: number
}>

export async function savePendingAnonymousClaim(
  session: Pick<AnonymousSession, 'sessionId' | 'sessionToken' | 'expiresAt'>,
  now = Date.now(),
) {
  const value: PendingAnonymousClaim = {
    ...session,
    savedAt: now,
  }
  await SecureStore.setItemAsync(KEY, JSON.stringify(value), options)
}

export async function readPendingAnonymousClaim(
  now = Date.now(),
): Promise<PendingAnonymousClaim | null> {
  const raw = await SecureStore.getItemAsync(KEY, options)
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as PendingAnonymousClaim
    if (
      typeof value.sessionId !== 'string' ||
      typeof value.sessionToken !== 'string' ||
      typeof value.expiresAt !== 'string' ||
      typeof value.savedAt !== 'number' ||
      now - value.savedAt >= TTL_MS ||
      Date.parse(value.expiresAt) <= now
    ) {
      await clearPendingAnonymousClaim()
      return null
    }
    return value
  } catch {
    await clearPendingAnonymousClaim()
    return null
  }
}

export function clearPendingAnonymousClaim() {
  return SecureStore.deleteItemAsync(KEY, options)
}
