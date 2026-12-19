import { useNavigation } from 'expo-router'
import { useSyncExternalStore } from 'react'

type ScreenNavigation = ReturnType<typeof useNavigationOrNull>

/** The navigation object of the screen this hook sits in; null outside a navigator (unit tests). */
function useNavigationOrNull() {
  try {
    // `useNavigation` throws after its context reads, so the hook order does not change between renders.
    return useNavigation()
  } catch {
    return null
  }
}

/**
 * The screen's navigation object, read from context only: it never changes on a focus change, so the caller does not
 * re-render when the user switches tabs. A control stores it and asks `isScreenFocused` when it is looked at.
 */
export const useScreenNavigation = useNavigationOrNull

/** Outside a navigator (unit tests) the screen counts as focused. */
export const isScreenFocused = (navigation: ScreenNavigation | null) =>
  navigation?.isFocused() ?? true

const focusListeners = new Set<() => void>()
const focusChanged = () => focusListeners.forEach((listener) => listener())

/** The registries (page controls, targets, the offer) re-read focus once per change, not once per control. */
export function subscribeScreenFocus(listener: () => void) {
  focusListeners.add(listener)
  return () => {
    focusListeners.delete(listener)
  }
}

/**
 * Constant `screenListeners` for a navigator: one focus source per navigator instead of two listeners on every control.
 * A constant object, so the navigator is not re-rendered by it.
 */
export const screenFocusListeners = {
  focus: focusChanged,
  blur: focusChanged,
} as const

/**
 * A screen stays mounted under the one pushed over it: its offer must leave the dock while it is not the screen the
 * user is on (the web unmounts the page). Outside a navigator the screen counts as focused. Re-renders its caller on a
 * focus change: use it only in a small leaf, never at the top of a screen.
 */
export function useScreenFocused() {
  const navigation = useNavigationOrNull()
  return useSyncExternalStore(
    (listener) => {
      if (!navigation) return () => undefined
      const stops = [
        navigation.addListener('focus', listener),
        navigation.addListener('blur', listener),
      ]
      return () => stops.forEach((stop) => stop())
    },
    () => navigation?.isFocused() ?? true,
    () => true,
  )
}
