import { Stack, usePathname } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { useSession } from '@/auth/session-context'
import { CommunityInboxBanner } from '@/community-chat/CommunityInboxBanner'
import { NotificationRealtime } from '@/notifications/NotificationRealtime'
import { readRuntimeConfig } from '@/config/runtime-config'
import { CrisisSupportOffsetContext } from '@/crisis-support/crisis-support-offset'
import { CrisisSupportWidget } from '@/crisis-support/CrisisSupportWidget'
import { useSafetyButtonLift } from '@/crisis-support/safety-button-lift'
import { isUserTabPath, USER_TAB_BAR_HEIGHT } from '@/navigation/UserTabBar'
import { getRouteGuards } from '@/navigation/route-policy'
import { AppProviders } from '@/providers/AppProviders'
import { SessionStatusScreen } from '@/screens/SessionStatusScreen'
import { OnboardingGuideProvider } from '@/onboarding/OnboardingGuide'
import { useAppFontsReady } from '@/theme/fonts'

const runtimeConfig = readRuntimeConfig()
const STACK_OPTIONS = { animation: 'none', headerShown: false } as const

export function RootNavigator() {
  const { retryRestore, session, status } = useSession()

  const pathname = usePathname()
  const footerLift = useSafetyButtonLift()
  const [screenActionHeight, setScreenActionHeight] = useState(0)

  let content

  if (status === 'restoring') content = <SessionStatusScreen />
  if (status === 'unavailable') {
    content = (
      <SessionStatusScreen unavailable onRetry={() => void retryRestore()} />
    )
  }

  if (!content) {
    const guards = getRouteGuards(session)

    content = (
      <Stack screenOptions={STACK_OPTIONS}>
        <Stack.Protected guard={guards.public}>
          <Stack.Screen name="(public)" />
        </Stack.Protected>
        <Stack.Protected guard={guards.user}>
          <Stack.Screen name="(user)" />
        </Stack.Protected>
        <Stack.Protected guard={guards.specialist}>
          <Stack.Screen name="(specialist)" />
        </Stack.Protected>
      </Stack>
    )
  }

  return (
    <View style={styles.root}>
      <CrisisSupportOffsetContext.Provider value={setScreenActionHeight}>
        {content}
      </CrisisSupportOffsetContext.Provider>
      {session?.role === 'USER' && (
        <CommunityInboxBanner subject={session.subject} />
      )}
      {session?.role === 'USER' && status === 'authenticated' && (
        <NotificationRealtime subject={session.subject} />
      )}
      {!(pathname === '/' && status === 'unauthenticated') &&
        (pathname !== '/community' || status !== 'authenticated') && (
          <CrisisSupportWidget
            bottomOffset={
              status === 'authenticated' &&
              session?.role === 'USER' &&
              isUserTabPath(pathname)
                ? USER_TAB_BAR_HEIGHT +
                  (pathname === '/journal'
                    ? Math.max(screenActionHeight, footerLift)
                    : 0)
                : (pathname === '/specialist' ||
                      pathname === '/operational-analytics' ||
                      pathname === '/appointments' ||
                      pathname.startsWith('/appointments/') ||
                      pathname === '/clients' ||
                      pathname === '/profile' ||
                      pathname === '/availability') &&
                    session?.role === 'SPECIALIST'
                  ? USER_TAB_BAR_HEIGHT + footerLift
                  : pathname === '/community-chat'
                    ? USER_TAB_BAR_HEIGHT
                    : pathname === '/messages' ||
                        (pathname === '/ai-companion' &&
                          session?.role === 'USER')
                      ? Math.max(screenActionHeight, footerLift)
                      : footerLift
            }
          />
        )}
    </View>
  )
}

export default function RootLayout() {
  // Providers (session restore) start at once; screens wait for the fonts or a short timeout.
  const fontsReady = useAppFontsReady()
  return (
    <AppProviders runtimeConfig={runtimeConfig}>
      <OnboardingGuideProvider>
        {fontsReady ? <RootNavigator /> : null}
      </OnboardingGuideProvider>
    </AppProviders>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
})
