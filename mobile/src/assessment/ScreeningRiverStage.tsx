import { useEffect, useMemo, useState, type RefObject } from 'react'
import {
  Animated,
  StyleSheet,
  Vibration,
  View,
  type LayoutChangeEvent,
  type ScrollView,
} from 'react-native'
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'

import { Text } from '@/components/Text'
import { MamCharacter } from '@/mam/MamCharacter'
import { useMamShot } from '@/mam/use-mam-shot'
import { useReactiveReducedMotion } from '@/mam/use-reduced-motion'
import { colors, radii, spacing, typography } from '@/theme/tokens'

import { ScreeningQuestion } from './ScreeningQuestion'
import type { Questionnaire } from './assessment-contract'
import { riverMamBehavior, riverMamOneShot } from './river-mam-cues'

export type RiverAction = Readonly<{
  kind: 'select' | 'next' | 'back'
  key: string
  from?: number
  to?: number
}>

export function ScreeningRiverStage({
  questionnaire,
  step,
  selected,
  busy,
  item9Positive,
  action,
  scrollRef,
  onSelect,
}: Readonly<{
  questionnaire: Questionnaire
  step: number
  selected: number | undefined
  busy: boolean
  item9Positive: boolean
  action?: RiverAction | undefined
  scrollRef?: RefObject<ScrollView | null>
  onSelect: (value: number) => void
}>) {
  const { shot, play } = useMamShot('screening-river')
  const reducedMotion = useReactiveReducedMotion()
  const [boatY] = useState(() => new Animated.Value(0))
  const [stageY, setStageY] = useState(0)
  const [mapY, setMapY] = useState(0)
  const [stationY, setStationY] = useState<Record<number, number>>({})
  const stationCount = questionnaire.questions.length
  const stationLabels = useMemo(
    () =>
      questionnaire.questions.map((question) => `Trạm ${question.itemNumber}`),
    [questionnaire.questions],
  )

  useEffect(() => {
    if (!action) return
    play(
      riverMamOneShot(
        action.kind === 'select'
          ? { type: 'pick' }
          : { type: 'sail', from: action.from ?? step, to: action.to ?? step },
        item9Positive,
      ),
    )
    if (action.kind === 'select') Vibration.vibrate(8)
  }, [action, item9Positive, play, step])

  useEffect(() => {
    const target = stationY[step]
    if (target === undefined) return
    if (reducedMotion) boatY.setValue(target)
    else
      Animated.timing(boatY, {
        toValue: target,
        duration: 420,
        useNativeDriver: true,
      }).start()
    scrollRef?.current?.scrollTo({
      y: Math.max(0, stageY + mapY + target - 120),
      animated: !reducedMotion,
    })
  }, [boatY, mapY, reducedMotion, scrollRef, stageY, stationY, step])

  return (
    <View
      accessibilityLabel="Hành trình Thuyền lá qua sông"
      onLayout={(event: LayoutChangeEvent) =>
        setStageY(event.nativeEvent.layout.y)
      }
      style={styles.stage}
    >
      <View style={styles.hero}>
        <View style={styles.heroCopy}>
          <Text style={styles.eyebrow}>THUYỀN LÁ QUA SÔNG</Text>
          <Text accessibilityRole="header" style={styles.heroTitle}>
            Mỗi câu trả lời là một trạm nhỏ
          </Text>
          <Text style={styles.heroBody}>
            Mầm đi cùng bạn từng bước. Bạn có thể quay lại bất cứ lúc nào.
          </Text>
        </View>
      </View>

      {questionnaire.instrument === 'GAD7' && (
        <View
          accessibilityLabel="Điểm rẽ giữa hai chặng"
          style={styles.branchPoint}
        >
          <Text style={styles.branchTitle}>Điểm rẽ hành trình</Text>
          <Text style={styles.branchBody}>
            Bạn đã đi qua nửa đầu. Mầm cùng bạn tiếp tục sang chặng mới, từng
            câu một.
          </Text>
        </View>
      )}

      <View
        accessibilityLabel="Bản đồ tiến trình sàng lọc"
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: stationCount, now: step + 1 }}
        onLayout={(event: LayoutChangeEvent) =>
          setMapY(event.nativeEvent.layout.y)
        }
        style={styles.map}
      >
        <View style={styles.riverLine} />
        <Animated.View
          pointerEvents="none"
          style={[
            styles.boat,
            {
              opacity: stationY[step] === undefined ? 0 : 1,
              transform: [{ translateY: boatY }],
            },
          ]}
        >
          <MamCharacter
            size={44}
            behavior={riverMamBehavior({
              calm: item9Positive,
              submitting: busy,
              submitFailed: false,
            })}
            oneShot={shot}
          />
          <MaterialCommunityIcons
            name="sail-boat"
            size={25}
            color={colors.tealDeep}
          />
        </Animated.View>
        {stationLabels.map((label, index) => {
          const active = index === step
          const complete = index < step
          return (
            <View
              key={label}
              style={styles.stationRow}
              onLayout={(event: LayoutChangeEvent) => {
                const y = event.nativeEvent.layout.y
                setStationY((current) =>
                  current[index] === y ? current : { ...current, [index]: y },
                )
              }}
            >
              <View
                style={[
                  styles.station,
                  complete && styles.stationComplete,
                  active && styles.stationActive,
                ]}
              >
                <Text
                  style={[
                    styles.stationNumber,
                    (active || complete) && styles.stationNumberActive,
                  ]}
                >
                  {complete ? (
                    <MaterialCommunityIcons
                      name="check"
                      size={18}
                      color={colors.tealDeep}
                    />
                  ) : active ? null : (
                    index + 1
                  )}
                </Text>
              </View>
              <Text
                style={[
                  styles.stationLabel,
                  active && styles.stationLabelActive,
                ]}
              >
                {label}
              </Text>
            </View>
          )
        })}
      </View>

      <View style={styles.questionCard}>
        <ScreeningQuestion
          questionnaire={questionnaire}
          step={step}
          selected={selected}
          busy={busy}
          onSelect={onSelect}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  stage: { gap: spacing.lg, paddingBottom: spacing.lg },
  hero: {
    alignItems: 'center',
    backgroundColor: colors.surfaceSoft,
    borderColor: colors.tealPale,
    borderRadius: radii.panel,
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'space-between',
    overflow: 'hidden',
    padding: spacing.lg,
  },
  heroCopy: { flex: 1, gap: spacing.xs },
  eyebrow: {
    color: colors.tealDeep,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  heroTitle: {
    color: colors.ink,
    fontSize: 21,
    fontWeight: '800',
    lineHeight: 27,
  },
  heroBody: {
    color: colors.inkSoft,
    fontSize: typography.body,
    lineHeight: typography.bodyLineHeight,
  },
  map: {
    gap: 4,
    minHeight: 120,
    paddingLeft: spacing.sm,
    paddingVertical: spacing.sm,
    position: 'relative',
  },
  riverLine: {
    backgroundColor: colors.tealPale,
    borderRadius: 3,
    bottom: 14,
    left: 28,
    position: 'absolute',
    top: 14,
    width: 6,
  },
  stationRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    minHeight: 64,
  },
  boat: {
    alignItems: 'center',
    position: 'absolute',
    right: spacing.sm,
    top: 0,
    zIndex: 2,
  },
  station: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderColor: colors.tealPale,
    borderRadius: 18,
    borderWidth: 2,
    height: 32,
    justifyContent: 'center',
    width: 32,
    zIndex: 1,
  },
  stationComplete: {
    backgroundColor: colors.tealPale,
    borderColor: colors.teal,
  },
  stationActive: {
    backgroundColor: colors.surfaceSoft,
    borderColor: colors.amber,
    transform: [{ scale: 1.12 }],
  },
  stationNumber: { color: colors.inkSoft, fontSize: 12, fontWeight: '800' },
  stationNumberActive: { color: colors.tealDeep },
  stationLabel: { color: colors.inkSoft, fontSize: 12 },
  stationLabelActive: { color: colors.ink, fontWeight: '800' },
  questionCard: { gap: spacing.xs },
  branchPoint: {
    backgroundColor: colors.surfaceSoft,
    borderColor: colors.amber,
    borderRadius: radii.panel,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md,
  },
  branchTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  branchBody: { color: colors.inkSoft, fontSize: 13, lineHeight: 19 },
})
