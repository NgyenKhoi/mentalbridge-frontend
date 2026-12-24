import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { randomUUID } from 'expo-crypto'
import { router } from 'expo-router'
import type { ReactNode } from 'react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  StyleSheet,
  type StyleProp,
  type TextStyle,
  View,
} from 'react-native'
import { Text, TextInput } from '@/components/Text'
import { MamCard } from '@/mam/MamCard'
import { Pressable } from '@/mam/Pressable'

import { ApiError } from '@/api/api-error'
import { useSession } from '@/auth/session-context'
import { PressableScale } from '@/components/PressableScale'
import { PrimaryButton } from '@/components/PrimaryButton'
import { AppIcon, type AppIconName } from '@/components/AppIcon'
import { Screen } from '@/components/Screen'
import { dispatchMamEvent } from '@/mam/core/mam-events'
import { dashboardColors as dc } from '@/theme/dashboard'
import { colors, radii, spacing, typography } from '@/theme/tokens'
import type { ResolvedEmotionPlanOrigin } from '@/support-plan/emotion-plan-context'

import type { EmotionApi } from './emotion-api'
import type {
  Emotion,
  EmotionCheckIn,
  EmotionInfluenceFactor,
} from './emotion-contract'
import {
  emotionOptions,
  emotionPresentation,
  emptyDraft,
  influenceFactors,
  savedDraft,
  type Draft,
} from './emotion-presentation'
import { MoodIcon } from './MoodIcon'

const chooseEmotionHint = 'Chọn một cảm xúc để lưu.'
const intensityLabels = [
  'Rất nhẹ',
  'Nhẹ',
  'Vừa phải',
  'Mạnh',
  'Rất mạnh',
] as const
const factorIcons: Record<EmotionInfluenceFactor, AppIconName> = {
  work: 'clipboard',
  family: 'user',
  sleep: 'moon',
  study: 'book',
  friends: 'chat',
  health: 'smile',
  other: 'plus',
}
type SaveCommand = Readonly<{
  subject: string
  localDate: string
  timezone: string
  scope: string
  draft: Draft
  current: EmotionCheckIn | null
}>
function draftSyncKey(
  subject: string | undefined,
  localDate: string,
  checkIn: EmotionCheckIn | null,
) {
  const ownerKey = subject ?? 'no-subject'
  return checkIn
    ? `${ownerKey}:${localDate}:${checkIn.id}:${checkIn.revision}`
    : `${ownerKey}:${localDate}:empty`
}

export function localDateInTimeZone(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

function isNotFound(error: unknown) {
  return error instanceof ApiError && error.status === 404
}

function queryErrorMessage(error: unknown) {
  if (error instanceof ApiError && error.status === 401) {
    return 'Chưa xác minh được quyền truy cập ghi nhận. Vui lòng thử lại.'
  }
  if (error instanceof ApiError && error.status === 403) {
    return 'Tài khoản này không có quyền xem dữ liệu cảm xúc.'
  }
  return 'Chưa thể tải dữ liệu cảm xúc lúc này. Dữ liệu đã lưu không bị thay đổi.'
}

function mutationErrorMessage(error: unknown) {
  if (error instanceof ApiError && error.status === 401) {
    return 'Phiên đăng nhập đã hết hạn. Lựa chọn của bạn vẫn được giữ lại.'
  }
  if (error instanceof ApiError && error.status === 403) {
    return 'Tài khoản này không có quyền thay đổi dữ liệu cảm xúc.'
  }
  return 'Chưa thể lưu thay đổi lúc này. Lựa chọn của bạn vẫn được giữ lại để thử lại.'
}

function StateMessage({
  children,
  tone = 'neutral',
}: Readonly<{
  children: string
  tone?: 'error' | 'neutral' | 'success'
}>) {
  return (
    <Text
      accessibilityLiveRegion={tone === 'neutral' ? 'polite' : 'assertive'}
      style={[
        baseStyles.message,
        tone === 'error' && baseStyles.errorText,
        tone === 'success' && baseStyles.successText,
      ]}
    >
      {children}
    </Text>
  )
}

export function EmotionCheckInScreen({
  api,
  now = () => new Date(),
  timezone: timezoneOverride,
  planOrigin,
  initialMood,
  inlineSelection,
  beforeProgress,
  formHeader,
  savedAppearance,
  onReturnToPlan,
}: Readonly<{
  api: EmotionApi
  now?: () => Date
  timezone?: string
  initialMood?: Draft['emotion'] | undefined
  inlineSelection?: { mood: Emotion | null }
  beforeProgress?: ReactNode
  formHeader?: ReactNode
  savedAppearance?: {
    surface: string
    title: StyleProp<TextStyle>
    supporting: StyleProp<TextStyle>
    action: StyleProp<TextStyle>
  }
  planOrigin?: ResolvedEmotionPlanOrigin
  onReturnToPlan?: () => void
}>) {
  const { session, signOut } = useSession()
  const queryClient = useQueryClient()
  const subject = session?.subject
  const timezone = useMemo(
    () => timezoneOverride ?? 'Asia/Ho_Chi_Minh',
    [timezoneOverride],
  )
  const localDate = useMemo(
    () => localDateInTimeZone(now(), timezone),
    [now, timezone],
  )
  const todayKey = ['emotion-check-in', subject, 'today', localDate] as const
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [contextExpanded, setContextExpanded] = useState(false)
  const [showSaved, setShowSaved] = useState(inlineSelection?.mood === null)
  const [notice, setNotice] = useState<{
    message: string
    tone: 'error' | 'success'
  } | null>(null)
  const syncedDraftKey = useRef<string | undefined>(undefined)
  const scope = `${subject}:${localDate}:${timezone}`
  const currentScope = useRef(scope)
  useLayoutEffect(() => {
    currentScope.current = scope
  }, [scope])
  const saveKey = useRef<{ signature: string; key: string } | null>(null)

  const todayQuery = useQuery({
    queryKey: todayKey,
    enabled: Boolean(subject),
    refetchOnMount: 'always',
    queryFn: async () => {
      try {
        return await api.getCheckIn(localDate)
      } catch (error) {
        if (isNotFound(error)) return null
        throw error
      }
    },
  })

  const current = todayQuery.data ?? null
  const inline = inlineSelection !== undefined
  const styles = inline ? compactStyles : baseStyles

  useEffect(() => {
    if (!subject || !todayQuery.isSuccess) return
    const syncKey = draftSyncKey(subject, localDate, current)
    if (syncedDraftKey.current === syncKey) return
    const loadedDraft = current ? savedDraft(current) : emptyDraft
    const firstLoad = syncedDraftKey.current === undefined
    setDraft(
      firstLoad && (inlineSelection?.mood || initialMood)
        ? {
            ...loadedDraft,
            emotion: inlineSelection?.mood ?? initialMood ?? null,
          }
        : loadedDraft,
    )
    syncedDraftKey.current = syncKey
    setNotice(null)
  }, [
    current,
    initialMood,
    inlineSelection,
    localDate,
    subject,
    todayQuery.isSuccess,
  ])

  const [previousSelection, setPreviousSelection] = useState(inlineSelection)
  if (inlineSelection !== previousSelection) {
    setPreviousSelection(inlineSelection)
    const mood = inlineSelection?.mood
    if (mood) {
      setDraft({ ...draft, emotion: mood })
      setShowSaved(false)
      setNotice(null)
    }
  }

  // Home's week strip and Nhìn lại read the saved days: refresh them after a save.
  const refreshDependents = async (owner: { subject: string }) => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ['home-next-step', owner.subject],
      }),
      queryClient.invalidateQueries({
        queryKey: ['emotion-check-in', owner.subject, 'history'],
      }),
      queryClient.invalidateQueries({
        queryKey: ['emotion-check-in', owner.subject, 'progress'],
      }),
      queryClient.invalidateQueries({ queryKey: ['look-back', owner.subject] }),
    ])
  }

  const saveMutation = useMutation({
    mutationFn: async (command: SaveCommand) => {
      if (!command.draft.emotion || !command.draft.intensity) {
        throw new Error('Emotion check-in draft is incomplete')
      }
      const value = {
        emotion: command.draft.emotion,
        intensity: command.draft.intensity,
        factors: [...command.draft.factors],
        note: command.draft.note.trim() || null,
      }
      const signature = JSON.stringify([
        command.scope,
        command.current?.revision,
        value,
      ])
      if (saveKey.current?.signature !== signature)
        saveKey.current = { signature, key: randomUUID() }
      return command.current
        ? api.updateCheckIn(
            command.localDate,
            command.current.revision,
            value,
            saveKey.current.key,
          )
        : api.createCheckIn(
            {
              ...value,
              localDate: command.localDate,
              timezone: command.timezone,
            },
            saveKey.current.key,
          )
    },
    onSuccess: async (saved, command) => {
      queryClient.setQueryData(
        ['emotion-check-in', command.subject, 'today', command.localDate],
        saved,
      )
      if (currentScope.current === command.scope) {
        syncedDraftKey.current = draftSyncKey(
          command.subject,
          command.localDate,
          saved,
        )
        setDraft(savedDraft(saved))
        if (!planOrigin) setShowSaved(true)
        saveKey.current = null
        setNotice({
          message: command.current
            ? 'Đã cập nhật ghi nhận hôm nay.'
            : 'Đã lưu ghi nhận hôm nay.',
          tone: 'success',
        })
        // The backend confirmed it: Mầm answers the picked feeling (levels and a date, never the note).
        dispatchMamEvent({
          type: 'checkin-saved',
          emotion: saved.emotion,
          intensity: saved.intensity,
          localDate: saved.localDate,
        })
      }
      await refreshDependents(command)
    },
    onError: async (error, command) => {
      if (currentScope.current !== command.scope) return
      if (
        error instanceof ApiError &&
        (error.status === 409 || error.status === 412)
      ) {
        const refreshed = await todayQuery.refetch()
        if (currentScope.current !== command.scope) return
        if (refreshed.isSuccess && refreshed.data) {
          syncedDraftKey.current = draftSyncKey(
            subject,
            localDate,
            refreshed.data,
          )
          setDraft(savedDraft(refreshed.data))
        }
        setNotice({
          message:
            'Ghi nhận đã thay đổi ở nơi khác. Bản mới nhất đã được tải; hãy kiểm tra lại trước khi lưu.',
          tone: 'error',
        })
        return
      }
      setNotice({ message: mutationErrorMessage(error), tone: 'error' })
    },
  })

  if (!subject) {
    return (
      <Screen>
        <Text accessibilityRole="header" style={styles.title}>
          Ghi nhận cảm xúc
        </Text>
        <StateMessage tone="error">
          Bạn cần đăng nhập bằng tài khoản cá nhân để xem dữ liệu cảm xúc.
        </StateMessage>
        <PrimaryButton label="Đăng nhập lại" onPress={() => void signOut()} />
      </Screen>
    )
  }

  const saveDisabled =
    Boolean(planOrigin && planOrigin.occurrence.localDate !== localDate) ||
    !draft.emotion ||
    !draft.intensity ||
    saveMutation.isPending ||
    (current?.emotion === draft.emotion &&
      current.intensity === draft.intensity &&
      current.note === (draft.note.trim() || null) &&
      current.factors.join(',') === draft.factors.join(','))
  const showingConfirmation = showSaved && current !== null
  const savedTime = current?.updatedAt
    ? new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(new Date(current.updatedAt))
    : null

  const stampStyle = StyleSheet.flatten(
    savedAppearance?.supporting ?? styles.missingNote,
  )

  const saveButton = (
    <>
      <PrimaryButton
        disabled={saveDisabled}
        tone={inline ? 'darkPill' : 'default'}
        {...(inline ? {} : { size: 'primary' as const, fullWidth: true })}
        labelStyle={inline ? styles.saveLabel : undefined}
        label={
          saveMutation.isPending
            ? 'Đang lưu…'
            : inline
              ? current
                ? 'Cập nhật cảm xúc'
                : 'Lưu nhật ký cảm xúc'
              : current
                ? 'Cập nhật ghi nhận'
                : 'Lưu ghi nhận'
        }
        onPress={() =>
          saveMutation.mutate({
            subject,
            localDate,
            timezone,
            scope,
            draft,
            current,
          })
        }
      />
      {!inline && !draft.emotion && (
        <Text style={styles.missingNote}>{chooseEmotionHint}</Text>
      )}
    </>
  )

  const quickFactor = (factor: (typeof influenceFactors)[number]) => {
    const selected = draft.factors.includes(factor.value)
    const disabled =
      saveMutation.isPending || (!selected && draft.factors.length >= 3)
    return (
      <Pressable
        hitSlop={{ top: 2, bottom: 2 }}
        key={factor.value}
        accessibilityLabel={factor.label}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected, disabled }}
        disabled={disabled}
        onPress={() =>
          setDraft((value) => ({
            ...value,
            factors: selected
              ? value.factors.filter((item) => item !== factor.value)
              : influenceFactors
                  .filter(
                    (item) =>
                      value.factors.includes(item.value) ||
                      item.value === factor.value,
                  )
                  .map((item) => item.value),
          }))
        }
        style={({ pressed }) => [
          styles.factorChip,
          selected && styles.factorSelected,
          disabled && styles.factorDisabled,
          pressed && styles.pressed,
        ]}
      >
        <AppIcon
          name={factorIcons[factor.value]}
          size={14}
          color={selected ? colors.white : dc.tealDeep}
        />
        <Text
          style={[styles.factorLabel, selected && styles.factorLabelSelected]}
        >
          {factor.label}
        </Text>
      </Pressable>
    )
  }

  const content = (
    <>
      {!inline && (
        <>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.backLabel}>← Quay lại</Text>
          </Pressable>

          <Text accessibilityRole="header" style={styles.title}>
            Ghi nhận cảm xúc
          </Text>
          <Text style={styles.description}>
            Chọn cảm xúc và mức độ bạn tự cảm nhận hôm nay. Dữ liệu được lưu
            theo tài khoản của bạn và có thể cập nhật trong cùng ngày.
          </Text>
        </>
      )}
      <View style={inline && formHeader ? styles.formShell : undefined}>
        {formHeader}
        <View
          style={
            inline
              ? showingConfirmation
                ? [
                    styles.savedCard,
                    savedAppearance && {
                      backgroundColor: savedAppearance.surface,
                    },
                  ]
                : styles.inlineForm
              : styles.panel
          }
        >
          {planOrigin && onReturnToPlan && (
            <View style={styles.planOrigin} testID="emotion-plan-origin">
              <View style={styles.planOriginEyebrowRow}>
                {inline && (
                  <AppIcon name="clipboard" size={14} color={dc.tealDeep} />
                )}
                <Text
                  style={inline ? styles.planOriginEyebrow : styles.supporting}
                >
                  Đang ghi nhận cho hoạt động trong kế hoạch
                </Text>
              </View>
              <Text
                style={inline ? styles.planOriginTitle : styles.sectionTitle}
              >
                {planOrigin.title}
              </Text>
              <Text
                accessibilityLiveRegion="polite"
                style={inline ? styles.planOriginNote : styles.supporting}
              >
                {saveMutation.isSuccess &&
                saveMutation.variables?.scope === scope
                  ? 'Đã lưu ghi nhận cảm xúc. Quay lại để kiểm tra hoạt động trong kế hoạch.'
                  : 'Lưu cảm xúc xong, bạn có thể quay lại để kiểm tra hoạt động.'}
              </Text>
              {planOrigin.occurrence.localDate !== localDate && (
                <Text style={styles.supporting}>
                  Ngày của hoạt động vừa mở đã qua. Ghi nhận đã lưu được giữ
                  nguyên; quay lại để kiểm tra đúng hoạt động này.
                </Text>
              )}
              {current && current.timezone !== planOrigin.timezone && (
                <Text style={styles.supporting}>
                  Ghi nhận hôm nay dùng múi giờ khác với hoạt động này. Bạn vẫn
                  có thể xem và sửa cảm xúc; việc hoàn thành sẽ được kiểm tra
                  riêng khi quay lại.
                </Text>
              )}
              {inline ? (
                <Pressable
                  hitSlop={{ top: 2, bottom: 2 }}
                  accessibilityRole="button"
                  accessibilityLabel="Quay lại hoạt động"
                  accessibilityState={{ disabled: saveMutation.isPending }}
                  disabled={saveMutation.isPending}
                  testID="emotion-return-to-plan"
                  onPress={onReturnToPlan}
                  style={({ pressed }) => [
                    styles.planReturn,
                    pressed && styles.pressed,
                  ]}
                >
                  <AppIcon name="back" size={14} color={dc.tealDeep} />
                  <Text style={styles.planReturnLabel}>Quay lại hoạt động</Text>
                </Pressable>
              ) : (
                <PrimaryButton
                  label="Quay lại hoạt động"
                  testID="emotion-return-to-plan"
                  disabled={saveMutation.isPending}
                  onPress={onReturnToPlan}
                />
              )}
            </View>
          )}
          {!inline && (
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Cảm xúc hôm nay
            </Text>
          )}
          {todayQuery.isPending ? (
            <View accessibilityLiveRegion="polite" style={styles.loadingRow}>
              <ActivityIndicator
                accessibilityLabel="Đang tải ghi nhận hôm nay"
                color={colors.tealDeep}
              />
              <Text style={styles.supporting}>Đang tải ghi nhận hôm nay…</Text>
            </View>
          ) : todayQuery.isError && todayQuery.data === undefined ? (
            <View>
              <StateMessage tone="error">
                {queryErrorMessage(todayQuery.error)}
              </StateMessage>
              <PrimaryButton
                label="Thử tải lại"
                onPress={() => void todayQuery.refetch()}
              />
            </View>
          ) : showingConfirmation && current ? (
            <View style={inline ? styles.savedContent : undefined}>
              <View style={styles.savedCopy}>
                <Text
                  accessibilityRole="header"
                  style={
                    inline
                      ? (savedAppearance?.title ?? styles.sectionTitle)
                      : styles.sectionTitle
                  }
                >
                  Đã ghi nhận: {emotionPresentation[current.emotion].label}
                </Text>
                <Text
                  style={
                    inline
                      ? (savedAppearance?.supporting ?? styles.supporting)
                      : styles.supporting
                  }
                >
                  Cảm ơn bạn đã dành chút thời gian cho mình.
                </Text>
              </View>
              <PrimaryButton
                label="Viết thêm vào nhật ký"
                tone={inline ? 'dashboard' : 'default'}
                labelStyle={inline ? styles.journalLabel : undefined}
                onPress={() => router.push('/(user)/journal')}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Chỉnh sửa ghi nhận"
                style={({ pressed }) => [
                  inline ? styles.savedEdit : styles.backButton,
                  pressed && styles.pressed,
                ]}
                onPress={() => setShowSaved(false)}
              >
                <Text
                  style={
                    inline
                      ? (savedAppearance?.action ?? styles.backLabel)
                      : styles.backLabel
                  }
                >
                  Chỉnh sửa ghi nhận
                </Text>
              </Pressable>
              {inline && (
                <View style={styles.savedStamp}>
                  {savedTime ? (
                    <MaterialCommunityIcons
                      accessibilityElementsHidden
                      color={String(stampStyle.color)}
                      importantForAccessibility="no-hide-descendants"
                      name="check"
                      size={14}
                    />
                  ) : null}
                  <Text
                    accessibilityLiveRegion="polite"
                    style={savedAppearance?.supporting ?? styles.missingNote}
                  >
                    {savedTime
                      ? 'Đã cập nhật lúc ' + savedTime
                      : notice?.tone === 'success'
                        ? notice.message
                        : null}
                  </Text>
                </View>
              )}
            </View>
          ) : (
            <>
              <Text style={styles.supporting}>
                {current
                  ? 'Bạn có thể điều chỉnh lựa chọn đã lưu trong hôm nay.'
                  : 'Hôm nay bạn chưa ghi nhận cảm xúc.'}
              </Text>
              {!inline && (
                <View accessibilityRole="radiogroup" style={styles.choiceGrid}>
                  {emotionOptions.map((item) => {
                    const selected = draft.emotion === item.value
                    return (
                      <PressableScale
                        key={item.value}
                        accessibilityLabel={item.label}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selected }}
                        disabled={saveMutation.isPending}
                        onPress={() => {
                          setDraft((value) => ({
                            ...value,
                            emotion: item.value,
                          }))
                          setNotice(null)
                        }}
                        style={[
                          styles.choice,
                          selected && {
                            backgroundColor: item.background,
                            borderColor: colors.tealDeep,
                          },
                        ]}
                      >
                        <MoodIcon
                          emotion={item.value}
                          size={36}
                          active={selected}
                        />
                        <Text
                          numberOfLines={2}
                          style={[
                            styles.choiceLabel,
                            selected && styles.choiceLabelSelected,
                          ]}
                        >
                          {item.label}
                        </Text>
                      </PressableScale>
                    )
                  })}
                </View>
              )}

              {draft.emotion ? (
                <>
                  <View style={styles.intensityHeader}>
                    <Text style={styles.fieldLabel}>Mức độ cảm nhận</Text>
                    {inline && draft.intensity !== null && (
                      <Text style={styles.intensityBadge}>
                        Mức {draft.intensity} ·{' '}
                        {intensityLabels[draft.intensity - 1]}
                      </Text>
                    )}
                  </View>
                  <Text
                    style={inline ? styles.intensityHint : styles.supporting}
                  >
                    1 là nhẹ, 5 là mạnh — không phải điểm sức khỏe.
                  </Text>
                  <View
                    accessibilityRole="radiogroup"
                    style={styles.intensityRow}
                  >
                    {[1, 2, 3, 4, 5].map((intensity) => {
                      const selected = draft.intensity === intensity
                      return (
                        <Pressable
                          key={intensity}
                          accessibilityLabel={`Mức cảm nhận ${intensity}`}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: selected }}
                          disabled={saveMutation.isPending}
                          onPress={() => {
                            setDraft((value) => ({ ...value, intensity }))
                            setNotice(null)
                          }}
                          style={({ pressed }) => [
                            styles.intensity,
                            selected && styles.intensitySelected,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.intensityLabel,
                              selected && styles.intensityLabelSelected,
                            ]}
                          >
                            {intensity}
                          </Text>
                        </Pressable>
                      )
                    })}
                  </View>
                  {inline && (
                    <View style={[styles.intensityHeader, styles.groupGap]}>
                      <Text style={styles.fieldLabel}>Bối cảnh liên quan</Text>
                      <Text style={styles.intensityHint}>Chọn tối đa 3</Text>
                    </View>
                  )}
                  <View style={inline ? styles.checkInActions : undefined}>
                    {inline &&
                      !contextExpanded &&
                      influenceFactors
                        .filter(
                          (factor) =>
                            ['work', 'family', 'sleep'].includes(
                              factor.value,
                            ) || draft.factors.includes(factor.value),
                        )
                        .map(quickFactor)}
                    <Pressable
                      hitSlop={{ top: 2, bottom: 2 }}
                      accessibilityLabel="Thêm bối cảnh riêng tư (không bắt buộc)"
                      accessibilityRole="button"
                      accessibilityState={{ expanded: contextExpanded }}
                      onPress={() => setContextExpanded((value) => !value)}
                      style={({ pressed }) => [
                        styles.contextToggle,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.contextToggleLabel}>
                        {inline
                          ? contextExpanded
                            ? 'Thu gọn bối cảnh'
                            : '+ Khác'
                          : 'Thêm bối cảnh riêng tư (không bắt buộc)'}
                      </Text>
                      {!inline && (
                        <Text
                          accessible={false}
                          style={styles.contextToggleIcon}
                        >
                          {contextExpanded ? '−' : '+'}
                        </Text>
                      )}
                    </Pressable>
                  </View>
                  {contextExpanded && (
                    <View style={styles.contextBody}>
                      <Text style={styles.contextPrivacy}>
                        Chỉ lưu khi bạn chọn “Lưu ghi nhận”. Nội dung này giúp
                        bạn xem lại và không tự động gửi cho AI, kế hoạch hỗ trợ
                        hay phân tích.
                      </Text>
                      <Text style={styles.fieldLabel}>
                        Điều gì có thể ảnh hưởng đến cảm xúc này?
                      </Text>
                      <Text style={styles.supporting}>
                        Có thể chọn tối đa 3 mục.
                      </Text>
                      <View style={styles.factorGrid}>
                        {influenceFactors.map((factor) => {
                          const selected = draft.factors.includes(factor.value)
                          const disabled =
                            saveMutation.isPending ||
                            (!selected && draft.factors.length >= 3)
                          return (
                            <Pressable
                              hitSlop={{ top: 2, bottom: 2 }}
                              key={factor.value}
                              accessibilityRole="checkbox"
                              accessibilityState={{
                                checked: selected,
                                disabled,
                              }}
                              disabled={disabled}
                              onPress={() =>
                                setDraft((currentDraft) => ({
                                  ...currentDraft,
                                  factors: selected
                                    ? currentDraft.factors.filter(
                                        (value) => value !== factor.value,
                                      )
                                    : influenceFactors
                                        .filter(
                                          ({ value }) =>
                                            currentDraft.factors.includes(
                                              value,
                                            ) || value === factor.value,
                                        )
                                        .map(({ value }) => value),
                                }))
                              }
                              style={({ pressed }) => [
                                styles.factorChip,
                                selected && styles.factorSelected,
                                disabled && styles.factorDisabled,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.factorLabel,
                                  selected && styles.factorLabelSelected,
                                ]}
                              >
                                {factor.label}
                              </Text>
                            </Pressable>
                          )
                        })}
                      </View>
                      <Text style={styles.fieldLabel}>
                        Ghi chú riêng (không bắt buộc)
                      </Text>
                      <TextInput
                        accessibilityLabel="Ghi chú riêng (không bắt buộc)"
                        editable={!saveMutation.isPending}
                        maxLength={500}
                        multiline
                        onChangeText={(note) =>
                          setDraft((currentDraft) => ({
                            ...currentDraft,
                            note,
                          }))
                        }
                        placeholder="Bạn có thể để trống"
                        style={styles.noteInput}
                        textAlignVertical="top"
                        value={draft.note}
                      />
                      <Text style={styles.noteCount}>
                        {draft.note.length}/500
                      </Text>
                    </View>
                  )}
                </>
              ) : null}
              {(!inline || draft.emotion) && saveButton}
            </>
          )}
        </View>
      </View>

      {notice &&
        !(inline && showingConfirmation && notice.tone === 'success') && (
          <StateMessage tone={notice.tone}>{notice.message}</StateMessage>
        )}

      {beforeProgress}
      {!inline && (
        <PressableScale
          accessibilityRole="link"
          onPress={() => router.push('/(user)/look-back')}
          style={styles.lookBackLink}
        >
          <Text style={styles.lookBackLabel}>
            Xem lại các ngày trước trong Nhìn lại
          </Text>
          <AppIcon name="chevron" size={16} color={colors.tealDeep} />
        </PressableScale>
      )}
      <Text style={styles.disclaimer}>
        Đây là dữ liệu tự ghi nhận, không phải chẩn đoán, điểm sức khỏe hay đánh
        giá mức độ hồi phục.
      </Text>
    </>
  )
  return inline ? (
    // Mầm explains the saved check-in on Home (reviewed copy, the same for every emotion); never mid-edit or from a plan.
    <MamCard
      target={
        showingConfirmation && !planOrigin && !saveMutation.isPending
          ? { kind: 'home.emotion' }
          : null
      }
      style={styles.inlineLayout}
    >
      {content}
    </MamCard>
  ) : (
    <Screen>{content}</Screen>
  )
}

const baseStyles = StyleSheet.create({
  planOrigin: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.control,
    padding: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  planOriginEyebrowRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  planOriginEyebrow: {
    color: dc.tealDeep,
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  planOriginTitle: {
    color: dc.ink,
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
  },
  planOriginNote: {
    color: dc.inkSoft,
    fontSize: 13,
    lineHeight: 19,
  },
  planReturn: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: dc.surface,
    borderColor: 'rgba(23, 74, 50, 0.18)',
    borderRadius: radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    marginTop: spacing.xs,
    minHeight: 40,
    paddingHorizontal: spacing.lg,
  },
  planReturnLabel: {
    color: dc.tealDeep,
    fontSize: 14,
    fontWeight: '600',
  },
  groupGap: { marginTop: spacing.sm },
  backButton: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    minHeight: 44,
    marginBottom: spacing.lg,
    paddingRight: spacing.lg,
  },
  backLabel: {
    color: colors.tealDeep,
    fontSize: typography.body,
    fontWeight: '700',
  },
  title: {
    color: colors.ink,
    fontSize: typography.heading,
    fontWeight: '700',
    lineHeight: typography.headingLineHeight,
    marginBottom: spacing.sm,
  },
  description: {
    color: colors.inkSoft,
    fontSize: typography.body,
    lineHeight: typography.bodyLineHeight,
    marginBottom: spacing.xl,
  },
  panel: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.panel,
    borderWidth: 1,
    gap: spacing.md,
    marginBottom: spacing.xl,
    padding: spacing.lg,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: '700',
  },
  supporting: {
    color: colors.inkSoft,
    fontSize: typography.body,
    lineHeight: typography.bodyLineHeight,
  },
  loadingRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
  },
  // 3 + 2 wrap: five tiles in one row leave about 46dp for a label at 360dp, so "Rất không tốt" took three lines.
  choiceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    justifyContent: 'center',
  },
  choice: {
    alignItems: 'center',
    backgroundColor: colors.surfaceSoft,
    borderColor: 'transparent',
    borderRadius: radii.control,
    borderWidth: 2,
    gap: spacing.sm,
    minHeight: 108,
    minWidth: 0,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
    paddingTop: spacing.md,
    width: '31%',
  },
  choiceLabel: {
    color: colors.ink,
    fontSize: 14,
    lineHeight: 18,
    textAlign: 'center',
  },
  choiceLabelSelected: { fontWeight: '700' },
  fieldLabel: {
    color: colors.ink,
    fontSize: typography.body,
    fontWeight: '700',
    marginTop: spacing.sm,
  },
  intensityRow: { flexDirection: 'row', gap: spacing.sm },
  intensity: {
    alignItems: 'center',
    backgroundColor: colors.surfaceSoft,
    borderColor: 'transparent',
    borderRadius: radii.control,
    borderWidth: 2,
    justifyContent: 'center',
    minHeight: 48,
    minWidth: 48,
  },
  intensitySelected: {
    backgroundColor: colors.tealDeep,
    borderColor: colors.tealDeep,
  },
  intensityLabel: {
    color: colors.ink,
    fontSize: typography.body,
    fontWeight: '700',
  },
  intensityLabelSelected: { color: colors.white },
  contextToggle: {
    alignItems: 'center',
    borderTopColor: colors.line,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 48,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
  },
  contextToggleLabel: {
    color: colors.tealDeep,
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  contextToggleIcon: {
    color: colors.tealDeep,
    fontSize: 22,
    fontWeight: '700',
    marginLeft: spacing.md,
  },
  contextBody: { gap: spacing.md },
  contextPrivacy: {
    color: colors.inkSoft,
    fontSize: 14,
    lineHeight: 21,
  },
  factorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  factorChip: {
    alignItems: 'center',
    backgroundColor: colors.surfaceSoft,
    borderColor: colors.line,
    borderRadius: radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: spacing.lg,
  },
  factorSelected: {
    backgroundColor: colors.tealPale,
    borderColor: colors.tealDeep,
  },
  factorDisabled: { opacity: 0.5 },
  factorLabel: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  factorLabelSelected: { color: colors.tealDeep },
  noteInput: {
    borderColor: colors.line,
    borderRadius: radii.control,
    borderWidth: 1,
    color: colors.ink,
    fontSize: typography.body,
    minHeight: 96,
    padding: spacing.md,
  },
  noteCount: {
    alignSelf: 'flex-end',
    color: colors.inkSoft,
    fontSize: 12,
  },
  message: {
    color: colors.inkSoft,
    fontSize: typography.body,
    lineHeight: typography.bodyLineHeight,
    marginBottom: spacing.lg,
  },
  errorText: { color: '#B3402F' },
  successText: { color: colors.tealDeep },
  missingNote: {
    color: colors.inkSoft,
    fontSize: 14,
    lineHeight: 20,
  },
  inlineLayout: { gap: spacing.lg },
  formShell: {
    backgroundColor: colors.surface,
    borderRadius: radii.shell,
    borderWidth: 1,
    borderColor: '#E3F2E9',
    padding: spacing.lg,
    gap: spacing.lg,
  },
  intensityHint: { color: '#64776C', fontSize: 12, lineHeight: 18 },
  savedCard: {
    padding: spacing.lg,
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.panel,
  },
  savedContent: { gap: spacing.sm },
  savedStamp: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs },
  savedCopy: { gap: spacing.xs },
  savedEdit: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  journalLabel: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  inlineForm: {
    gap: spacing.sm,
    backgroundColor: '#F2FAF5',
    borderRadius: radii.panel,
    borderWidth: 1,
    borderColor: '#E2F3E8',
    padding: spacing.lg,
  },
  intensityHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.xs,
  },
  intensityBadge: {
    color: '#174A32',
    backgroundColor: '#CDEFE0',
    borderRadius: radii.pill,
    overflow: 'hidden',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    fontSize: 11,
  },
  checkInActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  inlineSave: { minWidth: 62 },
  saveLabel: { fontSize: 14 },
  lookBackLink: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    minHeight: 48,
  },
  lookBackLabel: {
    color: colors.tealDeep,
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  disclaimer: {
    color: colors.inkSoft,
    fontSize: 14,
    lineHeight: 20,
  },
  pressed: { opacity: 0.65 },
})

// Inline (home dashboard) variant: one flat form under the mood picker, text and
// accents taken from the web dashboard tokens (--color-text, --color-text-muted,
// --color-primary-dark, --color-primary-soft) so both clients read the same.
const chipBorder = 'rgba(26, 28, 30, 0.12)'
const compactStyles = StyleSheet.create({
  ...baseStyles,
  formShell: { ...baseStyles.formShell, borderColor: dc.line },
  inlineForm: {
    gap: spacing.md,
    borderTopColor: dc.line,
    borderTopWidth: 1,
    paddingTop: spacing.lg,
  },
  planOrigin: {
    backgroundColor: dc.tealPale,
    borderRadius: 14,
    gap: 6,
    padding: spacing.md,
    marginBottom: spacing.xs,
  },
  savedCard: {
    ...baseStyles.savedCard,
    backgroundColor: dc.surfaceSoft,
  },
  sectionTitle: { ...baseStyles.sectionTitle, color: dc.ink, fontSize: 15 },
  supporting: {
    ...baseStyles.supporting,
    color: dc.inkSoft,
    fontSize: 13,
    lineHeight: 19,
  },
  fieldLabel: {
    ...baseStyles.fieldLabel,
    color: dc.ink,
    fontSize: 14,
    fontWeight: '600',
    marginTop: 0,
  },
  intensityHint: { color: dc.inkSoft, fontSize: 12, lineHeight: 17 },
  intensityBadge: {
    ...baseStyles.intensityBadge,
    color: dc.tealDeep,
    backgroundColor: dc.tealPale,
    fontSize: 12,
    fontWeight: '600',
    paddingVertical: 2,
  },
  intensityRow: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    backgroundColor: dc.surfaceSoft,
    borderRadius: 14,
  },
  intensity: {
    ...baseStyles.intensity,
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    borderWidth: 0,
    borderRadius: 10,
  },
  intensitySelected: {
    backgroundColor: dc.tealDeep,
    borderColor: dc.tealDeep,
  },
  intensityLabel: {
    ...baseStyles.intensityLabel,
    color: dc.ink,
    fontSize: 15,
    fontWeight: '600',
  },
  checkInActions: { ...baseStyles.checkInActions, gap: spacing.sm },
  contextToggle: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(23, 74, 50, 0.35)',
    backgroundColor: dc.surface,
  },
  contextToggleLabel: {
    color: dc.tealDeep,
    fontSize: 13,
    fontWeight: '600',
  },
  contextPrivacy: {
    ...baseStyles.contextPrivacy,
    color: dc.inkSoft,
    fontSize: 12,
    lineHeight: 18,
  },
  factorChip: {
    ...baseStyles.factorChip,
    flexDirection: 'row',
    gap: 6,
    minHeight: 40,
    backgroundColor: dc.surface,
    borderColor: chipBorder,
    paddingHorizontal: 14,
  },
  factorSelected: { backgroundColor: dc.tealDeep, borderColor: dc.tealDeep },
  factorLabel: { color: dc.ink, fontSize: 13, fontWeight: '600' },
  factorLabelSelected: { color: colors.white },
  noteInput: {
    ...baseStyles.noteInput,
    borderColor: chipBorder,
    color: dc.ink,
    fontSize: 14,
  },
  noteCount: { ...baseStyles.noteCount, color: dc.inkSoft },
  saveLabel: { fontSize: 15, fontWeight: '600' },
  missingNote: {
    ...baseStyles.missingNote,
    color: dc.inkSoft,
    fontSize: 12,
    lineHeight: 18,
  },
  disclaimer: {
    ...baseStyles.disclaimer,
    color: dc.inkSoft,
    fontSize: 12,
    lineHeight: 18,
  },
})
