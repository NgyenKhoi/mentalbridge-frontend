// Native port of web view/ChapterCloseStep.tsx: the two-question close ritual before the screening (owner, 2026-12-09).
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import { AppIcon } from '@/components/AppIcon'
import { useStaggerProps } from '@/components/motion'
import { PressableScale } from '@/components/PressableScale'
import { PrimaryButton } from '@/components/PrimaryButton'
import { Screen } from '@/components/Screen'
import { Text, TextInput } from '@/components/Text'
import type { Emotion } from '@/emotion/emotion-contract'
import { emotionPresentation } from '@/emotion/emotion-presentation'
import { MoodIcon } from '@/emotion/MoodIcon'
import { colors, radii, spacing } from '@/theme/tokens'

import {
  CHANGED_ASPECT_LABELS,
  CHANGED_ASPECT_ORDER,
  FEELING_LABELS,
  FEELING_ORDER,
  isAspectDimmed,
  toggleChangedAspect,
  type ChangedAspect,
  type FeelingOption,
} from './look-back-view'

export interface ChapterCloseDraft {
  feeling: FeelingOption
  changedAspects: ChangedAspect[]
  helpfulContext: string
  difficultContext: string
}

const MAX_CONTEXT_CHARS = 500
// Weather as the feeling's picture: sun, cloud, rain; "chưa chắc" stays a plain question mark.
const WEATHER: Record<FeelingOption, Emotion | null> = {
  BETTER: 'GOOD',
  ABOUT_THE_SAME: 'OKAY',
  MORE_DIFFICULT: 'LOW',
  UNSURE: null,
}
// The question sheet takes a soft tint of the chosen feeling.
const TONE: Record<FeelingOption, string> = {
  BETTER: emotionPresentation.GOOD.background,
  ABOUT_THE_SAME: emotionPresentation.OKAY.background,
  MORE_DIFFICULT: emotionPresentation.VERY_LOW.background,
  UNSURE: colors.surfaceSoft,
}

function Block({
  step,
  children,
}: Readonly<{ step: number; children: React.ReactNode }>) {
  const motion = useStaggerProps(step)
  return <Animated.View {...motion}>{children}</Animated.View>
}

export function ChapterCloseStep({
  chapterNumber,
  dateRangeLabel,
  initialValues,
  isSaving = false,
  saveError = null,
  onDismissLater,
  onSaveAndLater,
  onContinueScreening,
  onOpenExperts,
}: Readonly<{
  chapterNumber: number
  dateRangeLabel: string
  initialValues?:
    | {
        feeling: FeelingOption | null
        changedAspects: ChangedAspect[]
        helpfulContext?: string | undefined
        difficultContext?: string | undefined
      }
    | undefined
  isSaving?: boolean
  saveError?: string | null
  onDismissLater: () => void
  onSaveAndLater: (draft: ChapterCloseDraft) => void
  onContinueScreening: (draft: ChapterCloseDraft) => void
  onOpenExperts: () => void
}>) {
  const reduceMotion = useReducedMotion()
  const [feeling, setFeeling] = useState<FeelingOption | null>(
    initialValues?.feeling ?? null,
  )
  const [changedAspects, setChangedAspects] = useState<ChangedAspect[]>(
    initialValues?.changedAspects ?? [],
  )
  const [helpfulContext, setHelpfulContext] = useState(
    initialValues?.helpfulContext ?? '',
  )
  const [difficultContext, setDifficultContext] = useState(
    initialValues?.difficultContext ?? '',
  )
  const [notesOpen, setNotesOpen] = useState(
    Boolean(initialValues?.helpfulContext || initialValues?.difficultContext),
  )
  const [savingTarget, setSavingTarget] = useState<'next' | 'later' | null>(
    null,
  )
  const limitReached =
    changedAspects.filter((item) => item !== 'NOTHING_YET').length >= 2

  const tint = useSharedValue(feeling ? 1 : 0)
  useEffect(() => {
    const target = feeling ? 1 : 0
    tint.set(reduceMotion ? target : withTiming(target, { duration: 320 }))
  }, [feeling, reduceMotion, tint])
  const tintStyle = useAnimatedStyle(() => ({ opacity: tint.value }))

  const draft = (): ChapterCloseDraft | null =>
    feeling
      ? { feeling, changedAspects, helpfulContext, difficultContext }
      : null

  return (
    <Screen layout="dashboard" clearSafetyButton>
      <View style={styles.page}>
        <Block step={0}>
          <View style={styles.topBar}>
            <Text
              accessibilityLabel="Tiến trình khép chặng: bước 1, cảm nhận. Tiếp theo là bài sàng lọc, rồi chọn hướng tiếp."
              style={styles.steps}
            >
              <Text style={styles.stepOn}>1 Cảm nhận</Text> · 2 Bài sàng lọc · 3
              Chọn hướng tiếp
            </Text>
            <PrimaryButton
              label="Để sau"
              onPress={onDismissLater}
              disabled={isSaving}
              size="compact"
              tone="outline"
            />
          </View>
        </Block>

        <Block step={1}>
          <Text accessibilityRole="header" style={styles.heading}>
            Khép chặng {chapterNumber}
          </Text>
          <Text style={styles.lead}>
            {dateRangeLabel} · Dành vài phút nhìn lại chặng vừa qua.
          </Text>
        </Block>

        <Block step={2}>
          <View style={styles.sheet}>
            <Animated.View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: feeling ? TONE[feeling] : colors.surface },
                tintStyle,
              ]}
            />
            <View style={styles.question}>
              <Text accessibilityRole="header" style={styles.questionTitle}>
                Chặng vừa rồi, bạn cảm thấy thế nào so với lúc bắt đầu?
              </Text>
              <Text style={styles.hint}>
                Chọn một trạng thái gần với cảm nhận của bạn nhất.
              </Text>
              <View accessibilityRole="radiogroup" style={styles.radios}>
                {FEELING_ORDER.map((option) => {
                  const selected = feeling === option
                  const weather = WEATHER[option]
                  return (
                    <PressableScale
                      key={option}
                      accessibilityRole="radio"
                      accessibilityLabel={FEELING_LABELS[option]}
                      accessibilityState={{ checked: selected }}
                      onPress={() => setFeeling(option)}
                      scaleTo={0.98}
                      style={[styles.radio, selected && styles.radioOn]}
                    >
                      <View style={styles.glyph}>
                        {weather ? (
                          <MoodIcon
                            emotion={weather}
                            size={32}
                            active={selected}
                          />
                        ) : (
                          <Text style={styles.unsure}>?</Text>
                        )}
                      </View>
                      <Text style={styles.radioLabel}>
                        {FEELING_LABELS[option]}
                      </Text>
                      <View style={[styles.mark, selected && styles.markOn]}>
                        {selected ? (
                          <AppIcon
                            name="check"
                            size={14}
                            color={colors.white}
                          />
                        ) : null}
                      </View>
                    </PressableScale>
                  )
                })}
              </View>
            </View>

            <View style={[styles.question, styles.divider]}>
              <Text accessibilityRole="header" style={styles.questionTitle}>
                Điều gì đã khác đi?
              </Text>
              <Text style={styles.hint}>Không bắt buộc.</Text>
              <View style={styles.chips}>
                {CHANGED_ASPECT_ORDER.map((aspect) => {
                  const selected = changedAspects.includes(aspect)
                  const dimmed = isAspectDimmed(changedAspects, aspect)
                  return (
                    <PressableScale
                      key={aspect}
                      accessibilityRole="checkbox"
                      accessibilityLabel={CHANGED_ASPECT_LABELS[aspect]}
                      accessibilityState={{
                        checked: selected,
                        disabled: dimmed,
                      }}
                      hitSlop={{ top: 6, bottom: 6 }}
                      // Stays focusable while dimmed, so the limit note can explain why.
                      onPress={() => {
                        if (!dimmed)
                          setChangedAspects((prev) =>
                            toggleChangedAspect(prev, aspect),
                          )
                      }}
                      scaleTo={0.95}
                      style={[
                        styles.chip,
                        selected && styles.chipOn,
                        dimmed && styles.chipDimmed,
                      ]}
                    >
                      <Text
                        style={[styles.chipText, selected && styles.chipTextOn]}
                      >
                        {CHANGED_ASPECT_LABELS[aspect]}
                      </Text>
                    </PressableScale>
                  )
                })}
              </View>
              {/* Always mounted, so the message is announced when it appears. */}
              <Text accessibilityLiveRegion="polite" style={styles.hint}>
                {limitReached ? 'Chọn tối đa 2' : ''}
              </Text>
            </View>
          </View>
        </Block>

        <Block step={3}>
          <View style={styles.disclosure}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Thêm vài dòng (không bắt buộc)"
              accessibilityState={{ expanded: notesOpen }}
              onPress={() => setNotesOpen((value) => !value)}
              scaleTo={0.98}
              style={styles.disclosureToggle}
            >
              <Text style={styles.disclosureText}>
                Thêm vài dòng (không bắt buộc)
              </Text>
              <View style={notesOpen ? styles.chevronOpen : undefined}>
                <AppIcon name="chevron" size={18} color={colors.inkSoft} />
              </View>
            </PressableScale>
            {notesOpen ? (
              <View style={styles.notes}>
                <View style={styles.field}>
                  <View style={styles.fieldHead}>
                    <Text style={styles.fieldLabel}>Điều gì giúp bạn?</Text>
                    <Text style={styles.hint}>
                      {helpfulContext.length}/{MAX_CONTEXT_CHARS}
                    </Text>
                  </View>
                  <TextInput
                    accessibilityLabel="Điều gì giúp bạn?"
                    multiline
                    maxLength={MAX_CONTEXT_CHARS}
                    onChangeText={setHelpfulContext}
                    placeholder="Ví dụ: đi bộ 10 phút sau giờ học..."
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                    value={helpfulContext}
                  />
                </View>
                <View style={styles.field}>
                  <View style={styles.fieldHead}>
                    <Text style={styles.fieldLabel}>Điều gì khó?</Text>
                    <Text style={styles.hint}>
                      {difficultContext.length}/{MAX_CONTEXT_CHARS}
                    </Text>
                  </View>
                  <TextInput
                    accessibilityLabel="Điều gì khó?"
                    multiline
                    maxLength={MAX_CONTEXT_CHARS}
                    onChangeText={setDifficultContext}
                    placeholder="Ví dụ: tuần thi hoặc giấc ngủ chập chờn..."
                    placeholderTextColor={colors.inkFaint}
                    style={styles.input}
                    value={difficultContext}
                  />
                </View>
              </View>
            ) : null}
          </View>
        </Block>

        <Block step={4}>
          <View style={styles.actions}>
            <PrimaryButton
              label={
                isSaving && savingTarget === 'next'
                  ? 'Đang lưu...'
                  : 'Tiếp: bài sàng lọc (khoảng 3 phút)'
              }
              onPress={() => {
                const next = draft()
                if (!next) return
                setSavingTarget('next')
                onContinueScreening(next)
              }}
              disabled={feeling === null || isSaving}
              fullWidth
              size="primary"
            />
            <PrimaryButton
              label={
                isSaving && savingTarget === 'later'
                  ? 'Đang lưu...'
                  : 'Lưu và để sau'
              }
              onPress={() => {
                setSavingTarget('later')
                const next = draft()
                if (next) onSaveAndLater(next)
                else onDismissLater()
              }}
              disabled={isSaving}
              size="secondary"
              tone="outline"
            />
            {saveError ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {saveError}
              </Text>
            ) : null}
            {feeling === 'MORE_DIFFICULT' ? (
              <View style={styles.expert}>
                <Text style={styles.body}>
                  Nếu bạn muốn, có thể nói chuyện với chuyên gia
                </Text>
                <PrimaryButton
                  label="Xem chuyên gia"
                  onPress={onOpenExperts}
                  size="secondary"
                  tone="outline"
                />
              </View>
            ) : null}
          </View>
        </Block>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  page: { gap: spacing.lg },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'space-between',
  },
  steps: { color: colors.inkSoft, flex: 1, fontSize: 14, lineHeight: 20 },
  stepOn: { color: colors.tealDeep, fontWeight: '600' },
  heading: {
    color: colors.tealDeep,
    fontSize: 26,
    lineHeight: 32,
  },
  lead: {
    color: colors.inkSoft,
    fontSize: 15,
    lineHeight: 22,
    marginTop: spacing.xs,
  },
  sheet: {
    borderColor: colors.line,
    borderRadius: radii.panel,
    borderWidth: 1,
    overflow: 'hidden',
  },
  question: { gap: spacing.sm, padding: spacing.lg },
  divider: { borderColor: colors.line, borderTopWidth: 1 },
  questionTitle: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 24,
  },
  hint: { color: colors.inkSoft, fontSize: 12, lineHeight: 17 },
  radios: { gap: spacing.sm, marginTop: spacing.xs },
  radio: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.control,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.md,
  },
  radioOn: { borderColor: colors.teal, borderWidth: 2 },
  glyph: {
    alignItems: 'center',
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  unsure: {
    color: colors.inkSoft,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 24,
  },
  radioLabel: { color: colors.ink, flex: 1, fontSize: 15, lineHeight: 22 },
  mark: {
    alignItems: 'center',
    borderColor: colors.line,
    borderRadius: 11,
    borderWidth: 1.5,
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  markOn: { backgroundColor: colors.teal, borderColor: colors.teal },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: spacing.md,
  },
  chipOn: { backgroundColor: colors.tealPale, borderColor: colors.teal },
  chipDimmed: { opacity: 0.45 },
  chipText: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  chipTextOn: { color: colors.tealDeep, fontWeight: '600' },
  disclosure: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.panel,
    borderWidth: 1,
    overflow: 'hidden',
  },
  disclosureToggle: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
  },
  disclosureText: {
    color: colors.tealDeep,
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
  },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  notes: {
    borderColor: colors.line,
    borderTopWidth: 1,
    gap: spacing.lg,
    padding: spacing.lg,
  },
  field: { gap: spacing.sm },
  fieldHead: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  fieldLabel: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  input: {
    backgroundColor: colors.background,
    borderColor: colors.line,
    borderRadius: radii.control,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 15,
    lineHeight: 22,
    minHeight: 96,
    padding: spacing.md,
    textAlignVertical: 'top',
  },
  actions: { gap: spacing.md },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  expert: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.panel,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  body: { color: colors.ink, fontSize: 15, lineHeight: 22 },
})
