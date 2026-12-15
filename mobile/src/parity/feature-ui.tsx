import { router } from 'expo-router'
import type { ReactNode, Ref } from 'react'
import {
  ActivityIndicator,
  StyleSheet,
  type ScrollView,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native'
import { Pressable } from '@/mam/Pressable'
import { Screen } from '@/components/Screen'
import { colors, radii, spacing } from '@/theme/tokens'
import { ApiError } from '@/api/api-error'
import { useDashboardFonts } from '@/theme/useDashboardFonts'

export const VN_TIMEZONE = 'Asia/Ho_Chi_Minh'
export const money = (amount: number) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount)
export const dateTime = (instant: string | null | undefined) =>
  instant
    ? new Intl.DateTimeFormat('vi-VN', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: VN_TIMEZONE,
      }).format(new Date(instant))
    : '—'
export function errorText(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status !== undefined && [401, 403].includes(error.status))
      return 'Phiên đăng nhập hoặc quyền truy cập cần được kiểm tra lại.'
    if (error.status !== undefined && [409, 412, 428].includes(error.status))
      return 'Thông tin vừa thay đổi. Hãy tải lại trước khi thử tiếp; dữ liệu đã lưu vẫn được giữ.'
  }
  return 'Chưa thể thực hiện lúc này. Hãy kiểm tra trạng thái và thử lại.'
}
export function FeatureScreen({
  title,
  description,
  children,
  actions,
  scrollRef,
  contentRef,
}: {
  title: string
  description?: string
  children: ReactNode
  actions?: ReactNode
  scrollRef?: Ref<ScrollView>
  contentRef?: Ref<View>
}) {
  const fontsLoaded = useDashboardFonts()
  return (
    <Screen
      layout="dashboard"
      clearSafetyButton
      backgroundColor="#F5F9F6"
      {...(scrollRef ? { scrollRef } : {})}
      {...(contentRef ? { contentRef } : {})}
    >
      <View style={s.header}>
        <Action label="‹ Quay lại" quiet onPress={() => router.back()} />
        {actions}
      </View>
      <Text
        accessibilityRole="header"
        style={[s.title, fontsLoaded && { fontFamily: 'DashboardSerif' }]}
      >
        {title}
      </Text>
      {description && <Text style={s.body}>{description}</Text>}
      <View style={s.content}>{children}</View>
    </Screen>
  )
}
export function Card({
  title,
  children,
}: {
  title?: string
  children: ReactNode
}) {
  return (
    <View style={s.card}>
      {title && (
        <Text accessibilityRole="header" style={s.cardTitle}>
          {title}
        </Text>
      )}
      {children}
    </View>
  )
}
export function Action({
  label,
  onPress,
  disabled = false,
  quiet = false,
  danger = false,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
  quiet?: boolean
  danger?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        quiet && s.quiet,
        danger && s.danger,
        disabled && s.disabled,
        pressed && s.pressed,
      ]}
    >
      <Text style={[s.buttonText, quiet && s.quietText]}>{label}</Text>
    </Pressable>
  )
}
export function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.row}>
      <Text style={s.body}>{label}</Text>
      <Text selectable style={s.value}>
        {value}
      </Text>
    </View>
  )
}
export function Note({ children }: { children: ReactNode }) {
  return (
    <Text selectable accessibilityLiveRegion="polite" style={s.body}>
      {children}
    </Text>
  )
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.inkFaint}
        {...props}
        style={[
          s.input,
          props.multiline && { minHeight: 96, textAlignVertical: 'top' },
          props.style,
        ]}
      />
    </View>
  )
}
export function Loading() {
  return (
    <ActivityIndicator
      accessibilityLabel="Đang tải thông tin"
      color={colors.tealDeep}
    />
  )
}
export const featureStyles = StyleSheet.create({
  body: { color: colors.inkSoft, fontSize: 14, lineHeight: 22 },
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stack: { gap: spacing.md },
  title: { color: colors.tealDeep, fontSize: 18, fontWeight: '700' },
})
const s = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    fontSize: 27,
    lineHeight: 35,
    fontWeight: '700',
    color: colors.tealDeep,
    marginTop: spacing.md,
  },
  body: { color: colors.inkSoft, fontSize: 14, lineHeight: 22 },
  content: { gap: spacing.md, marginTop: spacing.lg },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.panel,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardTitle: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.ink,
  },
  button: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.control,
    backgroundColor: colors.tealDeep,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.white,
    textAlign: 'center',
  },
  quiet: { backgroundColor: colors.surfaceSoft },
  quietText: { color: colors.tealDeep },
  danger: { backgroundColor: '#9E3030' },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.8 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  value: {
    color: colors.ink,
    fontWeight: '600',
    fontSize: 14,
    lineHeight: 22,
    flexShrink: 1,
  },
  field: { gap: spacing.sm },
  label: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceSoft,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.ink,
    fontSize: 15,
  },
})
