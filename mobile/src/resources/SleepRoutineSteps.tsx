import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/Text'

import { PressableScale } from '@/components/PressableScale'
import { colors, radii, spacing } from '@/theme/tokens'

// The published article can omit structured steps. Use the web guide's step copy in that case.
const webGuideSteps = [
  {
    title: 'Tắt màn hình xanh',
    detail: 'Đặt điện thoại xa tầm tay, hạ độ sáng đèn phòng.',
  },
  {
    title: 'Trút bỏ lo âu',
    detail: 'Viết nhanh ra giấy những việc bạn chưa làm xong.',
  },
  { title: 'Hạ nhịp thở sâu', detail: 'Nằm thư giãn và thở chậm, nhẹ nhàng.' },
]

export function SleepRoutineSteps({
  steps,
}: Readonly<{ steps: readonly string[] }>) {
  const [expandedStep, setExpandedStep] = useState<number | null>(null)
  const [focusedStep, setFocusedStep] = useState<number | null>(null)
  const guide = steps.length
    ? steps.map((detail) => ({ title: '', detail }))
    : webGuideSteps

  return (
    <View style={styles.steps}>
      <View style={styles.row}>
        <MaterialCommunityIcons
          accessible={false}
          name="format-list-numbered"
          color={colors.tealDeep}
          size={22}
        />
        <Text accessibilityRole="header" style={styles.title}>
          Chuẩn bị cho giấc ngủ
        </Text>
      </View>
      {guide.map(({ title, detail }, index) => {
        const expanded = expandedStep === index
        const label = title
          ? `Bước ${index + 1}: ${title}`
          : `Bước ${index + 1}`
        return (
          <View key={label} style={styles.item}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ expanded }}
              aria-expanded={expanded}
              focusable
              onFocus={() => setFocusedStep(index)}
              onBlur={() => setFocusedStep(null)}
              onPress={() => setExpandedStep(expanded ? null : index)}
              style={[styles.control, focusedStep === index && styles.focused]}
            >
              <MaterialCommunityIcons
                accessible={false}
                name="clock-outline"
                size={20}
                color={colors.tealDeep}
              />
              <Text style={styles.label}>{label}</Text>
              <MaterialCommunityIcons
                accessible={false}
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={colors.tealDeep}
              />
            </PressableScale>
            {expanded && (
              <Text
                accessibilityLiveRegion="polite"
                aria-live="polite"
                style={styles.copy}
              >
                {detail}
              </Text>
            )}
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  steps: {
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.panel,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flexShrink: 1, color: colors.ink, fontSize: 18, fontWeight: '700' },
  item: { gap: spacing.xs },
  control: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.control,
    minHeight: 44,
    padding: spacing.sm,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  focused: { borderColor: colors.tealDeep },
  label: { flex: 1, color: colors.ink, fontWeight: '700' },
  copy: {
    paddingHorizontal: spacing.sm,
    color: colors.ink,
    fontSize: 15,
    lineHeight: 22,
  },
})
