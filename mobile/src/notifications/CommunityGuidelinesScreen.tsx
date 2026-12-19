import { router } from 'expo-router'
import { useState } from 'react'
import { Linking, View } from 'react-native'

import { PrimaryButton } from '@/components/PrimaryButton'
import { Screen } from '@/components/Screen'
import { Text } from '@/components/Text'

import { NotificationButton, styles } from './notification-ui'

// The Terms page (with the community rules) lives on the public website; mobile has no copy of it.
export async function openTermsPage() {
  const origin = new URL(
    process.env.EXPO_PUBLIC_LANDING_URL ||
      'https://staging.mentalbridge.online/',
  )
  if (origin.protocol !== 'https:' || origin.username || origin.password)
    throw new Error('Public HTTPS website required')
  await Linking.openURL(new URL('/terms', origin).href)
}

/** Target of the "post removed" notification: where the rules are, one tap to read them. */
export function CommunityGuidelinesScreen() {
  const [failed, setFailed] = useState(false)
  return (
    <Screen>
      <View style={styles.column}>
        <NotificationButton label="Quay lại" onPress={() => router.back()} />
        <Text accessibilityRole="header" style={styles.title}>
          Quy tắc cộng đồng
        </Text>
        <Text style={styles.body}>
          Cộng đồng MentalBridge là nơi chia sẻ an toàn và tôn trọng. Bạn có thể
          đọc đầy đủ quy tắc trong trang Điều khoản trên website.
        </Text>
        {failed ? (
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            Chưa mở được trang web MentalBridge. Vui lòng thử lại.
          </Text>
        ) : null}
        <PrimaryButton
          size="primary"
          label="Đọc điều khoản trên web"
          onPress={() => {
            setFailed(false)
            openTermsPage().catch(() => setFailed(true))
          }}
        />
      </View>
    </Screen>
  )
}
