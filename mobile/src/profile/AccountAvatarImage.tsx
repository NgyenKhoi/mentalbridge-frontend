import { useState } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { Text } from '@/components/Text'

import { colors } from '@/theme/tokens'

export function AccountAvatarImage({
  uri,
  initials,
  size = 72,
}: Readonly<{ uri?: string | undefined; initials: string; size?: number }>) {
  const [failedUri, setFailedUri] = useState<string | null>(null)
  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      {uri && uri !== failedUri ? (
        <Image
          key={uri}
          accessibilityLabel="Ảnh đại diện của bạn"
          source={{ uri }}
          resizeMode="cover"
          style={{ width: size, height: size }}
          onError={() => setFailedUri(uri)}
        />
      ) : (
        <Text
          accessible={false}
          style={[styles.initials, { fontSize: size * 0.32 }]}
        >
          {initials || 'M'}
        </Text>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.tealDeep,
    overflow: 'hidden',
  },
  initials: { color: colors.white, fontWeight: '700' },
})
