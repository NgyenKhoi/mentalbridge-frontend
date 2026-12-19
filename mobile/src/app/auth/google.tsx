import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { Text } from '@/components/Text'
import { Pressable } from '@/mam/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'

import { completeGoogleAuthorization } from '@/auth/google-sign-in'
import { googleSignInErrorMessage } from '@/auth/GoogleSignInButton'
import { useSession } from '@/auth/session-context'

/**
 * Return point of "Tiếp tục với Google" (mentalbridge://auth/google). Android
 * may hand the redirect to the router instead of the auth browser sheet; this
 * screen finishes that attempt, or simply goes home when there is none.
 */
export default function GoogleReturnRoute() {
  const params = useLocalSearchParams()
  const { signInWithGoogle } = useSession()
  // The pending attempt is consumed exactly once, on the first render.
  const [outcome] = useState(() => completeGoogleAuthorization(params))
  const [error, setError] = useState(() =>
    outcome?.type === 'failed' ? googleSignInErrorMessage(null) : '',
  )
  const handled = useRef(false)

  useEffect(() => {
    if (handled.current) return
    handled.current = true
    if (!outcome || outcome.type === 'cancelled') {
      router.replace('/')
      return
    }
    if (outcome.type !== 'success') return
    signInWithGoogle(outcome.request)
      .then(() => router.replace('/'))
      .catch((caught: unknown) => setError(googleSignInErrorMessage(caught)))
  }, [outcome, signInWithGoogle])

  return (
    <SafeAreaView style={styles.screen}>
      {error ? (
        <View style={styles.card}>
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/sign-in')}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <Text style={styles.backLabel}>Quay lại đăng nhập</Text>
          </Pressable>
        </View>
      ) : (
        <View accessibilityLiveRegion="polite" style={styles.card}>
          <ActivityIndicator color="#174A32" />
          <Text style={styles.copy}>Đang đăng nhập bằng Google…</Text>
        </View>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: {
    alignItems: 'center',
    backgroundColor: '#F1F4EB',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  card: { alignItems: 'center', gap: 16, maxWidth: 420, width: '100%' },
  copy: { color: '#5B6470', fontSize: 15 },
  error: {
    backgroundColor: '#FFF1EB',
    borderRadius: 12,
    color: '#892E28',
    fontSize: 14,
    lineHeight: 21,
    padding: 12,
    textAlign: 'center',
  },
  back: {
    alignItems: 'center',
    backgroundColor: '#174A32',
    borderRadius: 18,
    justifyContent: 'center',
    minHeight: 50,
    paddingHorizontal: 24,
  },
  backLabel: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.8 },
})
