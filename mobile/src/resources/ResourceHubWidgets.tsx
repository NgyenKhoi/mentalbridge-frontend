import { useEffect, type ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import { emphasisEasing, useStaggerProps } from '@/components/motion'
import { PressableScale } from '@/components/PressableScale'
import { PrimaryButton } from '@/components/PrimaryButton'
import { Text } from '@/components/Text'
import type { EmotionCheckIn } from '@/emotion/emotion-contract'
import { emotionPresentation } from '@/emotion/emotion-presentation'
import { MoodIcon } from '@/emotion/MoodIcon'
import { spacing } from '@/theme/tokens'

import { weekdayShort } from './resource-model'

const MOSS = '#1C4A3C'
const INK = '#16302A'
const MUTED = '#546B60'
const LINE = '#E4EBE7'
const MINT = '#E3F6EE'

/** Entrance for the `step`-th block of the screen (40 ms apart; nothing under reduced motion). */
export function Reveal({
  step,
  style,
  children,
}: Readonly<{
  step: number
  style?: StyleProp<ViewStyle>
  children: ReactNode
}>) {
  const motion = useStaggerProps(step)
  return (
    <Animated.View {...motion} style={style}>
      {children}
    </Animated.View>
  )
}

function ProgressTrack({ ratio }: Readonly<{ ratio: number }>) {
  const reduceMotion = useReducedMotion()
  const width = useSharedValue(reduceMotion ? ratio : 0)
  useEffect(() => {
    width.set(
      reduceMotion
        ? ratio
        : withTiming(ratio, { duration: 320, easing: emphasisEasing }),
    )
  }, [ratio, reduceMotion, width])
  const fill = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }))
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, fill]} />
    </View>
  )
}

export type TodayEmotionState =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'empty' }
  | { phase: 'ready'; checkIn: EmotionCheckIn }

function emotionDate(localDate: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${localDate}T12:00:00.000Z`))
}

/** Web `TodayEmotionSummary`: today's mood as its weather icon, label, intensity and date. */
export function TodayEmotionSummary({
  state,
  onOpen,
  onRetry,
}: Readonly<{
  state: TodayEmotionState
  onOpen: () => void
  onRetry: () => void
}>) {
  return (
    <View style={styles.emotion}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={styles.emotionTitle}>
          Cảm xúc đã ghi hôm nay
        </Text>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={
            state.phase === 'ready'
              ? 'Cập nhật cảm xúc hôm nay'
              : 'Ghi lại cảm xúc hôm nay'
          }
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          onPress={onOpen}
        >
          <Text style={styles.link}>
            {state.phase === 'ready' ? 'Cập nhật' : 'Ghi lại'}
          </Text>
        </PressableScale>
      </View>
      {state.phase === 'loading' ? (
        <Text accessibilityLiveRegion="polite" style={styles.muted}>
          Đang xác nhận ghi nhận hôm nay…
        </Text>
      ) : state.phase === 'error' ? (
        <View accessibilityLiveRegion="assertive" style={styles.errorRow}>
          <Text style={styles.muted}>Chưa thể xác nhận ghi nhận hôm nay.</Text>
          <PrimaryButton
            label="Thử lại"
            tone="outline"
            size="compact"
            onPress={onRetry}
          />
        </View>
      ) : state.phase === 'empty' ? (
        <Text accessibilityLiveRegion="polite" style={styles.muted}>
          Hôm nay chưa có ghi nhận cảm xúc.
        </Text>
      ) : (
        <View style={styles.record}>
          <MoodIcon emotion={state.checkIn.emotion} size={44} />
          <View style={styles.flex}>
            <Text style={styles.emotionLabel}>
              {emotionPresentation[state.checkIn.emotion].label}
            </Text>
            <Text style={styles.muted}>
              Mức cảm nhận {state.checkIn.intensity}/5
            </Text>
            <Text style={styles.caption}>
              {emotionDate(state.checkIn.localDate)}
            </Text>
          </View>
        </View>
      )}
      <Text style={styles.caption}>
        Dữ liệu từ ghi nhận cảm xúc trong Nhật ký.
      </Text>
    </View>
  )
}

/** Web "Hoạt động đã ghi nhận" card: streak chip, today's mood, plan progress and seven-day dots. */
export function EnergyCard({
  streakLabel,
  emotion,
  partialHistory,
  plan,
  days,
  today,
  onOpenEmotion,
  onRetryEmotion,
  onJumpToPlan,
}: Readonly<{
  streakLabel: string | null
  emotion: TodayEmotionState
  partialHistory: boolean
  plan: {
    completed: number
    total: number
    jumpLabel: string
  } | null
  days: readonly { date: string; done: boolean }[]
  today: string
  onOpenEmotion: () => void
  onRetryEmotion: () => void
  onJumpToPlan: () => void
}>) {
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={styles.energyTitle}>
          Hoạt động đã ghi nhận
        </Text>
        {streakLabel ? <Text style={styles.chip}>{streakLabel}</Text> : null}
      </View>
      <TodayEmotionSummary
        state={emotion}
        onOpen={onOpenEmotion}
        onRetry={onRetryEmotion}
      />
      {partialHistory ? (
        <Text accessibilityLiveRegion="polite" style={styles.muted}>
          Một số ngày trước chưa tải được. Tiến độ hôm nay vẫn là dữ liệu đã
          lưu.
        </Text>
      ) : null}
      {days.length ? (
        <>
          <View style={styles.progress}>
            <Text style={styles.caption}>Kế hoạch hôm nay</Text>
            <Text style={styles.progressText}>
              {plan && plan.total > 0
                ? `${plan.completed}/${plan.total} hoạt động hôm nay đã ghi nhận`
                : 'Hôm nay không có hoạt động trong kế hoạch'}
            </Text>
            {plan && plan.total > 0 ? (
              <ProgressTrack ratio={plan.completed / plan.total} />
            ) : null}
          </View>
          <View accessible accessibilityLabel="Bảy ngày gần đây">
            <View style={styles.dots}>
              {days.map(({ date, done }) => (
                <View
                  key={date}
                  style={styles.dayCol}
                  accessibilityLabel={`${date === today ? 'Hôm nay' : weekdayShort(date)}: ${done ? 'đã ghi nhận' : 'chưa ghi nhận'}`}
                >
                  <Text
                    numberOfLines={1}
                    style={[styles.dayLabel, date === today && styles.dayToday]}
                  >
                    {weekdayShort(date)}
                  </Text>
                  <View
                    style={[
                      styles.dot,
                      done && styles.dotDone,
                      date === today && styles.dotToday,
                    ]}
                  />
                </View>
              ))}
            </View>
          </View>
        </>
      ) : null}
      {plan ? (
        <PressableScale
          accessibilityRole="button"
          hitSlop={{ top: 8, bottom: 8 }}
          onPress={onJumpToPlan}
          style={styles.jump}
        >
          <Text style={styles.link}>{plan.jumpLabel}</Text>
        </PressableScale>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: LINE,
    backgroundColor: '#FFFFFF',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  flex: { flex: 1 },
  energyTitle: {
    flexShrink: 1,
    color: INK,
    fontFamily: 'PlusJakartaSans',
    fontWeight: '800',
    fontSize: 16,
    lineHeight: 22,
  },
  chip: {
    overflow: 'hidden',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: MINT,
    color: '#126E52',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  emotion: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: LINE,
    backgroundColor: '#F7FAF8',
  },
  emotionTitle: {
    flexShrink: 1,
    color: INK,
    fontFamily: 'PlusJakartaSans',
    fontWeight: '700',
    fontSize: 14,
    lineHeight: 20,
  },
  link: { color: MOSS, fontSize: 14, lineHeight: 20, fontWeight: '700' },
  muted: { color: MUTED, fontSize: 14, lineHeight: 20 },
  caption: { color: MUTED, fontSize: 12, lineHeight: 18 },
  errorRow: { gap: spacing.sm },
  record: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  emotionLabel: {
    color: INK,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
  },
  progress: {
    gap: 4,
    padding: spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D4E9DD',
    backgroundColor: MINT,
  },
  progressText: { color: INK, fontSize: 14, lineHeight: 20, fontWeight: '700' },
  track: {
    height: 8,
    marginTop: 6,
    overflow: 'hidden',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  fill: { height: '100%', borderRadius: 8, backgroundColor: '#1AB990' },
  dots: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCol: { flex: 1, alignItems: 'center', gap: 6 },
  dayLabel: { color: MUTED, fontSize: 12, lineHeight: 16 },
  dayToday: { color: MOSS, fontWeight: '800' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#BFCFC3' },
  dotDone: { backgroundColor: '#2BC494' },
  dotToday: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#E1A651',
  },
  jump: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
})
