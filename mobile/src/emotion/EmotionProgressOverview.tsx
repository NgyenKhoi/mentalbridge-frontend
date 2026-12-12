import { useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '@/mam/Pressable'

import { AppIcon } from '@/components/AppIcon'
import { colors, radii, spacing } from '@/theme/tokens'
import type { EmotionCheckIn, EmotionCheckInProgress } from './emotion-contract'
import { emotionByValue } from './emotion-presentation'

type Period = 7 | 14 | 30

export function emotionChartDays(
  endDate: string,
  days: Period,
  records: readonly EmotionCheckIn[],
) {
  const end = Date.parse(`${endDate}T00:00:00Z`)
  const byDate = new Map(records.map((record) => [record.localDate, record]))
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(end - (days - index - 1) * 86_400_000)
    const localDate = date.toISOString().slice(0, 10)
    return {
      localDate,
      label:
        days === 7
          ? ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][date.getUTCDay()]
          : String(date.getUTCDate()),
      record: byDate.get(localDate),
    }
  })
}

export function EmotionProgressOverview({
  progress,
  records,
  period,
  onPeriodChange,
  historyLoading,
  historyFailed,
  onRetryHistory,
  dashboardFont = false,
}: Readonly<{
  progress: EmotionCheckInProgress
  records: readonly EmotionCheckIn[] | undefined
  period: Period
  onPeriodChange: (days: Period) => void
  historyLoading: boolean
  historyFailed: boolean
  onRetryHistory: () => void
  dashboardFont?: boolean
}>) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const window = progress.windows.find(({ days }) => days === period)
  if (!window) return null
  const percentage = Math.round((window.checkedInDays / window.totalDays) * 100)
  const days = emotionChartDays(window.endLocalDate, period, records ?? [])
  const chosen = days.find((day) => day.localDate === selectedDate)
  const font = dashboardFont ? styles.dashboardFont : undefined
  const dateLabel = (date: string) => `${date.slice(8)}/${date.slice(5, 7)}`

  return (
    <View style={styles.stack}>
      <View style={styles.metrics}>
        <View style={styles.metricCard}>
          <View style={styles.metricRow}>
            <Text style={[styles.muted, font]}>Chuỗi hiện tại</Text>
            <View style={styles.valueRow}>
              <AppIcon name="smile" size={16} />
              <Text style={[styles.value, font]}>
                {progress.currentStreak} ngày
              </Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.metricRow}>
            <Text style={[styles.muted, font]}>Chuỗi dài nhất</Text>
            <View style={styles.valueRow}>
              <AppIcon name="award" size={16} />
              <Text style={[styles.value, font]}>
                {progress.longestStreak} ngày
              </Text>
            </View>
          </View>
          <Text style={[styles.muted, font]}>
            Mỗi lần ghi là một chút lắng nghe mình.
          </Text>
        </View>
        <View style={[styles.metricCard, styles.coverageCard]}>
          <Text style={[styles.muted, font]}>Tỷ lệ ghi nhận</Text>
          <View style={styles.coverageRow}>
            <Text style={[styles.percentage, font]}>{percentage}%</Text>
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`Tỷ lệ ghi nhận ${period} ngày`}
              accessibilityValue={{
                min: 0,
                max: window.totalDays,
                now: window.checkedInDays,
              }}
              style={styles.ring}
            >
              {Array.from({ length: 28 }, (_, index) => (
                <View
                  key={index}
                  style={[
                    styles.ringDot,
                    {
                      backgroundColor:
                        index < Math.round((percentage * 28) / 100)
                          ? colors.tealDeep
                          : '#DDF1E5',
                      transform: [
                        { rotate: `${(index * 360) / 28}deg` },
                        { translateY: -23 },
                      ],
                    },
                  ]}
                />
              ))}
              <Text accessible={false} style={[styles.ringLabel, font]}>
                {window.checkedInDays}/{window.totalDays}
              </Text>
            </View>
          </View>
          <Text style={[styles.muted, font]}>
            {window.checkedInDays}/{window.totalDays} ngày đã ghi
          </Text>
        </View>
      </View>
      <View accessibilityRole="tablist" style={styles.periods}>
        {([7, 14, 30] as const).map((value) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: period === value }}
            onPress={() => {
              setSelectedDate(null)
              onPeriodChange(value)
            }}
            style={({ pressed }) => [
              styles.period,
              period === value && styles.periodActive,
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[
                styles.periodLabel,
                font,
                period === value && styles.white,
              ]}
            >
              {value} ngày
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.chart}>
        <View style={styles.chartHeading}>
          <View style={styles.valueRow}>
            <AppIcon name="sliders" size={16} />
            <Text accessibilityRole="header" style={[styles.chartTitle, font]}>
              Mức độ cảm xúc
            </Text>
          </View>
          <Text style={[styles.muted, font]}>Mức độ 1–5</Text>
        </View>
        <Text style={[styles.muted, font]}>
          {dateLabel(window.startLocalDate)} – {dateLabel(window.endLocalDate)}
        </Text>
        {historyLoading ? (
          <ActivityIndicator
            accessibilityLabel="Đang tải biểu đồ cảm xúc"
            color={colors.tealDeep}
          />
        ) : historyFailed && !records ? (
          <View style={styles.stack}>
            <Text style={[styles.muted, font]}>
              Chưa tải được biểu đồ. Số liệu tổng hợp vẫn được giữ lại.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={onRetryHistory}
              style={styles.retry}
            >
              <Text style={[styles.value, font]}>Tải lại biểu đồ</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.bars} accessibilityRole="list">
              {days.map((day, index) => {
                const record = day.record
                const selected = day.localDate === selectedDate
                const label = `${dateLabel(day.localDate)}: ${record ? `${emotionByValue.get(record.emotion)?.label}, mức cảm nhận ${record.intensity}/5` : 'Chưa ghi nhận'}`
                return (
                  <Pressable
                    key={day.localDate}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{ selected }}
                    onPress={() => setSelectedDate(day.localDate)}
                    style={({ pressed }) => [
                      styles.column,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.barSpace}>
                      {record && period === 7 ? (
                        <Text accessible={false} style={styles.face}>
                          {emotionByValue.get(record.emotion)?.emoji}
                        </Text>
                      ) : null}
                      <View
                        testID={`emotion-chart-${day.localDate}`}
                        style={[
                          styles.bar,
                          {
                            height: record ? (record.intensity / 5) * 100 : 8,
                            backgroundColor: record
                              ? selected
                                ? colors.tealDeep
                                : '#49A580'
                              : '#E5EAE8',
                          },
                        ]}
                      />
                    </View>
                    <Text
                      accessible={false}
                      style={[styles.day, font, selected && styles.value]}
                    >
                      {period === 7 ||
                      index === 0 ||
                      index === days.length - 1 ||
                      index % (period === 30 ? 5 : 3) === 0
                        ? day.label
                        : ' '}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.selection, font]}
            >
              {chosen
                ? `${dateLabel(chosen.localDate)} · ${chosen.record ? `${emotionByValue.get(chosen.record.emotion)?.label} · Mức ${chosen.record.intensity}/5` : 'Chưa ghi nhận'}`
                : 'Chạm vào một ngày để xem ghi nhận'}
            </Text>
            {historyFailed ? (
              <Text style={[styles.muted, font]}>
                Chưa làm mới được biểu đồ; các ghi nhận đã tải vẫn được giữ lại.
              </Text>
            ) : null}
          </>
        )}
        <View style={styles.legend}>
          <Text style={[styles.muted, font]}>● Đã ghi nhận</Text>
          <Text style={[styles.muted, font]}>○ Chưa ghi</Text>
        </View>
      </View>
      <Text style={[styles.muted, font]}>
        Đã ghi nhận {window.checkedInDays}/{window.totalDays} ngày ·{' '}
        {window.totalDays - window.checkedInDays} ngày chưa ghi
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  dashboardFont: { fontFamily: 'DashboardSans' },
  stack: { gap: spacing.md },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  metricCard: {
    flex: 1,
    minWidth: 128,
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.panel,
    backgroundColor: '#F2FAF5',
    borderWidth: 1,
    borderColor: '#E1F3E8',
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  muted: { color: '#64746D', fontSize: 12, lineHeight: 18, flexShrink: 1 },
  value: {
    color: colors.tealDeep,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '700',
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: '#DCECE2' },
  coverageCard: { justifyContent: 'center' },
  coverageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  percentage: { color: colors.tealDeep, fontSize: 25, fontWeight: '800' },
  ring: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringDot: { position: 'absolute', width: 4, height: 6, borderRadius: 2 },
  ringLabel: { fontSize: 11, color: colors.tealDeep, fontWeight: '700' },
  periods: {
    flexDirection: 'row',
    backgroundColor: '#F0F3F2',
    padding: 4,
    borderRadius: radii.control,
    gap: 4,
  },
  period: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
  },
  periodActive: { backgroundColor: colors.tealDeep },
  periodLabel: { color: colors.inkSoft, fontSize: 13, fontWeight: '600' },
  white: { color: colors.white },
  chart: {
    backgroundColor: '#F8FAF9',
    borderRadius: radii.panel,
    padding: spacing.md,
    gap: spacing.sm,
  },
  chartHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  chartTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  bars: {
    flexDirection: 'row',
    gap: 3,
    alignItems: 'flex-end',
    paddingTop: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#E4EBE7',
  },
  column: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    minHeight: 144,
    justifyContent: 'flex-end',
  },
  barSpace: {
    height: 116,
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bar: {
    width: '70%',
    maxWidth: 28,
    minWidth: 3,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  face: { fontSize: 13, marginBottom: 2 },
  day: { color: '#65766E', fontSize: 10, lineHeight: 18, paddingTop: 4 },
  selection: {
    color: colors.tealDeep,
    fontSize: 12,
    lineHeight: 18,
    minHeight: 20,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  retry: { minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.65 },
})
