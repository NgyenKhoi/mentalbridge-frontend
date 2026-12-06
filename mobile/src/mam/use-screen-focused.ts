import { useNavigation } from 'expo-router'
import { useSyncExternalStore } from 'react'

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
 * A screen stays mounted under the one pushed over it: its offer must leave the dock while it is not the screen the
 * user is on (the web unmounts the page). Outside a navigator the screen counts as focused.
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
