import * as SecureStore from 'expo-secure-store'
import { useSyncExternalStore } from 'react'

// ADR "User controls": hide, motion and the tip are per device and kept; mute is per session (memory only). The web
// keeps the same four flags in localStorage / sessionStorage (`features/mam/mam-preferences.ts`).
const HIDDEN_KEY = 'mentalbridge_mam_hidden'
const MOTION_KEY = 'mentalbridge_mam_motion'
const TIP_SEEN_KEY = 'mentalbridge_mam_tip_seen'

export type MamPreferences = Readonly<{
  hidden: boolean
  muted: boolean
  /** The user's own "Chuyển động" switch is off; the system setting is read separately. */
  motionOff: boolean
  tipSeen: boolean
}>

let state: MamPreferences = {
  hidden: false,
  muted: false,
  motionOff: false,
  tipSeen: false,
}
const listeners = new Set<() => void>()
let hydrated: Promise<void> | null = null

const set = (patch: Partial<MamPreferences>) => {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

const save = (key: string, value: string) =>
  // A device without secure storage keeps the choice for this session only.
  void SecureStore.setItemAsync(key, value).catch(() => undefined)

function hydrate() {
  hydrated ??= Promise.all(
    [HIDDEN_KEY, MOTION_KEY, TIP_SEEN_KEY].map((key) =>
      SecureStore.getItemAsync(key).catch(() => null),
    ),
  ).then(([hidden, motion, tip]) => {
    set({
      hidden: hidden === 'true',
      motionOff: motion === 'reduced',
      tipSeen: tip === 'true',
    })
  })
  return hydrated
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  void hydrate()
  return () => {
    listeners.delete(listener)
  }
}

/** Read by the dock host. */
export const useMamPreferences = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  )

export const setMamHidden = (hidden: boolean) => {
  set({ hidden })
  save(HIDDEN_KEY, String(hidden))
}
export const setMamMuted = (muted: boolean) => set({ muted })
export const setMamMotionOff = (off: boolean) => {
  set({ motionOff: off })
  save(MOTION_KEY, off ? 'reduced' : 'full')
}
export const setMamTipSeen = () => {
  set({ tipSeen: true })
  save(TIP_SEEN_KEY, 'true')
}

/** Tests only: a fresh app start. */
export function resetMamPreferences() {
  state = { hidden: false, muted: false, motionOff: false, tipSeen: false }
  hydrated = null
  listeners.forEach((listener) => listener())
}
