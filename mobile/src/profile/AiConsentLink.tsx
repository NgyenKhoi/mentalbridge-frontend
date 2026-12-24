// Ported from mentalbridge/features/mam/AiConsentLink.tsx + aiConsentHref; keep in sync.
// The two AI levels (ADR 0050) are switched only in the profile's AI consent section. Any screen that needs a level
// links there with the way back; none grants in place (owner rule, 2026-12-04).
import { router, useFocusEffect, usePathname, type Href } from 'expo-router'
import { useCallback, useEffect, useRef } from 'react'

import { PrimaryButton } from '@/components/PrimaryButton'

export const AI_CONSENT_SECTION = 'ai-consent'

/** Only an in-app path may be the way back; anything else shows no return button. */
export function safeReturnTo(value: string | null | undefined) {
  return value?.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\')
    ? value
    : null
}

export function aiConsentHref(returnTo: string | null): Href {
  return {
    pathname: '/(user)/profile',
    params: {
      section: AI_CONSENT_SECTION,
      ...(returnTo ? { returnTo } : {}),
    },
  }
}

/** Opens the AI consent section of the profile; its "Quay lại" button brings the user back to this screen. */
export function AiConsentLink({
  label = 'Mở Hồ sơ để bật',
  quiet = false,
}: Readonly<{ label?: string; quiet?: boolean }>) {
  const here = usePathname()
  return (
    <PrimaryButton
      label={label}
      onPress={() => router.push(aiConsentHref(here))}
      size="secondary"
      testID="ai-consent-link"
      tone={quiet ? 'outline' : 'default'}
    />
  )
}

/** Runs `refresh` each time the screen regains focus (not on the first one, the screen loads itself then). */
export function useOnRefocus(refresh: () => void) {
  const latest = useRef(refresh)
  const first = useRef(true)
  useEffect(() => {
    latest.current = refresh
  }, [refresh])
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false
        return
      }
      latest.current()
    }, []),
  )
}
