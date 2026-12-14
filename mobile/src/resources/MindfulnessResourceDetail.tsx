import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { randomUUID } from 'expo-crypto'
import { useFocusEffect } from 'expo-router'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  AppState,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { Pressable } from '@/mam/Pressable'
import Svg, { Circle } from 'react-native-svg'

import { Screen } from '@/components/Screen'
import { colors, radii, spacing } from '@/theme/tokens'

import { mindfulnessDuration, mindfulnessStages } from './mindfulness-stages'
import { MindfulnessSound } from './MindfulnessSound'
import type {
  ResourceDetail,
  ResourceProgressUpdate,
} from './resource-contract'
import { resourceActions } from './resource-model'
import { useResourceFonts } from './useResourceFonts'

type Props = Readonly<{
  resource: ResourceDetail
  completed: boolean
  progressReady: boolean
  refreshNotice?: ReactNode
  progressError: boolean
  saving: boolean
  message: Readonly<{ message: string; tone: 'error' | 'success' }> | null
  onRetryProgress: () => void
  onComplete: (update: ResourceProgressUpdate) => Promise<unknown>
  onBack: () => void
  bookmarked: boolean
  bookmarkEnabled: boolean
  bookmarkUnavailable: boolean
  onBookmark?: () => void
}>

function timeLabel(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

export function MindfulnessResourceDetail({
  resource,
  completed,
  progressReady,
  refreshNotice,
  progressError,
  saving,
  message,
  onRetryProgress,
  onComplete,
  onBack,
  bookmarked,
  bookmarkEnabled,
  bookmarkUnavailable,
  onBookmark,
}: Props) {
  const fonts = useResourceFonts()
  const serif = fonts ? styles.serif : undefined
  const stages = useMemo(() => mindfulnessStages(resource), [resource])
  const [remaining, setRemaining] = useState(mindfulnessDuration)
  const [running, setRunning] = useState(false)
  const [confirmation, setConfirmation] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [failedSave, setFailedSave] = useState(false)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [sourceError, setSourceError] = useState(false)
  const remainingMs = useRef(mindfulnessDuration * 1000)
  const anchor = useRef<{ time: number; remaining: number } | null>(null)
  const sessionId = useRef<string | null>(null)
  const savingLock = useRef(false)
  const alive = useRef(true)
  const phaseIndex = Math.min(
    2,
    Math.floor((mindfulnessDuration - remaining) / 60),
  )
  const stage = stages[phaseIndex] ?? stages[0]
  const locked = saving || confirming
  const actions = resourceActions(resource)
  const supported =
    resource.completionMode === 'EXPLICIT' ||
    (resource.completionMode === 'STEPS' && actions.length > 0)
  const canComplete = progressReady && supported && !completed && !locked
  const sourceUrl = (() => {
    try {
      const url = new URL(resource.sourceUrl ?? '')
      return url.protocol === 'https:' && !url.username && !url.password
        ? url.toString()
        : null
    } catch {
      return null
    }
  })()

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const pause = useCallback(() => {
    const current = anchor.current
    if (current) {
      remainingMs.current = Math.max(
        0,
        current.remaining - (performance.now() - current.time),
      )
      anchor.current = null
      setRemaining(Math.ceil(remainingMs.current / 1000))
    }
    setRunning(false)
  }, [])
  useFocusEffect(
    useCallback(() => {
      const listener = AppState.addEventListener('change', (next) => {
        if (next !== 'active') pause()
      })
      return () => {
        listener.remove()
        pause()
      }
    }, [pause]),
  )
  useEffect(() => {
    if (!running) return
    const interval = setInterval(() => {
      const current = anchor.current
      if (!current) return
      remainingMs.current = Math.max(
        0,
        current.remaining - (performance.now() - current.time),
      )
      setRemaining(Math.ceil(remainingMs.current / 1000))
      if (remainingMs.current === 0) {
        anchor.current = null
        setRunning(false)
      }
    }, 250)
    return () => clearInterval(interval)
  }, [running])
  function reset() {
    anchor.current = null
    remainingMs.current = mindfulnessDuration * 1000
    setRemaining(mindfulnessDuration)
    setRunning(false)
  }
  function startPause() {
    if (running) {
      pause()
      return
    }
    if (remainingMs.current === 0)
      remainingMs.current = mindfulnessDuration * 1000
    anchor.current = { time: performance.now(), remaining: remainingMs.current }
    setRemaining(Math.ceil(remainingMs.current / 1000))
    setRunning(true)
  }
  function openConfirmation() {
    if (!canComplete) return
    pause()
    setFailedSave(false)
    if (resource.repeatability === 'REPEATABLE')
      sessionId.current ??= randomUUID()
    setConfirmation(true)
  }
  async function confirm() {
    if (savingLock.current || !canComplete) return
    savingLock.current = true
    setConfirming(true)
    setFailedSave(false)
    try {
      await onComplete({
        status: 'COMPLETED',
        resourceVersion: resource.contentVersion,
        completedActionIds: actions.map((action) => action.id),
        ...(sessionId.current ? { practiceSessionId: sessionId.current } : {}),
      })
      if (alive.current) {
        sessionId.current = null
        setConfirmation(false)
      }
    } catch {
      if (alive.current) setFailedSave(true)
    } finally {
      savingLock.current = false
      if (alive.current) setConfirming(false)
    }
  }
  async function openSource() {
    if (!sourceUrl) return
    setSourceError(false)
    try {
      await Linking.openURL(sourceUrl)
    } catch {
      if (alive.current) setSourceError(true)
    }
  }
  const saveError = failedSave
    ? message?.tone === 'error'
      ? message.message
      : 'Chưa lưu được lần thực hành. Bạn có thể thử lại.'
    : null
  const ringLength = 2 * Math.PI * 79

  return (
    <Screen layout="dashboard" backgroundColor="#F8FAF8" clearSafetyButton>
      <View style={styles.page}>
        <View style={styles.toolbar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại tài nguyên"
            onPress={onBack}
            testID="resource-detail-back"
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.pressed,
            ]}
          >
            <MaterialCommunityIcons
              name="arrow-left"
              size={22}
              color={colors.tealDeep}
              accessible={false}
            />
          </Pressable>
          <View style={styles.grow}>
            <Text style={styles.brand}>MENTALBRIDGE</Text>
            <Text style={styles.caption}>Không gian thực hành</Text>
          </View>
          {onBookmark ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                bookmarkUnavailable
                  ? 'Tải lại trạng thái lưu'
                  : bookmarked
                    ? 'Bỏ lưu tài nguyên'
                    : 'Lưu tài nguyên'
              }
              accessibilityState={{
                disabled: !bookmarkEnabled,
                selected: bookmarked && !bookmarkUnavailable,
              }}
              disabled={!bookmarkEnabled}
              onPress={onBookmark}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name={
                  bookmarkUnavailable
                    ? 'refresh'
                    : bookmarked
                      ? 'bookmark'
                      : 'bookmark-outline'
                }
                size={22}
                color={colors.tealDeep}
                accessible={false}
              />
            </Pressable>
          ) : null}
        </View>
        {refreshNotice}
        <View style={styles.intro}>
          <View style={styles.metaRow}>
            <View style={styles.tag}>
              <MaterialCommunityIcons
                name="leaf"
                size={14}
                color={colors.tealDeep}
                accessible={false}
              />
              <Text style={styles.tagText}>Bài tập · 3 phút</Text>
            </View>
            <Text style={[styles.caption, completed && styles.completed]}>
              {completed ? 'Đã ghi nhận' : 'Theo nhịp của bạn'}
            </Text>
          </View>
          <Text accessibilityRole="header" style={[styles.title, serif]}>
            {resource.title}
          </Text>
          <Text style={styles.body}>{resource.summary}</Text>
        </View>

        <View style={styles.practice}>
          <View
            style={styles.timer}
            accessible
            accessibilityLabel={`Thời gian còn lại ${timeLabel(remaining)}, chặng ${phaseIndex + 1} trên 3`}
          >
            <Svg
              width={180}
              height={180}
              style={styles.timerSvg}
              accessible={false}
            >
              <Circle
                cx={90}
                cy={90}
                r={87}
                stroke={colors.tealPale}
                strokeWidth={1}
                fill="none"
              />
              <Circle
                cx={90}
                cy={90}
                r={79}
                stroke={colors.tealPale}
                strokeWidth={6}
                fill="none"
              />
              <Circle
                cx={90}
                cy={90}
                r={79}
                stroke={colors.tealDeep}
                strokeWidth={6}
                fill="none"
                strokeDasharray={`${ringLength} ${ringLength}`}
                strokeDashoffset={
                  ringLength * (1 - remaining / mindfulnessDuration)
                }
                strokeLinecap="round"
                rotation={-90}
                origin="90, 90"
              />
            </Svg>
            <Text style={styles.timerLabel}>THỜI GIAN CÒN LẠI</Text>
            <Text
              testID="mindfulness-remaining"
              maxFontSizeMultiplier={1.15}
              style={[styles.time, serif]}
            >
              {timeLabel(remaining)}
            </Text>
            <Text style={styles.caption}>
              {remaining === 0
                ? 'Đã kết thúc 3 phút'
                : `Chặng ${phaseIndex + 1}/3`}
            </Text>
          </View>
          <View
            style={styles.indicators}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {stages.map((item, index) => (
              <View
                key={item.title}
                style={[
                  styles.segment,
                  index <= phaseIndex && styles.activeSegment,
                ]}
              />
            ))}
          </View>
          <View style={styles.controls}>
            <Pressable
              accessibilityRole="button"
              onPress={startPause}
              accessibilityLabel={
                running
                  ? 'Tạm dừng bài tập'
                  : remaining === 0
                    ? 'Tập lại 3 phút'
                    : remaining === mindfulnessDuration
                      ? 'Bắt đầu 3 phút'
                      : 'Tiếp tục bài tập'
              }
              style={({ pressed }) => [
                styles.primary,
                styles.grow,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name={running ? 'pause' : 'play'}
                size={21}
                color={colors.white}
                accessible={false}
              />
              <Text style={styles.primaryText}>
                {running
                  ? 'Tạm dừng'
                  : remaining === 0
                    ? 'Tập lại 3 phút'
                    : remaining === mindfulnessDuration
                      ? 'Bắt đầu 3 phút'
                      : 'Tiếp tục'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Bắt đầu lại bài tập"
              onPress={reset}
              style={({ pressed }) => [styles.reset, pressed && styles.pressed]}
            >
              <MaterialCommunityIcons
                name="restart"
                size={23}
                color={colors.tealDeep}
                accessible={false}
              />
            </Pressable>
          </View>
        </View>

        <View style={styles.stageCard}>
          <View style={styles.metaRow}>
            <View style={styles.stageBadge}>
              <MaterialCommunityIcons
                name={stage.icon}
                size={19}
                color={colors.tealDeep}
                accessible={false}
              />
              <Text style={styles.tagText}>
                CHẶNG {String(phaseIndex + 1).padStart(2, '0')}
              </Text>
            </View>
            <Text style={styles.caption}>
              {timeLabel(phaseIndex * 60)} – {timeLabel((phaseIndex + 1) * 60)}
            </Text>
          </View>
          <Text accessibilityRole="header" style={[styles.sectionTitle, serif]}>
            {stage.title}
          </Text>
          <View style={styles.labels}>
            {stage.labels.map((label) => (
              <Text key={label} style={styles.stageLabel}>
                {label}
              </Text>
            ))}
          </View>
          <View style={styles.instructions}>
            {stage.instructions.map((instruction, index) => (
              <View key={instruction} style={styles.instructionRow}>
                <Text style={styles.number}>{index + 1}</Text>
                <Text style={[styles.body, styles.grow]}>{instruction}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.gentle}>Đi theo nhịp riêng của bạn.</Text>
        </View>

        <MindfulnessSound suspended={confirmation} />

        <View style={styles.overview}>
          <Text accessibilityRole="header" style={styles.overviewTitle}>
            Ba chặng, mỗi chặng một phút
          </Text>
          {stages.map((item, index) => (
            <View key={item.title} style={styles.overviewItem}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Xem chặng ${index + 1}: ${item.title}`}
                accessibilityState={{ expanded: expanded === index }}
                onPress={() => setExpanded(expanded === index ? null : index)}
                style={({ pressed }) => [
                  styles.overviewRow,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons
                  name={item.icon}
                  size={20}
                  color={colors.tealDeep}
                  accessible={false}
                />
                <View style={styles.grow}>
                  <Text style={styles.rowTitle}>{item.title}</Text>
                  <Text style={styles.caption}>
                    Chặng {index + 1} · 60 giây
                  </Text>
                </View>
                <MaterialCommunityIcons
                  name={expanded === index ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  color={colors.inkSoft}
                  accessible={false}
                />
              </Pressable>
              {expanded === index ? (
                <View style={styles.expanded}>
                  {item.instructions.map((instruction, number) => (
                    <Text style={styles.body} key={instruction}>
                      {number + 1}. {instruction}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>
          ))}
        </View>

        {resource.sourceTitle || resource.sourceOrganization || sourceUrl ? (
          <View style={styles.source}>
            <View style={styles.metaRow}>
              <MaterialCommunityIcons
                name="book-open-page-variant-outline"
                size={23}
                color={colors.tealDeep}
                accessible={false}
              />
              <Text style={styles.eyebrow}>NGUỒN THAM KHẢO</Text>
            </View>
            <Text style={[styles.sectionTitle, serif]}>
              {resource.sourceTitle ||
                resource.sourceOrganization ||
                'Tài liệu nguồn'}
            </Text>
            {resource.sourceOrganization ? (
              <Text style={styles.body}>{resource.sourceOrganization}</Text>
            ) : null}
            {sourceUrl ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Xem tài liệu nguồn"
                onPress={() => void openSource()}
                style={({ pressed }) => [
                  styles.sourceLink,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.linkText}>Xem tài liệu nguồn</Text>
                <MaterialCommunityIcons
                  name="open-in-new"
                  size={18}
                  color={colors.tealDeep}
                  accessible={false}
                />
              </Pressable>
            ) : null}
            {sourceError ? (
              <Text accessibilityRole="alert" style={styles.error}>
                Chưa mở được tài liệu. Bạn có thể thử lại.
              </Text>
            ) : null}
          </View>
        ) : null}

        <View style={styles.completion}>
          <View style={styles.sectionHeader}>
            <MaterialCommunityIcons
              name="check-circle-outline"
              size={23}
              color={colors.tealDeep}
              accessible={false}
            />
            <Text accessibilityRole="header" style={styles.overviewTitle}>
              Ghi nhận lần thực hành
            </Text>
          </View>
          <Text style={styles.body}>
            {progressError
              ? 'Chưa tải được tiến độ. Bạn vẫn có thể tập và thử tải lại trước khi ghi nhận.'
              : !progressReady
                ? 'Đang tải tiến độ đã lưu…'
                : completed
                  ? 'Lần thực hành này đã được ghi nhận.'
                  : 'Khi bạn xác nhận, bài tập sẽ được lưu vào tiến độ Tài nguyên.'}
          </Text>
          {progressError ? (
            <Pressable
              accessibilityRole="button"
              onPress={onRetryProgress}
              style={styles.outline}
            >
              <Text style={styles.linkText}>Thử tải tiến độ</Text>
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canComplete }}
              disabled={!canComplete}
              onPress={openConfirmation}
              style={({ pressed }) => [
                styles.outline,
                !canComplete && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.linkText}>
                {completed
                  ? 'Đã ghi nhận'
                  : locked
                    ? 'Đang lưu…'
                    : 'Đánh dấu hoàn tất'}
              </Text>
            </Pressable>
          )}
          {message ? (
            <Text
              accessibilityLiveRegion="polite"
              style={message.tone === 'error' ? styles.error : styles.gentle}
            >
              {message.message}
            </Text>
          ) : null}
          {!supported ? (
            <Text style={styles.caption}>
              Bạn vẫn có thể thực hành; hiện chưa thể ghi nhận bài này trên app.
            </Text>
          ) : null}
        </View>
        {resource.safetyNotes.map((note) => (
          <Text key={note} style={styles.safety}>
            {note}
          </Text>
        ))}
        <Text style={styles.safety}>
          Bài tập hỗ trợ tự chăm sóc, không dùng để chẩn đoán hoặc thay thế đánh
          giá và điều trị từ chuyên gia.
        </Text>
      </View>
      <Modal
        visible={confirmation}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!locked) setConfirmation(false)
        }}
      >
        <View style={styles.scrim}>
          <View style={styles.dialog} accessibilityViewIsModal>
            <ScrollView
              style={styles.dialogScroll}
              contentContainerStyle={styles.dialogContent}
              bounces={false}
            >
              <Text
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
                style={[styles.sectionTitle, serif]}
              >
                Ghi nhận bài tập?
              </Text>
              <Text style={styles.body}>
                Lưu lần thực hành này vào tiến độ Tài nguyên. Bạn vẫn có thể
                quay lại tập vào lúc khác.
              </Text>
              {saveError ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {saveError}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Xác nhận hoàn thành"
                disabled={!canComplete}
                accessibilityState={{ disabled: !canComplete }}
                onPress={() => void confirm()}
                style={({ pressed }) => [
                  styles.primary,
                  !canComplete && styles.disabled,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.primaryText}>
                  {locked ? 'Đang lưu…' : 'Xác nhận hoàn thành'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={locked}
                onPress={() => setConfirmation(false)}
                style={styles.outline}
              >
                <Text style={styles.linkText}>Để sau</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Screen>
  )
}

const styles = StyleSheet.create({
  page: { gap: spacing.lg, paddingBottom: spacing.xl },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1, minWidth: 0 },
  iconButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.line,
  },
  brand: {
    color: colors.tealDeep,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  caption: { color: colors.inkSoft, fontSize: 12, lineHeight: 18 },
  intro: { gap: spacing.sm, paddingVertical: spacing.sm },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tag: {
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.tealPale,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
  },
  tagText: { color: colors.tealDeep, fontSize: 12, fontWeight: '600' },
  title: { fontSize: 24, lineHeight: 32, color: colors.ink, fontWeight: '600' },
  serif: { fontFamily: 'ResourceSerif', fontWeight: 'normal' },
  body: { color: colors.inkSoft, fontSize: 14, lineHeight: 22 },
  completed: { color: colors.tealDeep, fontWeight: '600' },
  practice: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  timer: {
    width: 180,
    height: 180,
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 2,
    padding: 16,
  },
  timerSvg: { position: 'absolute', left: 0, top: 0 },
  timerLabel: {
    color: colors.inkSoft,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  time: {
    color: colors.ink,
    fontSize: 50,
    lineHeight: 62,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  indicators: { flexDirection: 'row', gap: 5, width: 68, alignSelf: 'center' },
  segment: {
    flex: 1,
    height: 4,
    backgroundColor: colors.tealPale,
    borderRadius: 4,
  },
  activeSegment: { backgroundColor: colors.tealDeep },
  controls: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.sm },
  primary: {
    minHeight: 50,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    backgroundColor: colors.tealDeep,
    borderRadius: 16,
  },
  primaryText: {
    color: colors.white,
    fontWeight: '600',
    fontSize: 14,
    textAlign: 'center',
    flexShrink: 1,
  },
  reset: {
    width: 50,
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#F2F6FC',
    padding: spacing.lg,
    gap: spacing.md,
  },
  stageBadge: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 21,
    lineHeight: 29,
    fontWeight: '600',
  },
  labels: {
    borderLeftWidth: 2,
    borderColor: colors.tealPale,
    paddingLeft: spacing.md,
    gap: spacing.xs,
  },
  stageLabel: { color: colors.tealDeep, fontSize: 14, lineHeight: 22 },
  instructions: {
    gap: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  instructionRow: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  number: {
    color: colors.tealDeep,
    fontSize: 13,
    lineHeight: 22,
    fontWeight: '700',
    minWidth: 16,
  },
  gentle: { color: colors.tealDeep, fontSize: 13, lineHeight: 20 },
  overview: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  overviewTitle: {
    color: colors.ink,
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '600',
    flexShrink: 1,
  },
  overviewItem: { borderBottomWidth: 1, borderColor: colors.line },
  overviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 68,
    paddingVertical: spacing.md,
  },
  rowTitle: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 21,
  },
  expanded: { gap: spacing.sm, paddingBottom: spacing.lg },
  source: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 22,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  eyebrow: { color: colors.tealDeep, fontSize: 12, fontWeight: '600', flex: 1 },
  sourceLink: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  linkText: {
    color: colors.tealDeep,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  completion: {
    backgroundColor: '#EAF4EF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
    gap: spacing.md,
  },
  outline: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.tealPale,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  safety: { color: colors.inkSoft, fontSize: 12, lineHeight: 19 },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.65 },
  error: { color: '#B3402F', fontSize: 13, lineHeight: 20 },
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(15,35,29,0.5)',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  dialog: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.white,
    borderRadius: 24,
    maxHeight: '90%',
  },
  dialogScroll: { flexGrow: 0, flexShrink: 1 },
  dialogContent: { padding: spacing.xl, gap: spacing.lg },
})
