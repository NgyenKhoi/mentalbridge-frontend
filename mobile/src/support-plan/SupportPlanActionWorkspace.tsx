import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { randomUUID } from 'expo-crypto'
import { router, useFocusEffect } from 'expo-router'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
} from 'react'
import {
  ActivityIndicator,
  AccessibilityInfo,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { Pressable } from '@/mam/Pressable'
import type { ScrollView } from 'react-native'

import { ApiError, isAccessLost } from '@/api/api-error'
import {
  runWithAccessLossClear,
  withAccessLossClear,
} from '@/query/access-loss'
import { useSession } from '@/auth/session-context'
import { PrimaryButton } from '@/components/PrimaryButton'
import { AppIcon } from '@/components/AppIcon'
import { Screen } from '@/components/Screen'
import type { EmotionApi } from '@/emotion/emotion-api'
import { dispatchMamEvent } from '@/mam/core/mam-events'
import { dispatchMamGuide } from '@/mam/core/mam-guide'
import { dispatchMamMoment } from '@/mam/core/mam-moments'
import { useSupportPlanAssist } from '@/mam/assist/use-plan-assist'
import { MamCard } from '@/mam/MamCard'
import { useMamPageTarget } from '@/mam/use-mam-target'
import { dispatchMamSaved } from '@/mam/mam-saved'
import { colors, radii, spacing, typography } from '@/theme/tokens'
import { useDashboardFonts } from '@/theme/useDashboardFonts'
import { SupportPlanCompanion } from '@/support-plan-companion/SupportPlanCompanion'

import {
  addPlanDays,
  emotionReconciliationMessage,
  localPlanDate,
  occurrenceWindow,
  type EmotionPlanOrigin,
  type OriginInput,
} from './emotion-plan-context'
import {
  noHomePlanOrigin,
  resolveNativeHomePlanOrigin,
  type HomePlanOriginInput,
} from './home-plan-context'
import type { SupportPlanApi } from './support-plan-api'
import type { SupportPlanActionApi } from './support-plan-action-api'
import type {
  ActionOccurrence,
  CanonicalSupportPlan,
  EmotionReconciliation,
  JournalReconciliation,
  NativeReplacementReview,
} from './support-plan-action-contract'
import { PlanPreferenceRefresh } from './PlanPreferenceRefresh'
import { SupportPlanPersonalizationCard } from './SupportPlanPersonalizationCard'
import { SupportPlanScheduleEditor } from './SupportPlanScheduleEditor'
import { SupportPlanScreen } from './SupportPlanScreen'
import {
  selectTodayFocus,
  supportPlanStartAnswer,
  supportPlanTabAnswer,
  useMamActionExplain,
} from './mam-support-plan'
import { AdaptiveReviewPanel } from './AdaptiveReviewPanel'
import { ActivityFeedback } from './ActivityFeedback'
import { PlanActivityHistory } from './PlanActivityHistory'
import {
  planDayLabel,
  readPlanCycle,
  SupportPlanHeader,
  type PlanTab,
} from './SupportPlanHeader'
import {
  isSupportedJournalAction,
  journalReconciliationMessage,
  noJournalOrigin,
  type JournalOriginInput,
  type JournalPlanOrigin,
} from './journal-plan-context'

const statusLabels: Record<CanonicalSupportPlan['status'], string> = {
  DRAFT: 'Bản đề xuất',
  ACTIVE: 'Đang thực hiện',
  PAUSED: 'Đang tạm dừng',
  COMPLETED: 'Đã kết thúc',
  SUPERSEDED: 'Đã được thay thế',
  DISCARDED: 'Đã bỏ',
}
const planBackground = '#f5f9f6'
const occurrenceLabels: Record<ActionOccurrence['displayState'], string> = {
  SCHEDULED: 'Chưa ghi nhận hoàn thành',
  OVERDUE: 'Chưa ghi nhận hoàn thành',
  COMPLETED: 'Đã ghi nhận hoàn thành',
  SKIPPED: 'Đã bỏ qua',
  CANCELLED: 'Đã hủy theo trạng thái kế hoạch',
}
const optionalPlan = async (
  request: Promise<CanonicalSupportPlan>,
  missingCode:
    'SUPPORT_PLAN_CURRENT_NOT_FOUND' | 'SUPPORT_PLAN_DRAFT_NOT_FOUND',
) => {
  try {
    return await request
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.status === 404 &&
      error.code === missingCode
    )
      return null
    throw error
  }
}

function useSupportPlanHistory(
  api: SupportPlanActionApi,
  subject: string | undefined,
  enabled: boolean,
) {
  return useInfiniteQuery({
    queryKey: ['support-plan-v3', subject, 'history-pages'],
    enabled,
    retry: false,
    initialPageParam: undefined as string | undefined,
    queryFn: (context) =>
      runWithAccessLossClear(context, () => api.getHistory(context.pageParam)),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  })
}
function message(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401)
      return 'Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.'
    if (
      error.code === 'EMOTION_CHECK_IN_EVIDENCE_UNAVAILABLE' ||
      error.code === 'JOURNAL_ENTRY_EVIDENCE_UNAVAILABLE'
    )
      return 'Chưa thể kiểm tra ghi nhận. Trạng thái trước đó vẫn được giữ. Bạn có thể thử lại.'
    if (error.code === 'EMOTION_CHECK_IN_EVIDENCE_MISMATCH')
      return 'Ghi nhận không cùng ngày, múi giờ hoặc được lưu trước khi kế hoạch bắt đầu. Hoạt động vẫn chưa nhận thêm cập nhật.'
    if (
      error.code === 'JOURNAL_ENTRY_EVIDENCE_MISMATCH' ||
      error.code === 'COMPLETION_EVIDENCE_ALREADY_USED'
    )
      return 'Bài nhật ký chưa phù hợp với lần viết này hoặc đã được ghi nhận cho hoạt động khác. Ngày tạo bài mới phải phù hợp với hoạt động; sửa ngày hay nội dung bài cũ không tạo một lần viết mới.'
    if (error.code === 'EMOTION_CHECK_IN_NOT_DUE')
      return 'Chưa đến ngày của hoạt động này. Bạn có thể quay lại đúng ngày để ghi nhận.'
    if (error.status === 409 || error.status === 412)
      return 'Kế hoạch hoặc hoạt động đã thay đổi. Tải lại để kiểm tra trước khi thử lại; dữ liệu đã lưu vẫn được giữ.'
  }
  return 'Chưa thể thực hiện thao tác này. Dữ liệu đã lưu vẫn được giữ để thử lại.'
}
const activityTypes: Record<
  ActionOccurrence['actionType'],
  { label: string; icon: string }
> = {
  RESOURCE: { label: 'Tài nguyên', icon: '▤' },
  JOURNAL: { label: 'Nhật ký', icon: '✎' },
  EMOTION_CHECK_IN: { label: 'Ghi nhận cảm xúc', icon: '☼' },
  ROUTINE_SELF_MANAGEMENT: { label: 'Hoạt động nhỏ', icon: '♧' },
  PROFESSIONAL_SUPPORT: { label: 'Hỗ trợ chuyên gia', icon: '+' },
  REASSESSMENT_SCREENING: { label: 'Đánh giá lại', icon: '▣' },
  SELF_REPORT_REVIEW: { label: 'Xem lại ghi nhận', icon: '✓' },
}

function Secondary({
  label,
  accessibilityLabel,
  onPress,
  disabled = false,
  compact = false,
}: {
  label: string
  accessibilityLabel?: string
  onPress: () => void
  disabled?: boolean
  compact?: boolean
}) {
  if (compact)
    return (
      <ActivityButton
        compact
        outline
        label={label}
        accessibilityLabel={accessibilityLabel ?? label}
        onPress={onPress}
        disabled={disabled}
      />
    )
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.secondary,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={styles.secondaryText}>{label}</Text>
    </Pressable>
  )
}

function ActivityButton({
  compact = false,
  outline = false,
  ...props
}: ComponentProps<typeof PrimaryButton> & {
  compact?: boolean
  outline?: boolean
}) {
  if (!compact) return <PrimaryButton {...props} />
  const light = outline || props.tone === 'light'
  const label =
    props.label === 'Đã làm xong'
      ? '✓ Đã xong'
      : props.label === 'Bỏ qua'
        ? 'Bỏ qua'
        : props.label.startsWith('Ghi nhận cảm xúc:')
          ? 'Ghi nhận ngay'
          : props.label
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      accessibilityState={{ disabled: Boolean(props.disabled) }}
      disabled={props.disabled}
      onPress={props.onPress}
      testID={props.testID}
      style={({ pressed }) => [
        styles.compactButton,
        light ? styles.compactButtonLight : styles.compactButtonDark,
        props.label === 'Bỏ qua' && styles.compactButtonQuiet,
        props.disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.compactButtonLabel,
          light && styles.compactButtonLightLabel,
        ]}
      >
        {props.leadingIcon ? props.leadingIcon + '  ' : ''}
        {label}
      </Text>
    </Pressable>
  )
}

type Props = Readonly<{
  api: SupportPlanActionApi
  legacyApi: SupportPlanApi
  emotionApi: Pick<EmotionApi, 'getProgress'>
  origin: OriginInput
  homeOrigin?: HomePlanOriginInput
  journalOrigin?: JournalOriginInput
  proposalId?: string
  openReview?: boolean
  now?: () => Date
}>

/** Dispatches by the owner representation; existing resource plans keep their legacy UI. */
export function SupportPlanActionWorkspace({
  api,
  legacyApi,
  emotionApi,
  origin,
  homeOrigin = noHomePlanOrigin,
  journalOrigin = noJournalOrigin,
  proposalId,
  openReview = false,
  now = () => new Date(),
}: Props) {
  const { session, signOut } = useSession()
  const subject = session?.subject
  const fontsLoaded = useDashboardFonts()
  const current = useQuery({
    queryKey: ['support-plan-v3', subject, 'current'],
    enabled: Boolean(subject),
    retry: false,
    refetchOnMount: 'always',
    queryFn: withAccessLossClear(() =>
      optionalPlan(api.getCurrent(), 'SUPPORT_PLAN_CURRENT_NOT_FOUND'),
    ),
  })
  const draft = useQuery({
    queryKey: ['support-plan-v3', subject, 'draft'],
    enabled: Boolean(subject),
    retry: false,
    refetchOnMount: 'always',
    queryFn: withAccessLossClear(() =>
      optionalPlan(api.getDraft(), 'SUPPORT_PLAN_DRAFT_NOT_FOUND'),
    ),
  })
  const terminalHistory = useSupportPlanHistory(
    api,
    subject,
    Boolean(
      subject &&
      current.isSuccess &&
      draft.isSuccess &&
      !current.data &&
      !draft.data,
    ),
  )
  const refresh = async () => {
    const [a, b] = await Promise.all([
      current.refetch({ cancelRefetch: false }),
      draft.refetch({ cancelRefetch: false }),
    ])
    if (a.isError || b.isError) throw new Error('Current plan unavailable')
  }
  const [lastAccessError, setLastAccessError] = useState<Error | null>(null)
  const accessError =
    current.isSuccess && draft.isSuccess
      ? null
      : ([current.error, draft.error].find(isAccessLost) ?? lastAccessError)
  if (accessError !== lastAccessError) setLastAccessError(accessError)

  if (!subject || current.isPending || draft.isPending)
    return (
      <Screen layout="dashboard" backgroundColor={planBackground}>
        <SupportPlanHeader fontsLoaded={fontsLoaded} />
        {subject ? (
          <ActivityIndicator
            accessibilityLabel="Đang tải kế hoạch hỗ trợ"
            color={colors.tealDeep}
          />
        ) : (
          <PrimaryButton label="Đăng nhập lại" onPress={() => void signOut()} />
        )}
      </Screen>
    )
  const loadError = current.isError || draft.isError
  if (accessError || (current.data === undefined && draft.data === undefined))
    return (
      <Screen layout="dashboard" backgroundColor={planBackground}>
        <SupportPlanHeader fontsLoaded={fontsLoaded} />
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          Chưa thể tải kế hoạch hỗ trợ. Không có kế hoạch nào bị thay đổi.
        </Text>
        <PrimaryButton
          label="Thử tải lại"
          onPress={() => void refresh().catch(() => undefined)}
        />
      </Screen>
    )
  const needsHistory = current.data === null && draft.data === null
  const native =
    (loadError && !current.data && !draft.data) ||
    current.data?.representationMode === 'NATIVE_V3' ||
    draft.data?.representationMode === 'NATIVE_V3' ||
    (needsHistory &&
      terminalHistory.data?.pages[0]?.items[0]?.representationMode !==
        'V2_RESOURCE_ADAPTER')
  if (!native)
    return (
      <SupportPlanScreen
        api={legacyApi}
        {...(loadError ? { retryWorkspaceAuthority: refresh } : {})}
        homeOrigin={homeOrigin}
        {...(proposalId ? { proposalId } : {})}
        nativeProposalEntry={
          <NativeProposalEntry
            api={api}
            disabled={loadError}
            current={current.data ?? null}
            draft={draft.data ?? null}
            onChanged={refresh}
          />
        }
      />
    )
  return (
    <NativeSupportPlanScreen
      key={subject}
      loadError={loadError}
      api={api}
      legacyApi={legacyApi}
      emotionApi={emotionApi}
      current={current.data ?? null}
      draft={draft.data ?? null}
      onChanged={refresh}
      requireHistory={needsHistory}
      openReview={openReview}
      origin={origin}
      homeOrigin={homeOrigin}
      journalOrigin={journalOrigin}
      now={now}
    />
  )
}

export function NativeProposalEntry({
  api,
  current,
  draft,
  onChanged,
  disabled = false,
}: Readonly<{
  api: SupportPlanActionApi
  current: CanonicalSupportPlan | null
  draft: CanonicalSupportPlan | null
  onChanged: () => Promise<void>
  disabled?: boolean
}>) {
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState('')
  const key = useRef<{ evaluation: string; key: string } | null>(null)
  const [screeningRequired, setScreeningRequired] = useState(false)
  const running = useRef(false)
  const propose = async () => {
    if (running.current || draft || disabled) return
    running.current = true
    setBusy(true)
    setNotice('')
    setScreeningRequired(false)
    let phase = 'screening'
    try {
      const evaluation = await api.getProposalEvaluationId(
        current ? 'REASSESSMENT' : 'INITIAL_CHECK',
      )
      if (key.current?.evaluation !== evaluation)
        key.current = {
          evaluation,
          key: randomUUID(),
        }
      phase = 'proposal'
      await api.propose(evaluation, key.current.key)
      phase = 'refresh'
      await onChanged()
      key.current = null
    } catch (error) {
      if (__DEV__)
        console.warn('[SupportPlan proposal]', {
          phase,
          code: error instanceof ApiError ? error.code : 'INVALID_RESPONSE',
          status: error instanceof ApiError ? error.status : undefined,
        })
      if (
        error instanceof ApiError &&
        ['INITIAL_CHECK_INCOMPLETE', 'REASSESSMENT_INCOMPLETE'].includes(
          error.code,
        )
      ) {
        setScreeningRequired(true)
        setNotice(
          current
            ? 'Bạn cần hoàn thành lượt đánh giá lại PHQ-9 và GAD-7 trước khi tạo phương án mới. Kế hoạch hiện tại và lựa chọn đã lưu vẫn được giữ nguyên.'
            : 'Bạn cần hoàn thành lượt sàng lọc PHQ-9 và GAD-7 trước khi tạo phương án. Các lựa chọn đã lưu vẫn được giữ nguyên.',
        )
      } else if (
        phase === 'proposal' &&
        error instanceof ApiError &&
        error.code === 'RESOURCE_VERSION_STALE'
      ) {
        setNotice(
          'Danh sách tài nguyên cần cập nhật trước khi tạo phương án. Kết quả sàng lọc của bạn đã hoàn tất và vẫn được lưu; hãy thử lại sau.',
        )
      } else if (
        phase === 'proposal' &&
        error instanceof ApiError &&
        (error.status ?? 0) >= 500
      ) {
        setNotice(
          'Chưa thể tạo phương án lúc này. Kết quả sàng lọc và lựa chọn của bạn vẫn được lưu; hãy thử lại.',
        )
      } else {
        setNotice(message(error))
      }
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        Xem phương án theo lựa chọn của bạn
      </Text>
      <Text style={styles.body}>
        Lưu cách bạn muốn thực hành ở trên, rồi xem các hoạt động và lịch đề
        xuất trước khi quyết định bắt đầu.
        {current ? ' Kế hoạch hiện tại vẫn được giữ nguyên.' : ''}
      </Text>
      {draft ? (
        <Text style={styles.body}>
          Bạn đang có một bản đề xuất. Hãy xem lại hoặc bỏ bản đó trước khi tạo
          phương án khác.
        </Text>
      ) : (
        <PrimaryButton
          label={busy ? 'Đang tạo phương án…' : 'Tạo phương án để xem lại'}
          disabled={busy || disabled}
          onPress={() => void propose()}
        />
      )}
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {notice}
        </Text>
      ) : null}
      {screeningRequired && (
        <Secondary
          label={current ? 'Tiếp tục đánh giá lại' : 'Tiếp tục bài sàng lọc'}
          onPress={() =>
            router.push(current ? '/(user)/reassessment' : '/(user)/assessment')
          }
        />
      )}
    </View>
  )
}

type NativeProps = Readonly<{
  api: SupportPlanActionApi
  legacyApi: SupportPlanApi
  emotionApi: Pick<EmotionApi, 'getProgress'>
  current: CanonicalSupportPlan | null
  draft: CanonicalSupportPlan | null
  requireHistory?: boolean
  loadError?: boolean
  openReview?: boolean
  onChanged: () => Promise<void>
  origin: OriginInput
  homeOrigin?: HomePlanOriginInput
  journalOrigin?: JournalOriginInput
  now: () => Date
}>

export function NativeSupportPlanScreen({
  api,
  legacyApi,
  emotionApi,
  current,
  draft,
  onChanged,
  requireHistory = false,
  loadError = false,
  openReview = false,
  origin,
  homeOrigin = noHomePlanOrigin,
  journalOrigin = noJournalOrigin,
  now,
}: NativeProps) {
  const { session } = useSession()
  const subject = session?.subject
  const queryClient = useQueryClient()
  const [notice, setNotice] = useState(''),
    [mutating, setBusy] = useState(false),
    [dirty, setDirty] = useState(false)
  const busy = mutating || loadError
  const [confirmation, setConfirmation] = useState<
    'PAUSED' | 'COMPLETED' | 'DISCARDED' | null
  >(null)
  const [review, setReview] = useState<NativeReplacementReview | null>(null)
  const key = useRef<{ signature: string; key: string } | null>(null),
    running = useRef(false)
  const scrollRef = useRef<ScrollView>(null)
  const contentRef = useRef<View>(null)
  const reviewTrigger = useRef<(() => void) | null>(null)
  const fontsLoaded = useDashboardFonts()
  const hasOrigin = [origin, homeOrigin, journalOrigin].some(
    (entry) => entry.state !== 'none',
  )
  const [selectedTab, setSelectedTab] = useState<PlanTab>()
  const tab =
    selectedTab ??
    (openReview
      ? 'adjust'
      : current || hasOrigin || requireHistory
        ? 'today'
        : 'adjust')
  const [showAllEarlier, setShowAllEarlier] = useState(false)
  const [showEmotionHistory, setShowEmotionHistory] = useState<boolean>()
  const selectTab = (next: PlanTab) => {
    setSelectedTab(next)
    scrollRef.current?.scrollTo({ y: 0, animated: false })
  }
  useFocusEffect(
    useCallback(() => {
      if (openReview) {
        setSelectedTab('adjust')
        reviewTrigger.current?.()
      } else if (hasOrigin) setSelectedTab('today')
    }, [hasOrigin, openReview]),
  )
  const focusReturnedActivity = useCallback((target: View, heading: Text) => {
    if (!contentRef.current) return
    target.measureLayout(contentRef.current, (_x, y) => {
      scrollRef.current?.scrollTo({
        y: Math.max(0, y + spacing.sm),
        animated: false,
      })
      // RN Web has no native accessibility-event bridge; native follows the
      // existing ChatScreen focus pattern without changing the app shell.
      AccessibilityInfo.sendAccessibilityEvent?.(heading, 'focus')
    })
  }, [])
  const plan = current ?? draft
  const cycle = readPlanCycle(plan?.cycle)
  const reviewDue =
    current?.status === 'ACTIVE' && cycle?.state === 'REVIEW_DUE'
  const timezone =
    cycle?.timezone ??
    current?.focuses
      .flatMap((x) => x.actions)
      .flatMap((x) => x.schedules)
      .find((x) => x.status === 'ACTIVE')?.timezone ??
    'Asia/Ho_Chi_Minh'
  const localToday = localPlanDate(now(), timezone)
  const cycleEnd = addPlanDays(localToday, 7)
  const oldestAllowed = addPlanDays(cycleEnd, -30)
  const cycleStart = cycle?.startedOn
  const defaultWindow =
    cycleStart && cycleStart <= localToday
      ? {
          from: cycleStart > oldestAllowed ? cycleStart : oldestAllowed,
          through: cycleEnd,
        }
      : occurrenceWindow(now(), timezone)
  const window =
    tab !== 'progress' && journalOrigin.state === 'valid'
      ? {
          from: journalOrigin.value.localDate,
          through: journalOrigin.value.localDate,
        }
      : tab !== 'progress' && homeOrigin.state === 'valid'
        ? {
            from: homeOrigin.value.localDate,
            through: homeOrigin.value.localDate,
          }
        : defaultWindow
  const occurrences = useQuery({
    queryKey: [
      'support-plan-v3',
      subject,
      'occurrences',
      current?.supportPlanId,
      window.from,
      window.through,
    ],
    enabled: Boolean(subject && current),
    retry: false,
    refetchOnMount: 'always',
    queryFn: withAccessLossClear(() =>
      api.getOccurrences(window.from, window.through),
    ),
  })
  const history = useSupportPlanHistory(
    api,
    subject,
    Boolean(subject && !requireHistory),
  )
  const historyReady = !requireHistory || history.data !== undefined
  const historyItems = history.data?.pages.flatMap((page) => page.items) ?? []
  const progress = useQuery({
    queryKey: ['emotion-check-in', subject, 'progress', timezone],
    enabled: Boolean(subject),
    retry: false,
    queryFn: withAccessLossClear(() => emotionApi.getProgress(timezone)),
  })
  const { refetch: refreshOccurrences } = occurrences
  const { refetch: refreshEmotionProgress } = progress
  const hasCurrentPlan = Boolean(subject && current)
  useFocusEffect(
    useCallback(() => {
      if (hasCurrentPlan) void refreshOccurrences({ cancelRefetch: false })
      if (subject) void refreshEmotionProgress({ cancelRefetch: false })
    }, [hasCurrentPlan, subject, refreshOccurrences, refreshEmotionProgress]),
  )
  const actions = current?.focuses.flatMap((x) => x.actions) ?? []
  const matching =
    occurrences.data?.supportPlanId === current?.supportPlanId &&
    occurrences.data?.supportPlanStatus === current?.status &&
    occurrences.data?.representationMode === 'NATIVE_V3'
  const items = matching
    ? (occurrences.data?.occurrences.filter(
        (item) =>
          !item.hidden &&
          actions.some(
            (action) =>
              action.actionId === item.actionId &&
              action.actionType === item.actionType,
          ),
      ) ?? [])
    : []
  const homeReturned =
    homeOrigin.state === 'valid'
      ? resolveNativeHomePlanOrigin(
          current,
          occurrences.data && { ...occurrences.data, occurrences: items },
          homeOrigin.value,
        )
      : null
  const returned =
    journalOrigin.state === 'valid'
      ? items.find(
          (x) =>
            x.occurrenceId === journalOrigin.value.occurrenceId &&
            x.actionId === journalOrigin.value.actionId &&
            x.localDate === journalOrigin.value.localDate &&
            x.actionType === 'JOURNAL',
        )
      : homeReturned
        ? homeReturned
        : origin.state === 'valid'
          ? items.find(
              (x) =>
                x.occurrenceId === origin.value.occurrenceId &&
                x.actionId === origin.value.actionId &&
                x.actionType === 'EMOTION_CHECK_IN',
            )
          : undefined
  const ordered = returned
    ? [
        returned,
        ...items.filter((x) => x.occurrenceId !== returned.occurrenceId),
      ]
    : items
  const earlier = ordered
    .filter(
      (item) =>
        item.occurrenceId !== returned?.occurrenceId &&
        item.localDate < localToday &&
        item.state === 'SCHEDULED' &&
        actions.some(
          (action) =>
            action.actionId === item.actionId && action.status === 'ACTIVE',
        ) &&
        ['RESOURCE', 'ROUTINE_SELF_MANAGEMENT', 'JOURNAL'].includes(
          item.actionType,
        ),
    )
    .sort((a, b) => Date.parse(b.scheduledAt) - Date.parse(a.scheduledAt))
  const earlierIds = new Set(earlier.map((item) => item.occurrenceId))
  const pastEmotions = ordered
    .filter(
      (item) =>
        item.actionType === 'EMOTION_CHECK_IN' &&
        item.localDate < localToday &&
        item.state !== 'CANCELLED',
    )
    .sort((a, b) => b.localDate.localeCompare(a.localDate))
  const pastEmotionIds = new Set(pastEmotions.map((item) => item.occurrenceId))
  const emotionHistoryOpen =
    showEmotionHistory ??
    Boolean(returned && pastEmotionIds.has(returned.occurrenceId))
  const todayItems = ordered.filter(
    (item) =>
      !pastEmotionIds.has(item.occurrenceId) &&
      (item.occurrenceId === returned?.occurrenceId ||
        item.localDate === localToday),
  )
  const todayIds = new Set(todayItems.map((item) => item.occurrenceId))
  const otherItems = ordered.filter(
    (item) =>
      !todayIds.has(item.occurrenceId) &&
      !earlierIds.has(item.occurrenceId) &&
      !pastEmotionIds.has(item.occurrenceId),
  )
  const getKey = (signature: string) => {
    if (key.current?.signature !== signature)
      key.current = { signature, key: randomUUID() }
    return key.current.key
  }
  const run = async (operation: () => Promise<unknown>, success: string) => {
    if (loadError || running.current || dirty) return
    running.current = true
    setBusy(true)
    setNotice('')
    try {
      await operation()
      await onChanged()
      await Promise.all([occurrences.refetch(), history.refetch()])
      key.current = null
      setReview(null)
      setConfirmation(null)
      setNotice(success)
    } catch (error) {
      setNotice(message(error))
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  const loadReview = async () => {
    if (loadError || !current || !draft || running.current || dirty) return
    running.current = true
    setBusy(true)
    setNotice('')
    try {
      const summary = await api.getReassessmentSummary()
      const result = await api.reviewReplacement(
        draft.supportPlanId,
        draft.version,
        {
          currentSupportPlanId: current.supportPlanId,
          currentVersion: current.version,
          reassessmentSummaryId: summary.summaryId,
        },
      )
      setReview(result)
    } catch (error) {
      setNotice(message(error))
      setReview(null)
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  const reviewMatches = Boolean(
    review &&
    current &&
    draft &&
    review.currentPlan.supportPlanId === current.supportPlanId &&
    review.currentPlan.version === current.version &&
    review.proposedPlan.supportPlanId === draft.supportPlanId &&
    review.proposedPlan.version === draft.version,
  )
  // Completing `id` leaves nothing open today, and something was done (web dayDoneWith).
  const dayDoneAfter = (id: string) => {
    const rows = todayItems
      .filter((row) => row.state !== 'CANCELLED')
      .map((row) =>
        row.occurrenceId === id ? { ...row, state: 'COMPLETED' } : row,
      )
    return (
      rows.some((row) => row.state === 'COMPLETED') &&
      rows.every((row) => row.state !== 'SCHEDULED')
    )
  }
  // Mầm assist (Plus+): the shortest open activity of today; "đã xong" is written only after the user confirms in her
  // bubble (the same call as "Đã làm xong"; a stale version reaches Mầm, which reloads the day).
  useSupportPlanAssist({
    plan: current ?? undefined,
    occurrences: items,
    ready: matching && occurrences.isSuccess,
    today: localToday,
    complete: async ({ occurrence }) => {
      const result = await api.changeOccurrenceState(
        occurrence.occurrenceId,
        occurrence.version,
        'COMPLETED',
      )
      if (result.occurrenceId !== occurrence.occurrenceId)
        throw new Error('Wrong activity')
      await Promise.all([
        queryClient.invalidateQueries(
          {
            queryKey: [
              'support-plan-v3',
              subject,
              'occurrences',
              current?.supportPlanId,
            ],
          },
          { throwOnError: true },
        ),
        queryClient.invalidateQueries({
          queryKey: ['home-next-step', subject],
        }),
      ])
      dispatchMamSaved()
      dispatchMamEvent({
        type: 'support-done',
        ...(dayDoneAfter(occurrence.occurrenceId) ? { dayDone: true } : {}),
      })
    },
    reload: () => occurrences.refetch(),
  })
  // Mầm (MB-772): "Mầm giải thích" on the page is reviewed copy about the tab; "Nên bắt đầu từ đâu?" names the focus
  // of today. Only a held activity card's Care explanation reaches a model.
  const mamExplain = useMamActionExplain(api)
  const todayFocus = current
    ? selectTodayFocus(current, items, localToday, reviewDue)
    : null
  const focusOccurrenceId =
    todayFocus?.kind === 'OCCURRENCE'
      ? todayFocus.occurrence.occurrenceId
      : null
  const occurrencesState = occurrences.isError
    ? 'failed'
    : matching && occurrences.isSuccess
      ? 'ready'
      : 'loading'
  useMamPageTarget(
    current ? { kind: 'support-plan.page' } : null,
    async (intent, { isRegistered }) =>
      intent === 'EXPLAIN'
        ? supportPlanTabAnswer(tab)
        : todayFocus
          ? supportPlanStartAnswer(
              todayFocus,
              tab,
              isRegistered,
              occurrencesState,
            )
          : null,
    // The page answer is about this tab and this focus; either change retires it.
    `${tab}:${focusOccurrenceId ?? todayFocus?.kind ?? ''}`,
  )
  const renderActivity = (
    item: ActionOccurrence,
    historyOnly = false,
    mam: 'focus' | 'action' | null = null,
  ) => {
    const action = actions.find((entry) => entry.actionId === item.actionId)
    if (!current || !action) return null
    const isReturned = returned?.occurrenceId === item.occurrenceId
    // The focus of today (Today tab) and the plan's activities (Plan tab) explain themselves through Care.
    const mamKind = !['RESOURCE', 'JOURNAL', 'EMOTION_CHECK_IN'].includes(
      action.actionType,
    )
      ? null
      : mam === 'focus' &&
          tab === 'today' &&
          item.occurrenceId === focusOccurrenceId
        ? ('support-plan.focus' as const)
        : mam === 'action' && tab === 'plan'
          ? ('support-plan.action' as const)
          : null
    const surface = mamKind === 'support-plan.focus' ? 'TODAY' : 'PLAN'
    return (
      <MamCard
        key={`${item.occurrenceId}:${item.version}`}
        target={
          mamKind
            ? {
                kind: mamKind,
                context: {
                  supportPlanId: current.supportPlanId,
                  actionId: action.actionId,
                },
              }
            : null
        }
        resolver={async (intent, { signal }) =>
          intent === 'EXPLAIN'
            ? mamExplain(
                current.supportPlanId,
                action.actionId,
                surface,
                signal,
              )
            : null
        }
      >
        <NativeActivity
          api={api}
          occurrence={item}
          plan={current}
          title={action.presentation.title}
          summary={action.presentation.summary ?? action.rationale}
          purposeCode={action.purposeCode}
          actionActive={action.status === 'ACTIVE'}
          source={action.source}
          compact={tab === 'today' && item.localDate === localToday}
          dayDoneAfter={dayDoneAfter}
          pastEmotion={historyOnly}
          emotionRecordedDate={
            progress.data?.currentEmotion
              ? progress.data.asOfLocalDate
              : undefined
          }
          emotionSnapshotAt={progress.dataUpdatedAt}
          autoCheckEmotion={
            (tab === 'today' || (historyOnly && tab === 'plan')) &&
            !occurrences.isFetching &&
            !occurrences.isError &&
            !progress.isFetching &&
            !progress.isError
          }
          fontsLoaded={fontsLoaded}
          journalEligible={
            isSupportedJournalAction(action) &&
            action.schedules.some(
              (schedule) =>
                schedule.scheduleId === item.scheduleId &&
                schedule.version === item.scheduleVersion,
            ) &&
            (item.state === 'COMPLETED' ||
              (action.status === 'ACTIVE' &&
                Boolean(action.activatedAt) &&
                Boolean(current.activatedAt) &&
                action.actionVersion === item.actionVersion))
          }
          returnSource={
            !isReturned
              ? null
              : homeReturned?.occurrenceId === item.occurrenceId
                ? 'home'
                : journalOrigin.state === 'valid'
                  ? 'journal'
                  : 'emotion'
          }
          journalOrigin={
            journalOrigin.state === 'valid' && isReturned
              ? journalOrigin.value
              : undefined
          }
          navigationBlocked={dirty || busy}
          onReturnLayout={focusReturnedActivity}
          onRefresh={async () => {
            await Promise.all([
              queryClient.invalidateQueries(
                {
                  queryKey: [
                    'support-plan-v3',
                    subject,
                    'occurrences',
                    current.supportPlanId,
                  ],
                },
                { throwOnError: true },
              ),
              queryClient.invalidateQueries({
                queryKey: ['home-next-step', subject],
              }),
            ])
          }}
          now={now}
        />
      </MamCard>
    )
  }
  return (
    <Screen
      layout="dashboard"
      backgroundColor={planBackground}
      scrollRef={scrollRef}
      contentRef={contentRef}
    >
      <SupportPlanHeader
        compact={tab === 'today' && current?.representationMode === 'NATIVE_V3'}
        cycle={cycle}
        status={plan ? statusLabels[plan.status] : undefined}
        tab={tab}
        onTab={selectTab}
        fontsLoaded={fontsLoaded}
      />
      {!historyReady && (
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            Lịch sử kế hoạch
          </Text>
          {history.isFetching ? (
            <ActivityIndicator
              accessibilityLabel="Đang xác định lịch sử kế hoạch"
              color={colors.tealDeep}
            />
          ) : (
            <>
              <Text accessibilityLiveRegion="polite" style={styles.body}>
                Chưa thể tải lịch sử kế hoạch. Hãy thử lại để xem các kế hoạch
                đã lưu.
              </Text>
              <Secondary
                label="Thử tải lại lịch sử"
                onPress={() => void history.refetch()}
              />
            </>
          )}
        </View>
      )}
      {loadError && (
        <View style={styles.panel}>
          <Text accessibilityRole="alert" style={styles.body}>
            Chưa cập nhật được kế hoạch hỗ trợ.
          </Text>
          <PrimaryButton
            label="Thử tải lại"
            onPress={() => void onChanged().catch(() => undefined)}
          />
        </View>
      )}
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {notice}
        </Text>
      ) : null}
      {plan?.safety.guidanceCode === 'REVIEW_SAFETY_GUIDANCE' ? (
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            Khi cần thêm hỗ trợ
          </Text>
          <Text style={styles.body}>{plan.safety.guidance}</Text>
        </View>
      ) : null}
      <View style={tab !== 'plan' && styles.hidden}>
        {plan && subject ? (
          <SupportPlanCompanion
            api={api}
            subject={subject}
            plan={plan}
            occurrences={ordered}
            now={now}
            {...(returned
              ? { preferredOccurrenceId: returned.occurrenceId }
              : {})}
            interrupted={busy || dirty || confirmation !== null}
          />
        ) : null}
        {current ? (
          <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Kế hoạch hiện tại
            </Text>
            <Text style={styles.state}>{statusLabels[current.status]}</Text>
            {current.representationMode === 'V2_RESOURCE_ADAPTER' ? (
              <Text style={styles.body}>
                Các nội dung đã chọn vẫn được giữ nguyên trong khi bạn xem
                phương án mới.
              </Text>
            ) : null}
            {current.focuses.map((focus) => (
              <View key={focus.focusId} style={styles.section}>
                <Text style={styles.itemTitle}>{focus.title}</Text>
                {focus.rationale ? (
                  <Text style={styles.body}>{focus.rationale}</Text>
                ) : null}
                {focus.actions
                  .filter(
                    (x) =>
                      x.actionType === 'PROFESSIONAL_SUPPORT' &&
                      x.pathRole === 'PRIMARY',
                  )
                  .map((action) => (
                    <View key={action.actionId}>
                      <Text style={styles.itemTitle}>
                        {action.presentation.title}
                      </Text>
                      <Text style={styles.body}>
                        {action.presentation.summary}
                      </Text>
                      <PrimaryButton
                        label="Tìm chuyên gia"
                        onPress={() =>
                          router.push({
                            pathname: '/(user)/specialists',
                            params: { planActionId: action.actionId },
                          })
                        }
                      />
                    </View>
                  ))}
              </View>
            ))}
            {current.representationMode === 'NATIVE_V3' ? (
              <View style={styles.controls}>
                <Secondary
                  label={
                    current.status === 'PAUSED'
                      ? 'Tiếp tục kế hoạch'
                      : 'Tạm dừng kế hoạch'
                  }
                  disabled={busy || dirty}
                  onPress={() =>
                    current.status === 'PAUSED'
                      ? void run(
                          () =>
                            api.changeStatus(
                              current.supportPlanId,
                              current.version,
                              'ACTIVE',
                            ),
                          'Đã tiếp tục kế hoạch.',
                        )
                      : setConfirmation('PAUSED')
                  }
                />
                <Secondary
                  label="Kết thúc kế hoạch"
                  disabled={busy || dirty}
                  onPress={() => setConfirmation('COMPLETED')}
                />
              </View>
            ) : null}
          </View>
        ) : null}
        {otherItems.length ? (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Lịch hoạt động
            </Text>
            {otherItems.map((item) => renderActivity(item, false, 'action'))}
          </View>
        ) : null}
        {!current && historyReady && !loadError ? (
          <View style={styles.panel}>
            <Text style={styles.body}>
              {draft
                ? 'Bạn có một kế hoạch đề xuất để xem lại.'
                : 'Bạn chưa có kế hoạch đang thực hiện.'}
            </Text>
            <Secondary
              label="Mở phần điều chỉnh"
              onPress={() => selectTab('adjust')}
            />
          </View>
        ) : null}
      </View>
      <View style={tab !== 'today' && styles.hidden}>
        {reviewDue ? (
          <View style={styles.reviewCard}>
            <View style={styles.activityHeading}>
              <View style={styles.activityIcon}>
                <Text accessible={false} style={styles.iconInk}>
                  ▣
                </Text>
              </View>
              <View style={styles.flex}>
                <Text
                  accessibilityRole="header"
                  style={[styles.reviewTitle, fontsLoaded && styles.serif]}
                >
                  Đến lúc cùng xem lại kế hoạch
                </Text>
                <Text style={[styles.deck, fontsLoaded && styles.sans]}>
                  Cùng nhìn lại những gì bạn đã ghi nhận rồi chọn cách đi tiếp.
                </Text>
              </View>
            </View>
            <PrimaryButton
              disabled={busy || dirty || confirmation !== null}
              label="Xem lại kế hoạch →"
              accessibilityLabel="Xem lại kế hoạch"
              tone="darkPill"
              onPress={() => {
                selectTab('adjust')
                reviewTrigger.current?.()
              }}
            />
            <PrimaryButton
              label="Làm bài kiểm tra lại"
              disabled={busy || dirty || confirmation !== null}
              tone="light"
              onPress={() => router.push('/(user)/reassessment')}
            />
          </View>
        ) : null}
        {current?.representationMode === 'NATIVE_V3' ? (
          <View style={styles.section}>
            {todayItems.length > 0 ? (
              <View style={styles.todayHeading}>
                <View style={styles.flex}>
                  <Text
                    accessibilityRole="header"
                    style={[styles.todayTitle, fontsLoaded && styles.sans]}
                  >
                    Hôm nay của bạn
                  </Text>
                  <Text
                    style={[styles.todaySubtitle, fontsLoaded && styles.sans]}
                  >
                    {planDayLabel(localToday)} · Lắng nghe và bước từng bước nhỏ
                  </Text>
                </View>
                <Text style={styles.todayCount}>
                  {todayItems.length} hoạt động
                </Text>
              </View>
            ) : null}
            {origin.state === 'invalid' ||
            homeOrigin.state === 'invalid' ||
            journalOrigin.state === 'invalid' ||
            ((origin.state === 'valid' ||
              homeOrigin.state === 'valid' ||
              journalOrigin.state === 'valid') &&
              !occurrences.isPending &&
              !returned) ? (
              <>
                <Text accessibilityLiveRegion="polite" style={styles.body}>
                  Hoạt động đã thay đổi hoặc không còn trong kế hoạch hiện tại.
                  Các mục bên dưới vẫn giữ nguyên.
                </Text>
                <Secondary
                  label="Tải lại hoạt động"
                  onPress={() => void occurrences.refetch()}
                />
              </>
            ) : null}
            {occurrences.isPending ? (
              <ActivityIndicator
                accessibilityLabel="Đang tải hoạt động"
                color={colors.tealDeep}
              />
            ) : null}
            {occurrences.isError || (!matching && !occurrences.isPending) ? (
              <>
                <Text accessibilityLiveRegion="polite" style={styles.body}>
                  Chưa thể tải lịch hoạt động mới nhất. Không có hoạt động nào
                  bị thay đổi.
                </Text>
                <Secondary
                  label="Tải lại hoạt động"
                  onPress={() => void occurrences.refetch()}
                />
              </>
            ) : null}
            {matching &&
            !occurrences.isError &&
            todayItems.length === 0 &&
            !reviewDue ? (
              <Text style={styles.body}>
                Không có hoạt động nào được lên lịch hôm nay.
              </Text>
            ) : null}
            <View style={styles.todayTimeline}>
              {todayItems.map((item) => (
                <View key={item.occurrenceId} style={styles.timelineEntry}>
                  <View
                    style={[
                      styles.todayDot,
                      item.state === 'COMPLETED' && styles.todayDotDone,
                    ]}
                  />
                  {renderActivity(item, false, 'focus')}
                </View>
              ))}
            </View>
            {earlier.length > 0 ? (
              <View style={styles.earlier} testID="plan-carry-forward">
                <View style={styles.earlierHeading}>
                  <Text
                    accessibilityRole="header"
                    style={[styles.sectionTitle, fontsLoaded && styles.sans]}
                  >
                    Bạn có thể tiếp tục
                  </Text>
                  <Text style={styles.activityType}>
                    {earlier.length} hoạt động
                  </Text>
                </View>
                <Text style={styles.deck}>
                  Những hoạt động trước đây bạn vẫn có thể làm tiếp.
                </Text>
                <View style={styles.timeline}>
                  {(showAllEarlier ? earlier : earlier.slice(0, 3)).map(
                    (item) => (
                      <View
                        key={item.occurrenceId}
                        style={styles.timelineEntry}
                      >
                        <View style={styles.timelineDot} />
                        {renderActivity(item)}
                      </View>
                    ),
                  )}
                </View>
                {earlier.length > 3 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showAllEarlier }}
                    onPress={() => setShowAllEarlier((value) => !value)}
                    style={styles.earlierToggle}
                  >
                    <Text style={styles.deck}>
                      {showAllEarlier
                        ? 'Thu gọn hoạt động'
                        : `Xem thêm ${earlier.length - 3} hoạt động  ›`}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}
        {!current && historyReady && !loadError ? (
          <View style={styles.panel}>
            <Text style={styles.body}>
              {draft
                ? 'Bạn có một kế hoạch đề xuất để xem lại.'
                : 'Bạn chưa có kế hoạch đang thực hiện.'}
            </Text>
            <Secondary
              label="Mở phần điều chỉnh"
              onPress={() => selectTab('adjust')}
            />
          </View>
        ) : null}
      </View>
      {pastEmotions.length > 0 && (
        <View
          style={[
            styles.emotionHistory,
            tab !== 'today' && tab !== 'plan' && styles.hidden,
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Lịch sử check-in"
            accessibilityState={{ expanded: emotionHistoryOpen }}
            onPress={() => setShowEmotionHistory(!emotionHistoryOpen)}
            style={({ pressed }) => [
              styles.emotionHistoryToggle,
              pressed && styles.pressed,
            ]}
          >
            <AppIcon name="clock" size={20} />
            <Text
              style={[styles.emotionHistoryTitle, fontsLoaded && styles.sans]}
            >
              Lịch sử check-in
            </Text>
            <Text style={styles.activityType}>{pastEmotions.length} mục</Text>
            <Text accessible={false} style={styles.state}>
              {emotionHistoryOpen ? '−' : '+'}
            </Text>
          </Pressable>
          <View
            style={[
              styles.emotionHistoryContent,
              !emotionHistoryOpen && styles.hidden,
            ]}
          >
            <Text style={styles.deck}>
              Ngày đã qua không cần làm bù. Bạn có thể tiếp tục hôm nay.
            </Text>
            {pastEmotions.map((item) => renderActivity(item, true))}
          </View>
        </View>
      )}
      <View style={tab !== 'progress' && styles.hidden}>
        {tab === 'progress' &&
          current &&
          (matching ? (
            <>
              {occurrences.isError && (
                <Secondary
                  label="Chưa cập nhật được lịch hoạt động · Thử lại"
                  onPress={() => void occurrences.refetch()}
                />
              )}
              <PlanActivityHistory
                key={current.supportPlanId}
                plan={current}
                cycle={cycle}
                items={items}
                today={localToday}
                timezone={timezone}
                window={window}
              />
            </>
          ) : occurrences.isPending ? (
            <ActivityIndicator
              accessibilityLabel="Đang tải lịch sử hoạt động"
              color={colors.tealDeep}
            />
          ) : (
            <Secondary
              label="Chưa tải được lịch sử hoạt động · Thử lại"
              onPress={() => void occurrences.refetch()}
            />
          ))}
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            Nhịp ghi nhận cảm xúc
          </Text>
          {progress.isPending && (
            <ActivityIndicator
              accessibilityLabel="Đang tải nhịp ghi nhận cảm xúc"
              color={colors.tealDeep}
            />
          )}
          {progress.data?.windows.map((item) => (
            <Text key={item.days} style={styles.body}>
              {item.days} ngày gần đây · Đã ghi nhận {item.checkedInDays}/
              {item.days} ngày
            </Text>
          ))}
          {progress.isError ? (
            <Text style={styles.body}>
              Chưa tải được số ngày ghi nhận. Lịch hoạt động vẫn có thể sử dụng.
            </Text>
          ) : null}
          <Secondary
            label="Tải lại số ngày ghi nhận"
            onPress={() => void progress.refetch()}
          />
          <Secondary
            label="Xem lịch sử sàng lọc"
            onPress={() => router.push('/(user)/assessment')}
          />
          <Secondary
            label="Mở Thống kê & Phân tích"
            onPress={() => router.push('/(user)/analytics')}
          />
        </View>
        {historyReady ? (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Kế hoạch trước đây
            </Text>
            {history.isPending ? (
              <ActivityIndicator
                accessibilityLabel="Đang tải lịch sử kế hoạch"
                color={colors.tealDeep}
              />
            ) : null}
            {history.isError ? (
              <>
                <Text style={styles.body}>Chưa thể tải lịch sử kế hoạch.</Text>
                <Secondary
                  label="Tải lại lịch sử"
                  onPress={() => void history.refetch()}
                />
              </>
            ) : null}
            {historyItems.map((item) => (
              <View style={styles.historyRow} key={item.supportPlanId}>
                <Text style={styles.itemTitle}>
                  {statusLabels[item.status]}
                </Text>
                <Text style={styles.body}>
                  {new Intl.DateTimeFormat('vi-VN', {
                    dateStyle: 'medium',
                  }).format(new Date(item.updatedAt))}
                </Text>
                {item.focuses
                  .flatMap((focus) => focus.actions)
                  .map((action) => (
                    <Text key={action.actionId} style={styles.body}>
                      {action.presentation.title}
                    </Text>
                  ))}
              </View>
            ))}
            {history.isSuccess && historyItems.length === 0 ? (
              <Text style={styles.body}>
                Chưa có kế hoạch đã kết thúc hoặc được thay thế.
              </Text>
            ) : null}
            {history.hasNextPage ? (
              <Secondary
                label={
                  history.isFetchingNextPage
                    ? 'Đang tải lịch sử…'
                    : 'Xem thêm kế hoạch trước đây'
                }
                disabled={history.isFetchingNextPage}
                onPress={() => {
                  if (!history.isFetchingNextPage) void history.fetchNextPage()
                }}
              />
            ) : null}
          </View>
        ) : null}
      </View>
      <View style={tab !== 'adjust' && styles.hidden}>
        {current?.representationMode === 'NATIVE_V3' &&
        (current.status === 'ACTIVE' || current.status === 'PAUSED') ? (
          <AdaptiveReviewPanel
            key={`${current.supportPlanId}:${current.version}`}
            api={api}
            current={current}
            draft={draft}
            disabled={busy || dirty || confirmation !== null}
            onChanged={async () => {
              await onChanged()
              await Promise.all([occurrences.refetch(), history.refetch()])
            }}
            reviewTrigger={reviewTrigger}
            onReassessment={() => router.push('/(user)/reassessment')}
            onProfessionalSupport={() => router.push('/(user)/specialists')}
          />
        ) : null}
        {historyReady ? (
          <SupportPlanPersonalizationCard
            api={legacyApi}
            subject={subject ?? ''}
            {...(current?.status === 'ACTIVE' &&
            current.representationMode === 'NATIVE_V3' &&
            !loadError
              ? {
                  renderPreferenceRefresh: (revision: number) => (
                    <PlanPreferenceRefresh
                      key={`${current.supportPlanId}:${revision}`}
                      api={legacyApi}
                      subject={subject ?? ''}
                      supportPlanId={current.supportPlanId}
                      version={current.version}
                      revision={revision}
                      disabled={busy || dirty || confirmation !== null}
                      onReload={async () => {
                        await Promise.all([
                          onChanged(),
                          queryClient.invalidateQueries({
                            queryKey: [
                              'support-plan',
                              subject,
                              'personalization',
                            ],
                          }),
                        ])
                      }}
                      onApplied={async () => {
                        setNotice('Đã áp dụng tùy chọn mới cho kế hoạch.')
                        await Promise.all([
                          onChanged(),
                          queryClient.invalidateQueries({
                            queryKey: [
                              'support-plan',
                              subject,
                              'personalization',
                            ],
                          }),
                          queryClient.invalidateQueries({
                            queryKey: [
                              'support-plan-v3',
                              subject,
                              'occurrences',
                            ],
                          }),
                          queryClient.invalidateQueries({
                            queryKey: ['home-next-step', subject],
                          }),
                        ])
                      }}
                    />
                  ),
                }
              : {})}
            onReviewPlan={() => {
              selectTab('plan')
              setNotice(
                'Lựa chọn mới đã được lưu. Kế hoạch hiện tại vẫn giữ nguyên cho đến khi bạn xem lại phương án.',
              )
            }}
          />
        ) : null}
        {draft?.representationMode === 'NATIVE_V3' ? (
          <View style={[styles.panel, styles.draftPanel]}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Phương án để bạn xem lại
            </Text>
            <SupportPlanScheduleEditor
              plan={draft}
              disabled={busy}
              onDirtyChange={setDirty}
              onSave={async (actionId, request, idempotencyKey) => {
                await api.replaceSchedule(
                  draft.supportPlanId,
                  draft.version,
                  actionId,
                  request,
                  idempotencyKey,
                )
                await onChanged()
              }}
              onReload={async () => {
                await onChanged()
                return api.getDraft()
              }}
            />
            {dirty ? (
              <Text style={styles.body}>
                Lưu hoặc hoàn tác lịch đang chỉnh trước khi bắt đầu hay thay thế
                kế hoạch.
              </Text>
            ) : null}
            {!current ? (
              <PrimaryButton
                label={busy ? 'Đang bắt đầu…' : 'Bắt đầu kế hoạch'}
                tone="dashboard"
                testID="native-plan-activate"
                disabled={busy || dirty}
                onPress={() =>
                  void run(async () => {
                    const started = await api.activate(
                      draft.supportPlanId,
                      draft.version,
                      getKey(
                        `activate:${draft.supportPlanId}:${draft.version}`,
                      ),
                    )
                    // The first-run walk goes on from here (the guide's plan step).
                    dispatchMamGuide({ type: 'plan-created' })
                    return started
                  }, 'Kế hoạch hỗ trợ đã bắt đầu.')
                }
              />
            ) : (
              <>
                <Text style={styles.body}>
                  Kế hoạch hiện tại chưa thay đổi. Cần có đánh giá lại và xem so
                  sánh trước khi chọn phương án này.
                </Text>
                <PrimaryButton
                  label="Kiểm tra và so sánh phương án"
                  disabled={busy || dirty}
                  onPress={() => void loadReview()}
                />
                {reviewMatches && review ? (
                  <View style={styles.section}>
                    <Text style={styles.body}>
                      {review.outcome ===
                      'CURRENT_PLAN_VALID_NO_BETTER_ALTERNATIVE'
                        ? 'Kế hoạch hiện tại vẫn phù hợp; phương án này không có thay đổi đáng kể.'
                        : 'Phương án mới đã được kiểm tra. Bạn có thể giữ kế hoạch hiện tại hoặc chủ động thay thế; lịch sử cũ vẫn được lưu.'}
                    </Text>
                    {review.rationaleCodes.includes(
                      'PROPOSED_PLAN_ADMISSIBLE',
                    ) ? (
                      <PrimaryButton
                        label="Chọn phương án mới"
                        disabled={busy || dirty}
                        onPress={() =>
                          void run(
                            () =>
                              api.replace(
                                draft.supportPlanId,
                                draft.version,
                                {
                                  currentSupportPlanId: current.supportPlanId,
                                  currentVersion: current.version,
                                  reassessmentSummaryId:
                                    review.reassessmentSummary.summaryId,
                                },
                                getKey(
                                  `replace:${draft.supportPlanId}:${draft.version}:${current.version}`,
                                ),
                              ),
                            'Đã thay thế kế hoạch. Lịch sử trước đó vẫn được lưu.',
                          )
                        }
                      />
                    ) : null}
                  </View>
                ) : null}
              </>
            )}
            <Secondary
              label="Bỏ bản đề xuất"
              disabled={busy || dirty}
              onPress={() => setConfirmation('DISCARDED')}
            />
          </View>
        ) : null}
        {current?.representationMode === 'NATIVE_V3' && !draft ? (
          <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Điều chỉnh nhịp hoạt động
            </Text>
            <SupportPlanScheduleEditor
              plan={current}
              disabled={busy || current.status !== 'ACTIVE'}
              onDirtyChange={setDirty}
              onSave={async (actionId, request, idempotencyKey) => {
                await api.replaceSchedule(
                  current.supportPlanId,
                  current.version,
                  actionId,
                  request,
                  idempotencyKey,
                )
                await onChanged()
                await occurrences.refetch()
              }}
              onReload={async () => {
                await onChanged()
                return api.getCurrent()
              }}
            />
            {dirty ? (
              <Text style={styles.body}>
                Lưu hoặc hoàn tác lịch đang chỉnh trước khi thay đổi trạng thái
                kế hoạch.
              </Text>
            ) : null}
          </View>
        ) : null}
        {!draft && historyReady ? (
          <NativeProposalEntry
            api={api}
            current={current}
            draft={draft}
            onChanged={onChanged}
            disabled={busy || dirty}
          />
        ) : null}
      </View>
      {confirmation ? (
        <View style={styles.panel} accessibilityLiveRegion="polite">
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {confirmation === 'PAUSED'
              ? 'Tạm dừng kế hoạch?'
              : confirmation === 'COMPLETED'
                ? 'Kết thúc kế hoạch?'
                : 'Bỏ bản đề xuất?'}
          </Text>
          <Text style={styles.body}>
            {confirmation === 'PAUSED'
              ? 'Các hoạt động tương lai sẽ tạm dừng; lịch sử đã ghi nhận vẫn giữ nguyên.'
              : confirmation === 'COMPLETED'
                ? 'Kế hoạch được khép lại, không mang ý nghĩa bạn đã hồi phục. Lịch sử vẫn được lưu.'
                : 'Bản đề xuất này sẽ không còn để bạn bắt đầu. Kế hoạch hiện tại không thay đổi.'}
          </Text>
          <Secondary
            label="Giữ nguyên"
            disabled={busy}
            onPress={() => setConfirmation(null)}
          />
          <PrimaryButton
            label={
              busy
                ? 'Đang xử lý…'
                : confirmation === 'PAUSED'
                  ? 'Tạm dừng kế hoạch'
                  : confirmation === 'COMPLETED'
                    ? 'Kết thúc kế hoạch'
                    : 'Bỏ bản đề xuất'
            }
            disabled={busy || dirty}
            onPress={() => {
              const target = confirmation === 'DISCARDED' ? draft : current
              if (target)
                void run(
                  () =>
                    api.changeStatus(
                      target.supportPlanId,
                      target.version,
                      confirmation,
                      confirmation === 'COMPLETED'
                        ? 'USER_DECISION'
                        : undefined,
                    ),
                  'Đã cập nhật trạng thái kế hoạch.',
                )
            }}
          />
        </View>
      ) : null}
      {plan?.disclaimer ? (
        <View style={styles.disclaimerBox}>
          <Text accessible={false} style={styles.iconInk}>
            ◇
          </Text>
          <Text style={[styles.deck, styles.flex, fontsLoaded && styles.sans]}>
            {plan.disclaimer}
          </Text>
        </View>
      ) : null}
    </Screen>
  )
}

function NativeActivity({
  api,
  occurrence,
  plan,
  title,
  summary,
  purposeCode,
  actionActive,
  source,
  compact = false,
  pastEmotion = false,
  emotionRecordedDate,
  emotionSnapshotAt = 0,
  autoCheckEmotion = false,
  fontsLoaded,
  journalEligible,
  returnSource,
  journalOrigin,
  navigationBlocked,
  onReturnLayout,
  onRefresh,
  dayDoneAfter,
  now,
}: Readonly<{
  api: SupportPlanActionApi
  occurrence: ActionOccurrence
  plan: CanonicalSupportPlan
  title: string
  summary: string | null
  purposeCode: string
  actionActive: boolean
  source: CanonicalSupportPlan['focuses'][number]['actions'][number]['source']
  compact?: boolean
  pastEmotion?: boolean
  emotionRecordedDate?: string | undefined
  emotionSnapshotAt?: number
  autoCheckEmotion?: boolean
  fontsLoaded: boolean
  journalEligible: boolean
  returnSource: 'home' | 'journal' | 'emotion' | null
  journalOrigin?: JournalPlanOrigin | undefined
  navigationBlocked: boolean
  onReturnLayout: (target: View, heading: Text) => void
  onRefresh: () => Promise<void>
  /** True when completing this activity leaves nothing open in today's plan (Mầm then praises the day). */
  dayDoneAfter?: (occurrenceId: string) => boolean
  now: () => Date
}>) {
  const [result, setResult] = useState<
      EmotionReconciliation | JournalReconciliation | null
    >(null),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false)
  const running = useRef(false)
  // The latest day check, read when a result arrives (it changes with every refresh).
  const dayDone = useRef(dayDoneAfter)
  useEffect(() => {
    dayDone.current = dayDoneAfter
  })
  const activityRef = useRef<View>(null)
  const headingRef = useRef<Text>(null)
  const returnFocused = useRef(false)
  const autoCheckedSnapshot = useRef<string | null>(null)
  const returned = returnSource !== null
  const focusReturn = useCallback(() => {
    if (
      !returnFocused.current &&
      returned &&
      activityRef.current &&
      headingRef.current
    ) {
      onReturnLayout(activityRef.current, headingRef.current)
      returnFocused.current = true
    }
  }, [returned, onReturnLayout])
  useFocusEffect(
    useCallback(() => {
      returnFocused.current = false
      const frame = requestAnimationFrame(focusReturn)
      return () => cancelAnimationFrame(frame)
    }, [focusReturn]),
  )
  const emotion = occurrence.actionType === 'EMOTION_CHECK_IN'
  const journal = occurrence.actionType === 'JOURNAL'
  const completed =
    result?.occurrenceState === 'COMPLETED' || occurrence.state === 'COMPLETED'
  const eligible =
    (!journal || journalEligible) &&
    (plan.status === 'ACTIVE' || (journal && completed)) &&
    ['SCHEDULED', 'COMPLETED'].includes(occurrence.state)
  const acceptedJournalId =
    result?.completionEvidence?.kind === 'JOURNAL_ENTRY'
      ? result.completionEvidence.factId
      : occurrence.completionEvidence?.kind === 'JOURNAL_ENTRY'
        ? occurrence.completionEvidence.factId
        : undefined
  const candidate = acceptedJournalId ?? journalOrigin?.journalId
  const check = useCallback(async () => {
    if (running.current || !eligible || (journal && !candidate)) return
    running.current = true
    setBusy(true)
    setNotice('Đang kiểm tra ghi nhận…')
    try {
      const updated = journal
        ? await api.reconcileJournal(occurrence.occurrenceId, candidate!)
        : await api.reconcileEmotion(occurrence.occurrenceId)
      if (
        updated.occurrenceId !== occurrence.occurrenceId ||
        updated.actionId !== occurrence.actionId ||
        updated.localDate !== occurrence.localDate ||
        (journal &&
          (!('journalId' in updated) || updated.journalId !== candidate))
      )
        throw new Error('Origin mismatch')
      setResult(updated)
      // An activity its own feature confirmed (check-in, journal) is the guide's plan practice; the feature already
      // answered the save itself, so only a finished day gets Mầm's praise.
      if (
        updated.occurrenceState === 'COMPLETED' &&
        occurrence.state !== 'COMPLETED'
      ) {
        dispatchMamGuide({ type: 'plan-activity-done' })
        if (dayDone.current?.(occurrence.occurrenceId))
          dispatchMamEvent({ type: 'support-done', dayDone: true })
      }
      setNotice(
        (journal ? journalReconciliationMessage : emotionReconciliationMessage)(
          updated.sourceState,
          updated.occurrenceState === 'COMPLETED',
        ),
      )
      try {
        await onRefresh()
      } catch {
        setNotice(
          updated.occurrenceState === 'COMPLETED'
            ? 'Đã xác nhận hoàn thành. Chưa thể làm mới toàn bộ kế hoạch; bạn có thể tải lại để xem số liệu mới nhất.'
            : 'Đã kiểm tra ghi nhận. Chưa thể làm mới kế hoạch; bạn có thể tải lại để xem trạng thái mới nhất.',
        )
      }
    } catch (error) {
      setNotice(message(error))
    } finally {
      running.current = false
      setBusy(false)
    }
  }, [
    api,
    candidate,
    eligible,
    journal,
    occurrence.occurrenceId,
    occurrence.actionId,
    occurrence.localDate,
    occurrence.state,
    onRefresh,
  ])
  const change = async (state: 'SCHEDULED' | 'COMPLETED' | 'SKIPPED') => {
    if (
      running.current ||
      navigationBlocked ||
      !actionActive ||
      plan.status !== 'ACTIVE'
    )
      return
    running.current = true
    setBusy(true)
    try {
      await api.changeOccurrenceState(
        occurrence.occurrenceId,
        occurrence.version,
        state,
      )
      await onRefresh()
      // The backend confirmed the change; a failed or pending save never gets here.
      if (state === 'COMPLETED') {
        dispatchMamSaved()
        dispatchMamEvent({
          type: 'support-done',
          ...(dayDoneAfter?.(occurrence.occurrenceId) ? { dayDone: true } : {}),
        })
      }
      // A skip gets comfort, never "bạn đã bỏ lỡ": tomorrow 5 minutes is enough.
      if (state === 'SKIPPED')
        dispatchMamMoment({
          kind: 'plan-skipped',
          key: `skipped:${occurrence.occurrenceId}`,
          href: '/support-plan',
        })
      setNotice(
        state === 'COMPLETED'
          ? 'Đã ghi nhận hoạt động.'
          : state === 'SCHEDULED'
            ? 'Đã mở lại hoạt động.'
            : 'Đã bỏ qua hoạt động.',
      )
    } catch (error) {
      setNotice(message(error))
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  const schedule = plan.focuses
    .flatMap((x) => x.actions)
    .find((x) => x.actionId === occurrence.actionId)
    ?.schedules.find(
      (x) =>
        x.scheduleId === occurrence.scheduleId &&
        x.version === occurrence.scheduleVersion,
    )
  const today = schedule
    ? localPlanDate(now(), schedule.timezone) === occurrence.localDate
    : false
  const emotionSaved =
    emotion && today && emotionRecordedDate === occurrence.localDate
  useEffect(() => {
    if (
      !autoCheckEmotion ||
      (!emotionSaved && !pastEmotion) ||
      completed ||
      !eligible ||
      !actionActive ||
      navigationBlocked
    )
      return
    const snapshot = `${occurrence.occurrenceId}:${emotionSnapshotAt}`
    if (autoCheckedSnapshot.current === snapshot || running.current) return
    autoCheckedSnapshot.current = snapshot
    void check()
  }, [
    autoCheckEmotion,
    emotionSaved,
    pastEmotion,
    completed,
    eligible,
    actionActive,
    navigationBlocked,
    occurrence.occurrenceId,
    emotionSnapshotAt,
    check,
  ])
  const origin: EmotionPlanOrigin = {
    occurrenceId: occurrence.occurrenceId,
    actionId: occurrence.actionId,
  }
  const { label, icon } = purposeCode.includes('PSYCHOEDUCATION')
    ? { label: 'Kiến thức tâm lý', icon: '▤' }
    : purposeCode.includes('SLEEP')
      ? { label: 'Giấc ngủ & nghỉ ngơi', icon: '☾' }
      : purposeCode.includes('SUPPORT_ACTIVITY')
        ? activityTypes.ROUTINE_SELF_MANAGEMENT
        : activityTypes[occurrence.actionType]
  if (pastEmotion) {
    const unavailable = !busy && Boolean(notice) && !result
    const status = completed
      ? 'Đã ghi nhận hoàn thành'
      : busy
        ? 'Đang đối chiếu…'
        : unavailable
          ? 'Chưa thể kiểm tra ghi nhận'
          : result?.sourceState === 'MISSING'
            ? 'Chưa ghi nhận ngày này'
            : result?.sourceState === 'DELETED'
              ? 'Ghi nhận đã được xóa'
              : occurrence.state === 'SKIPPED'
                ? 'Đã bỏ qua'
                : 'Chưa ghi nhận hoàn thành'
    return (
      <View
        ref={activityRef}
        onLayout={focusReturn}
        style={styles.emotionHistoryRow}
        testID={`past-emotion-${occurrence.occurrenceId}`}
      >
        <View style={styles.flex}>
          <Text
            ref={headingRef}
            accessibilityRole="header"
            style={styles.emotionHistoryDate}
          >
            {planDayLabel(occurrence.localDate)}
          </Text>
          <Text accessibilityLiveRegion="polite" style={styles.deck}>
            {status}
          </Text>
        </View>
        {completed ? <AppIcon name="check" size={20} /> : null}
        {unavailable && eligible && actionActive && (
          <Secondary
            label="Thử lại"
            accessibilityLabel={`Thử kiểm tra check-in ${planDayLabel(occurrence.localDate)}`}
            disabled={navigationBlocked}
            onPress={() => void check()}
          />
        )}
      </View>
    )
  }
  return (
    <View
      ref={activityRef}
      onLayout={focusReturn}
      style={[styles.activityCard, compact && styles.compactCard]}
      testID={`plan-activity-${occurrence.occurrenceId}`}
    >
      {returned ? (
        <Text accessibilityLiveRegion="polite" style={styles.eyebrow}>
          {returnSource === 'home'
            ? 'Hoạt động bạn vừa mở từ Trang chủ'
            : returnSource === 'journal'
              ? 'Bạn vừa quay lại từ nhật ký'
              : 'Bạn vừa quay lại từ ghi nhận cảm xúc'}
        </Text>
      ) : null}
      <View style={styles.activityMeta}>
        <Text
          style={[
            styles.activityType,
            compact && styles.compactType,
            compact && emotion && styles.compactEmotionType,
          ]}
        >
          {label}
        </Text>
        {schedule?.estimatedDurationMinutes != null ? (
          <Text
            style={[styles.activityDate, compact && styles.compactDuration]}
          >
            ◷ {schedule.estimatedDurationMinutes} phút
          </Text>
        ) : null}
        {!compact && (
          <Text style={styles.activityDate}>
            {planDayLabel(occurrence.localDate)}
          </Text>
        )}
      </View>
      <View style={styles.activityHeading}>
        {!compact && (
          <View style={styles.activityIcon}>
            <Text accessible={false} style={styles.iconInk}>
              {icon}
            </Text>
          </View>
        )}
        <View style={styles.flex}>
          <Text
            ref={headingRef}
            accessible
            accessibilityRole="header"
            style={[
              styles.itemTitle,
              compact && styles.compactTitle,
              fontsLoaded && styles.sans,
            ]}
          >
            {title}
          </Text>
          {summary ? (
            <Text
              numberOfLines={compact && !emotion ? 3 : undefined}
              style={[
                styles.deck,
                compact && styles.compactSummary,
                fontsLoaded && styles.sans,
              ]}
            >
              {summary}
            </Text>
          ) : null}
          {completed ||
          emotion ||
          journal ||
          occurrence.state !== 'SCHEDULED' ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[
                styles.activityStatus,
                compact && styles.compactStatus,
                compact && completed && styles.compactStatusDone,
              ]}
            >
              {completed
                ? 'Đã ghi nhận hoàn thành'
                : emotionSaved && eligible
                  ? busy
                    ? 'Đã lưu cảm xúc · Đang đồng bộ kế hoạch'
                    : 'Đã lưu cảm xúc'
                  : occurrenceLabels[occurrence.displayState]}
            </Text>
          ) : null}
        </View>
        {compact && !emotion && (
          <View style={styles.compactArtwork}>
            <AppIcon name="book" size={23} />
          </View>
        )}
      </View>
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {notice}
        </Text>
      ) : null}
      {emotion ? (
        <>
          <View style={compact ? styles.compactEmotionActions : undefined}>
            {!completed && today && eligible ? (
              <Secondary
                compact={compact}
                label={
                  emotionSaved
                    ? 'Xem cảm xúc đã lưu'
                    : `Ghi nhận cảm xúc: ${title}`
                }
                disabled={busy}
                onPress={() =>
                  router.push({
                    pathname: '/(user)/user',
                    params: { ...origin, focus: 'emotion' },
                  })
                }
              />
            ) : null}
            {!today ? (
              <Text style={styles.body}>
                Ghi nhận cảm xúc mới chỉ được lưu cho hôm nay. Bạn vẫn có thể
                kiểm tra ghi nhận đã có của ngày này.
              </Text>
            ) : null}
            {(!emotionSaved || (!completed && notice && !busy)) && (
              <ActivityButton
                compact={compact}
                label={
                  busy
                    ? 'Đang kiểm tra ghi nhận…'
                    : emotionSaved && !completed
                      ? 'Thử đồng bộ lại'
                      : returned
                        ? 'Kiểm tra ghi nhận cho hoạt động vừa mở'
                        : 'Kiểm tra ghi nhận'
                }
                testID={`reconcile-${occurrence.occurrenceId}`}
                disabled={busy || !eligible}
                onPress={() => void check()}
              />
            )}
          </View>
          <Text style={[styles.deck, compact && styles.compactFootnote]}>
            {completed
              ? 'Hoạt động đã được xác nhận từ ghi nhận cảm xúc đã lưu.'
              : emotionSaved
                ? 'Cảm xúc đã được lưu. Kế hoạch tự cập nhật khi kiểm tra ghi nhận thành công.'
                : 'Sau khi bạn lưu cảm xúc hôm nay, kế hoạch sẽ tự kiểm tra và cập nhật hoạt động này.'}
          </Text>
        </>
      ) : journal ? (
        <>
          <Text style={styles.body}>
            Nội dung nhật ký vẫn riêng tư. Kế hoạch chỉ ghi nhận việc bạn đã lưu
            bài.
          </Text>
          {!journalEligible ? (
            <Text style={styles.body}>
              Hoạt động đã thay đổi hoặc chưa hỗ trợ mở nhật ký. Tải lại hoạt
              động để xem trạng thái mới nhất; bài viết đã lưu vẫn được giữ.
            </Text>
          ) : null}
          {candidate && !completed ? (
            <Text accessibilityLiveRegion="polite" style={styles.body}>
              Đã có bài nhật ký để kiểm tra. Việc lưu bài chưa tự hoàn thành
              hoạt động.
            </Text>
          ) : null}
          {!completed && today && eligible && !candidate ? (
            <ActivityButton
              compact={compact}
              testID={`journal-write-${occurrence.occurrenceId}`}
              label={`Viết nhật ký: ${title}`}
              disabled={busy || navigationBlocked}
              onPress={() =>
                router.push({
                  pathname: '/(user)/journal',
                  params: {
                    source: 'journal',
                    occurrenceId: occurrence.occurrenceId,
                    actionId: occurrence.actionId,
                    localDate: occurrence.localDate,
                  },
                })
              }
            />
          ) : null}
          {!today && !completed ? (
            <Text style={styles.body}>
              Bài mới chỉ được ghi nhận cho ngày tạo bài. Không thể viết bài mới
              để hoàn thành hoạt động ở ngày khác.
            </Text>
          ) : null}
          {candidate ? (
            <ActivityButton
              compact={compact}
              label={
                busy ? 'Đang kiểm tra ghi nhận…' : 'Kiểm tra ghi nhận nhật ký'
              }
              testID={`reconcile-journal-${occurrence.occurrenceId}`}
              disabled={busy || !eligible || navigationBlocked}
              onPress={() => void check()}
            />
          ) : null}
          {acceptedJournalId ? (
            <Secondary
              label="Xem nhật ký đã ghi nhận"
              disabled={busy || navigationBlocked}
              onPress={() =>
                router.push({
                  pathname: '/(user)/journal',
                  params: {
                    source: 'journal',
                    occurrenceId: occurrence.occurrenceId,
                    actionId: occurrence.actionId,
                    localDate: occurrence.localDate,
                    journalId: acceptedJournalId,
                  },
                })
              }
            />
          ) : null}
          {notice ? (
            <Secondary
              label="Tải lại hoạt động nhật ký"
              disabled={busy || navigationBlocked}
              onPress={() =>
                void onRefresh().catch(() =>
                  setNotice(
                    'Chưa tải lại được hoạt động. Bài nhật ký đã lưu và ghi nhận trước đó vẫn được giữ.',
                  ),
                )
              }
            />
          ) : null}
          {plan.status === 'ACTIVE' &&
          journalEligible &&
          occurrence.state === 'SCHEDULED' &&
          !completed ? (
            <Secondary
              label="Bỏ qua lần viết này"
              disabled={busy || navigationBlocked}
              onPress={() => void change('SKIPPED')}
            />
          ) : null}
        </>
      ) : (
        <View
          style={[styles.activityActions, compact && styles.compactActions]}
        >
          {occurrence.actionType === 'RESOURCE' && source ? (
            <ActivityButton
              compact={compact}
              label="Mở nội dung"
              accessibilityLabel={`Mở ${title}`}
              leadingIcon="▷"
              tone="darkPill"
              labelStyle={styles.activityActionText}
              disabled={navigationBlocked}
              onPress={() =>
                router.push({
                  pathname: '/(user)/resources/[resourceId]',
                  params: {
                    resourceId: source.sourceId,
                    date: occurrence.localDate,
                  },
                })
              }
            />
          ) : null}
          {(source?.ownerDomain === 'CONTENT' ||
            occurrence.actionType === 'ROUTINE_SELF_MANAGEMENT') &&
          actionActive &&
          plan.status === 'ACTIVE' &&
          occurrence.state === 'SCHEDULED' ? (
            <>
              <ActivityButton
                compact={compact}
                label="Đã làm xong"
                tone="light"
                labelStyle={styles.activityActionText}
                disabled={busy || navigationBlocked}
                onPress={() => void change('COMPLETED')}
              />
              <ActivityButton
                compact={compact}
                label="Bỏ qua"
                tone="light"
                labelStyle={styles.activityActionText}
                disabled={busy || navigationBlocked}
                onPress={() => void change('SKIPPED')}
              />
            </>
          ) : null}
          {actionActive &&
          plan.status === 'ACTIVE' &&
          ['RESOURCE', 'ROUTINE_SELF_MANAGEMENT'].includes(
            occurrence.actionType,
          ) &&
          ['COMPLETED', 'SKIPPED'].includes(occurrence.state) ? (
            <Secondary
              label="Mở lại hoạt động"
              disabled={busy || navigationBlocked}
              onPress={() => void change('SCHEDULED')}
            />
          ) : null}
          {occurrence.actionType === 'PROFESSIONAL_SUPPORT' ? (
            <Secondary
              label="Xem lịch hẹn"
              onPress={() => router.push('/(user)/appointments')}
            />
          ) : null}
        </View>
      )}
      <ActivityFeedback
        api={api}
        occurrence={occurrence}
        disabled={busy || navigationBlocked || plan.status !== 'ACTIVE'}
        onRefresh={onRefresh}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  emotionHistory: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radii.panel,
    marginTop: spacing.md,
    overflow: 'hidden',
  },
  emotionHistoryToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 56,
    padding: spacing.md,
  },
  emotionHistoryTitle: {
    flex: 1,
    color: colors.tealDeep,
    fontSize: 15,
    fontWeight: '600',
  },
  emotionHistoryContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  emotionHistoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingVertical: spacing.md,
  },
  emotionHistoryDate: {
    color: colors.ink,
    fontSize: 14,
    lineHeight: 22,
    fontWeight: '600',
  },
  todayHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  todayTitle: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '700',
    color: colors.ink,
  },
  todaySubtitle: {
    fontSize: 12,
    lineHeight: 18,
    color: '#607067',
    marginTop: 2,
  },
  todayCount: {
    fontSize: 11,
    lineHeight: 16,
    color: colors.tealDeep,
    backgroundColor: '#E8EEE5',
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  todayTimeline: {
    borderLeftWidth: 2,
    borderLeftColor: '#94B19D',
    marginLeft: 7,
    paddingLeft: 17,
    gap: spacing.lg,
  },
  todayDot: {
    position: 'absolute',
    top: 13,
    left: -25,
    height: 13,
    width: 13,
    borderRadius: radii.pill,
    borderWidth: 3,
    borderColor: colors.surface,
    backgroundColor: '#4A7D60',
  },
  todayDotDone: { backgroundColor: '#7BAE8D' },
  compactCard: {
    padding: spacing.lg,
    borderRadius: radii.shell,
    borderColor: '#E3EDE5',
    gap: spacing.md,
    boxShadow: '0 5px 16px rgba(31, 77, 69, 0.035)',
  },
  compactType: {
    fontSize: 10,
    lineHeight: 15,
    backgroundColor: '#EFF6F0',
    paddingHorizontal: 9,
    paddingVertical: 3,
    color: '#426B58',
  },
  compactEmotionType: { backgroundColor: '#FFF9E8', color: '#98732C' },
  compactDuration: { marginLeft: 'auto', color: '#708078', fontSize: 10 },
  compactTitle: { fontSize: 16, lineHeight: 23, color: '#18332A' },
  compactSummary: {
    fontSize: 12,
    lineHeight: 19,
    marginTop: spacing.xs,
    color: '#64746B',
  },
  compactStatus: {
    borderWidth: 1,
    borderColor: '#F3E8C2',
    borderRadius: radii.control,
    paddingHorizontal: 9,
    paddingVertical: 7,
    backgroundColor: '#FFFBEF',
    fontSize: 11,
    lineHeight: 17,
    fontWeight: '500',
    color: '#8B671F',
    marginTop: spacing.md,
  },
  compactStatusDone: {
    borderColor: '#D6EADB',
    backgroundColor: '#F0F8F1',
    color: colors.tealDeep,
  },
  compactArtwork: {
    width: 48,
    height: 48,
    marginTop: spacing.lg,
    borderRadius: radii.panel,
    borderWidth: 1,
    borderColor: '#DDE9E1',
    backgroundColor: '#F2F7F3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactEmotionActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  compactFootnote: {
    fontSize: 10,
    lineHeight: 16,
    color: '#75827A',
    textAlign: 'center',
  },
  compactActions: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E8EEE9',
    paddingTop: spacing.sm,
    gap: 6,
  },
  compactButton: {
    flexBasis: 0,
    flexGrow: 1,
    minWidth: 58,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactButtonDark: {
    backgroundColor: '#386A52',
    borderColor: '#386A52',
    flexGrow: 1.35,
  },
  compactButtonLight: { backgroundColor: '#FAFDFC', borderColor: '#CFDFD4' },
  compactButtonQuiet: {
    backgroundColor: '#F6F8F7',
    borderColor: '#F6F8F7',
    flexGrow: 0.8,
  },
  compactButtonLabel: {
    color: colors.white,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  compactButtonLightLabel: { color: colors.tealDeep },
  draftPanel: { padding: spacing.lg, gap: spacing.md },
  title: {
    color: colors.ink,
    fontSize: typography.heading,
    lineHeight: typography.headingLineHeight,
    fontWeight: '700',
    marginVertical: spacing.md,
  },
  eyebrow: {
    color: colors.teal,
    fontSize: typography.eyebrow,
    fontWeight: '800',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 28,
  },
  itemTitle: {
    color: colors.ink,
    fontSize: typography.body,
    fontWeight: '700',
    lineHeight: typography.bodyLineHeight,
  },
  body: {
    color: colors.inkSoft,
    fontSize: typography.body,
    lineHeight: typography.bodyLineHeight,
  },
  notice: {
    color: colors.tealDeep,
    fontSize: typography.body,
    lineHeight: typography.bodyLineHeight,
    marginVertical: spacing.lg,
  },
  state: {
    color: colors.tealDeep,
    fontSize: typography.body,
    fontWeight: '700',
    lineHeight: typography.bodyLineHeight,
  },
  panel: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radii.panel,
    padding: spacing.xl,
    gap: spacing.md,
    marginVertical: spacing.md,
  },
  hidden: { display: 'none' },
  flex: { flex: 1 },
  sans: { fontFamily: 'DashboardSans' },
  serif: { fontFamily: 'DashboardSerif' },
  deck: { color: colors.inkSoft, fontSize: 13, lineHeight: 20 },
  reviewCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.panel,
    borderWidth: 1,
    borderColor: '#e4ede7',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  reviewTitle: {
    color: colors.ink,
    fontSize: 19,
    lineHeight: 26,
    fontWeight: '600',
  },
  earlier: { gap: spacing.sm },
  earlierHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  timeline: {
    marginTop: spacing.xs,
    marginLeft: spacing.sm,
    paddingLeft: spacing.md,
    borderLeftWidth: 1,
    borderLeftColor: colors.tealPale,
    gap: spacing.md,
  },
  timelineEntry: { position: 'relative' },
  timelineDot: {
    width: 11,
    height: 11,
    position: 'absolute',
    top: 20,
    left: -18,
    zIndex: 1,
    borderRadius: radii.pill,
    borderColor: colors.tealPale,
    borderWidth: 2,
    backgroundColor: colors.tealDeep,
  },
  earlierToggle: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.lg,
    borderRadius: radii.control,
    backgroundColor: '#edf2ef',
  },
  activityCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.panel,
    borderWidth: 1,
    borderColor: '#e4ede7',
    padding: spacing.md,
    gap: spacing.sm,
  },
  activityMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  activityType: {
    borderRadius: radii.pill,
    overflow: 'hidden',
    backgroundColor: '#edf2ef',
    color: colors.tealDeep,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    fontSize: 11,
  },
  activityDate: { color: colors.inkSoft, fontSize: 11 },
  activityHeading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  activityIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.control,
    backgroundColor: '#edf2ef',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconInk: { color: colors.tealDeep, fontSize: 17 },
  activityStatus: {
    color: colors.tealDeep,
    marginTop: spacing.xs,
    fontSize: 12,
    fontWeight: '600',
  },
  activityActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  activityActionText: { fontSize: 12 },
  disclaimerBox: {
    marginTop: spacing.md,
    flexDirection: 'row',
    gap: spacing.sm,
    borderRadius: radii.control,
    backgroundColor: '#edf2ef',
    padding: spacing.lg,
  },
  section: { gap: spacing.md, marginVertical: spacing.lg },
  controls: { gap: spacing.md, marginTop: spacing.md },
  secondary: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: colors.teal,
    borderRadius: radii.control,
    backgroundColor: colors.surface,
  },
  secondaryText: {
    color: colors.tealDeep,
    fontSize: typography.body,
    lineHeight: typography.bodyLineHeight,
    fontWeight: '700',
  },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.55 },
  historyRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
})
