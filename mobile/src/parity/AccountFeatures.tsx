import { router } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/Text'
import { Pressable } from '@/mam/Pressable'
import { AppIcon } from '@/components/AppIcon'
import { colors, radii, spacing } from '@/theme/tokens'

const userLinks = [
  ['Gói dịch vụ của bạn', '/(user)/subscription', 'award'],
  ['Nhìn lại hành trình', '/(user)/look-back', 'chart'],
  ['Gợi ý hỗ trợ đã lưu', '/(user)/support-guide-history', 'book'],
] as const
const specialistLinks = [
  ['Thu nhập và thanh toán', '/(specialist)/earnings', 'chart'],
  ['Văn bằng và chứng chỉ', '/(specialist)/credentials', 'award'],
  ['Cập nhật hồ sơ đã duyệt', '/(specialist)/profile-amendment', 'clipboard'],
] as const

export function AccountFeatures({
  specialist = false,
}: {
  specialist?: boolean
}) {
  return (
    <View style={s.card}>
      {(specialist ? specialistLinks : userLinks).map(([label, href, icon]) => (
        <Pressable
          key={href}
          accessibilityRole="link"
          onPress={() => router.push(href)}
          style={({ pressed }) => [s.row, pressed && s.pressed]}
        >
          <View style={s.icon}>
            <AppIcon name={icon} size={21} />
          </View>
          <Text style={s.label}>{label}</Text>
          <AppIcon name="chevron" size={17} />
        </Pressable>
      ))}
    </View>
  )
}
const s = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.panel,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.sm,
  },
  icon: { backgroundColor: colors.background, borderRadius: 12, padding: 9 },
  label: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.ink },
  pressed: { opacity: 0.65 },
})
