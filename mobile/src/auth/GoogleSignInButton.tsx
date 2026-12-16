import { useRef, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { Text } from '@/components/Text'
import { Pressable } from '@/mam/Pressable'
import Svg, { Path } from 'react-native-svg'

import { ApiError } from '@/api/api-error'
import { useOptionalRuntimeConfig } from '@/config/runtime-config-context'

import { runGoogleAuthorization } from './google-sign-in'
import { useSession } from './session-context'

/** Same wording as the web login notices (app/login GOOGLE_NOTICES). */
export function googleSignInErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'GOOGLE_BROWSER_UNAVAILABLE')
      return 'Bản app đang cài chưa hỗ trợ đăng nhập Google. Hãy cập nhật APK hoặc đăng nhập bằng email và mật khẩu.'
    if (error.code === 'GOOGLE_EMAIL_UNVERIFIED')
      return 'Google chưa xác minh email này. Hãy đăng nhập bằng email và mật khẩu, hoặc chọn tài khoản Google khác.'
    if (error.code === 'INVALID_CREDENTIALS')
      return 'Tài khoản gắn với email này hiện không đăng nhập được. Hãy liên hệ đội hỗ trợ MentalBridge.'
    if (
      error.code === 'GOOGLE_SIGN_IN_UNAVAILABLE' ||
      error.code === 'NETWORK_ERROR' ||
      error.code === 'REQUEST_TIMEOUT'
    )
      return 'Đăng nhập bằng Google đang tạm gián đoạn. Hãy đăng nhập bằng email và mật khẩu.'
  }
  return 'Chưa đăng nhập được bằng Google. Bạn hãy thử lại.'
}

function GoogleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48" aria-hidden>
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  )
}

/**
 * Standard "Continue with Google" button: white surface, thin outline, the
 * four-colour G on the left and a centred label. Keep this entry visible when
 * configuration is unavailable; explain the limitation on explicit use.
 */
export function GoogleSignInButton({
  disabled = false,
  onError,
}: Readonly<{ disabled?: boolean; onError: (message: string) => void }>) {
  const config = useOptionalRuntimeConfig()
  const googleClientId = config?.googleClientId
  const googleRedirectUri = config?.googleRedirectUri
  const { signInWithGoogle } = useSession()
  const [busy, setBusy] = useState(false)
  const running = useRef(false)

  const start = async () => {
    if (running.current || disabled) return
    if (!googleClientId || !googleRedirectUri) {
      onError(
        'Đăng nhập Google chưa sẵn sàng trên bản app này. Bạn có thể đăng nhập bằng email và mật khẩu.',
      )
      return
    }
    running.current = true
    setBusy(true)
    onError('')
    try {
      const outcome = await runGoogleAuthorization(
        googleClientId,
        googleRedirectUri,
      )
      if (outcome.type === 'success') await signInWithGoogle(outcome.request)
      else if (outcome.type === 'failed')
        onError(googleSignInErrorMessage(null))
    } catch (error) {
      onError(googleSignInErrorMessage(error))
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={busy ? 'Đang mở Google…' : 'Tiếp tục với Google'}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={() => void start()}
      testID="sign-in-google"
      style={({ pressed }) => [
        styles.button,
        pressed && styles.pressed,
        (disabled || busy) && styles.dimmed,
      ]}
    >
      <View style={styles.mark}>
        {busy ? (
          <ActivityIndicator size="small" color="#5B6470" />
        ) : (
          <GoogleMark />
        )}
      </View>
      <Text style={styles.label}>
        {busy ? 'Đang mở Google…' : 'Tiếp tục với Google'}
      </Text>
      <View style={styles.mark} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#DADCE0',
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 54,
    paddingHorizontal: 16,
  },
  mark: {
    alignItems: 'center',
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  label: {
    color: '#1A1C1E',
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  pressed: { backgroundColor: '#F4F6F5' },
  dimmed: { opacity: 0.7 },
})
