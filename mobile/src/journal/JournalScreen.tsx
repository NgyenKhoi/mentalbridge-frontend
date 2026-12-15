import { useDashboardFonts } from '@/theme/useDashboardFonts'
import { isAccessLost } from '@/api/api-error'
import {
  runWithAccessLossClear,
  withAccessLossClear,
} from '@/query/access-loss'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, BackHandler, Text, View } from 'react-native'
import { Pressable } from '@/mam/Pressable'

import { useSession } from '@/auth/session-context'
import { Screen } from '@/components/Screen'
import type { SupportPlanActionApi } from '@/support-plan/support-plan-action-api'
import {
  noJournalOrigin,
  resolveJournalPlanOrigin,
  type JournalOriginInput,
  type JournalPlanOrigin,
} from '@/support-plan/journal-plan-context'

import { JournalOverview } from './JournalOverview'
import { JournalAnalysisPanel } from './JournalAnalysisPanel'
import { JournalEditor, type JournalNavigationState } from './JournalEditor'
import type { JournalApi } from './journal-api'
import type { TrendRequest } from './journal-contract'
import {
  journalError,
  journalStyles as s,
  Notice,
  TextAction,
} from './journal-ui'

// What the Mầm guide asks for in a new entry (web GUIDE_PLACEHOLDER).
const GUIDE_PLACEHOLDER =
  'Viết ra 3 thứ đang làm bạn khó chịu nhất hôm nay. Không cần viết hay, chỉ cần viết thật.\n1.\n2.\n3.'

export function comparisonPeriods(days: 7 | 14 | 30, now: Date): TrendRequest {
  const end = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  )
  const duration = days * 86400000
  return {
    previousPeriod: {
      startAt: new Date(end - 2 * duration).toISOString(),
      endAt: new Date(end - duration).toISOString(),
    },
    currentPeriod: {
      startAt: new Date(end - duration).toISOString(),
      endAt: new Date(end).toISOString(),
    },
  }
}

function JournalContent({
  api,
  subject,
  onBack,
  now,
  planOrigin,
  planApi,
  onReturnToPlan,
  onNavigationStateChange,
  guide = false,
}: Readonly<{
  api: JournalApi
  subject: string
  onBack: () => void
  now: () => Date
  planOrigin: JournalOriginInput
  planApi?: Pick<SupportPlanActionApi, 'getCurrent' | 'getOccurrences'>
  onReturnToPlan?: (origin: JournalPlanOrigin) => void
  onNavigationStateChange?: (state: JournalNavigationState) => void
  /** The Mầm guide sent the user here: open a new entry with her nudge. */
  guide?: boolean
}>) {
  const [selected, setSelected] = useState<string | null>(guide ? 'new' : null)
  const [dirty, setDirty] = useState(false)
  const [saveNotice, setSaveNotice] = useState('')
  const [navigationState, setNavigationState] =
    useState<JournalNavigationState>({
      dirty: false,
      busy: false,
      uncertain: false,
    })
  const navigationRef = useRef(navigationState)
  const [requestedOrigin] = useState(planOrigin)
  const [writingOrigin, setWritingOrigin] = useState<JournalPlanOrigin | null>(
    null,
  )
  const [candidate, setCandidate] = useState<string | null>(null)
  const [returning, setReturning] = useState(false)
  const [returnNotice, setReturnNotice] = useState('')
  const [openedOrigin, setOpenedOrigin] = useState(false)
  const returnRunning = useRef(false)
  const contextChanged =
    JSON.stringify(requestedOrigin) !== JSON.stringify(planOrigin)
  const originContext = useQuery({
    queryKey: ['journal', subject, 'plan-origin', requestedOrigin],
    enabled: requestedOrigin.state === 'valid' && Boolean(planApi),
    queryFn: withAccessLossClear(async () =>
      requestedOrigin.state === 'valid' && planApi
        ? resolveJournalPlanOrigin(planApi, requestedOrigin.value, now())
        : null,
    ),
    retry: false,
    refetchOnMount: 'always',
    gcTime: 0,
  })
  // Open once after the owned read becomes available. Guarded render adjustment
  // avoids an effect that could mount a second editor over an existing draft.
  if (!openedOrigin && originContext.data) {
    setOpenedOrigin(true)
    const resolved = originContext.data
    if (
      resolved.origin.journalId &&
      resolved.occurrence.completionEvidence?.factId ===
        resolved.origin.journalId
    ) {
      setSelected(resolved.origin.journalId)
    } else if (resolved.canWrite) {
      setWritingOrigin(resolved.origin)
      setSelected('new')
    }
  }
  useEffect(() => {
    onNavigationStateChange?.({
      ...navigationState,
      busy: navigationState.busy || returning,
    })
  }, [navigationState, returning, onNavigationStateChange])
  const editorNavigation = useCallback((state: JournalNavigationState) => {
    navigationRef.current = state
    setNavigationState(state)
  }, [])
  const created = (journalId: string) => {
    if (writingOrigin) {
      setCandidate(journalId)
      setReturnNotice(
        'Đã lưu bài nhật ký. Quay lại hoạt động để kiểm tra ghi nhận; việc lưu chưa tự hoàn thành hoạt động.',
      )
    }
  }
  const [comparison, setComparison] = useState(false)
  const [days, setDays] = useState<7 | 14 | 30>(7)
  // The periods are frozen while viewing a request so midnight cannot change
  // its identity or attach a completed result to different source windows.
  const [comparisonEnd] = useState(now)
  const list = useInfiniteQuery({
    queryKey: ['journal', subject, 'list'],
    initialPageParam: undefined as string | undefined,
    queryFn: (context) =>
      runWithAccessLossClear(context, () => api.list(context.pageParam)),
    getNextPageParam: (page) =>
      page.page.hasMore ? page.page.nextCursor : undefined,
    refetchOnMount: 'always',
    retry: false,
    gcTime: 0,
  })
  const detail = useQuery({
    queryKey: ['journal', subject, 'detail', selected],
    enabled: Boolean(selected && selected !== 'new'),
    queryFn: withAccessLossClear(() => api.detail(selected!)),
    refetchOnMount: 'always',
    retry: false,
    gcTime: 0,
  })
  const closeEditor = () => {
    setDirty(false)
    setSelected(null)
    setWritingOrigin(null)
  }
  const returnToPlan = () => {
    if (
      returnRunning.current ||
      navigationRef.current.busy ||
      navigationRef.current.uncertain ||
      requestedOrigin.state !== 'valid' ||
      !planApi ||
      !onReturnToPlan
    )
      return
    const perform = async () => {
      returnRunning.current = true
      setReturning(true)
      setReturnNotice('Đang kiểm tra hoạt động để quay lại…')
      try {
        const fresh = await resolveJournalPlanOrigin(
          planApi,
          requestedOrigin.value,
          now(),
        )
        if (!fresh) {
          setReturnNotice(
            'Hoạt động đã thay đổi hoặc không còn mở. Bài nhật ký đã lưu vẫn riêng tư; không có hoạt động nào được cập nhật thay.',
          )
          return
        }
        const acceptedId =
          fresh.occurrence.completionEvidence?.kind === 'JOURNAL_ENTRY'
            ? fresh.occurrence.completionEvidence.factId
            : null
        onReturnToPlan({
          source: 'journal',
          occurrenceId: fresh.origin.occurrenceId,
          actionId: fresh.origin.actionId,
          localDate: fresh.origin.localDate,
          ...(acceptedId || candidate
            ? { journalId: acceptedId ?? candidate! }
            : {}),
        })
      } catch {
        setReturnNotice(
          'Chưa kiểm tra được hoạt động để quay lại. Bài viết và phần đang viết vẫn được giữ. Bạn có thể thử quay lại lần nữa.',
        )
      } finally {
        returnRunning.current = false
        setReturning(false)
      }
    }
    if (!dirty) {
      void perform()
      return
    }
    Alert.alert(
      'Rời bài viết?',
      'Phần chỉnh sửa chưa lưu sẽ mất. Bài đã lưu vẫn được giữ; hoạt động chỉ thay đổi khi bạn kiểm tra ghi nhận.',
      [
        { text: 'Tiếp tục viết', style: 'cancel' },
        {
          text: 'Bỏ phần chưa lưu, quay lại',
          style: 'destructive',
          onPress: () => void perform(),
        },
      ],
    )
  }
  const back = () => {
    if (navigationRef.current.busy || returning) return
    const leave = selected ? closeEditor : onBack
    if (!dirty) return leave()
    Alert.alert(
      'Rời bài viết?',
      'Phần chưa lưu sẽ mất. Nếu lần lưu chưa được xác nhận, hãy thử lưu lại trước.',
      [
        { text: 'Tiếp tục viết', style: 'cancel' },
        { text: 'Rời bài viết', style: 'destructive', onPress: leave },
      ],
    )
  }
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        back()
        return true
      },
    )
    return () => subscription.remove()
  })
  const request = comparisonPeriods(days, comparisonEnd)
  const fonts = useDashboardFonts()
  const browsing = !selected && requestedOrigin.state === 'none'
  const planContext =
    requestedOrigin.state !== 'none' ? (
      <View style={s.panel}>
        <Text accessibilityRole="header" style={s.heading}>
          Hoạt động trong kế hoạch
        </Text>
        {originContext.isPending && requestedOrigin.state === 'valid' ? (
          <ActivityIndicator accessibilityLabel="Đang kiểm tra hoạt động nhật ký" />
        ) : null}
        {originContext.data ? (
          <>
            <Text style={s.label}>{originContext.data.title}</Text>
            <Text style={s.source}>
              {originContext.data.occurrence.localDate}
            </Text>
            <Text style={s.body}>
              Nội dung nhật ký vẫn riêng tư. Kế hoạch chỉ ghi nhận việc bạn đã
              lưu bài.
            </Text>
            {!originContext.data.canWrite &&
            originContext.data.occurrence.state !== 'COMPLETED' ? (
              <Notice>
                Bài mới chỉ được ghi nhận cho ngày tạo bài. Bạn có thể viết nhật
                ký riêng, nhưng không thể tạo bài cho một hoạt động ở ngày khác.
              </Notice>
            ) : null}
          </>
        ) : !originContext.isPending || requestedOrigin.state === 'invalid' ? (
          <Notice error>
            Không xác định được hoạt động này. Bạn vẫn có thể dùng nhật ký
            riêng; không có hoạt động nào được ghi nhận thay.
          </Notice>
        ) : null}
        {originContext.isError ? (
          <TextAction
            label="Thử kiểm tra lại hoạt động"
            onPress={() => void originContext.refetch()}
          />
        ) : null}
        {contextChanged ? (
          <Notice>
            Liên kết vừa thay đổi. Phần đang viết vẫn giữ liên kết ban đầu;
            không tự chuyển sang hoạt động khác.
          </Notice>
        ) : null}
        {returnNotice ? <Notice>{returnNotice}</Notice> : null}
        {originContext.data && onReturnToPlan ? (
          <TextAction
            testID="journal-return-to-plan"
            label={returning ? 'Đang quay lại…' : 'Quay lại hoạt động'}
            disabled={
              returning || navigationState.busy || navigationState.uncertain
            }
            onPress={returnToPlan}
          />
        ) : null}
      </View>
    ) : null
  const canViewList = !isAccessLost(list.error)
  const currentEntry =
    selected !== 'new' && !isAccessLost(detail.error) ? detail.data : undefined
  if (selected === 'new' || (selected && currentEntry)) {
    const previous = (canViewList ? list.data : undefined)?.pages
      .flatMap((page) => page.items)
      .find(
        (item) =>
          item.id !== currentEntry?.id &&
          Date.parse(item.occurredAt) <
            (currentEntry ? Date.parse(currentEntry.occurredAt) : Infinity),
      )
    return (
      <JournalEditor
        key={selected}
        api={api}
        subject={subject}
        {...(currentEntry ? { initialEntry: currentEntry } : {})}
        {...(previous ? { previousEntry: previous } : {})}
        onClose={closeEditor}
        onSaved={() => {
          setSaveNotice('Đã lưu nhật ký.')
          closeEditor()
        }}
        onDirtyChange={setDirty}
        {...(selected === 'new' ? { onCreated: created } : {})}
        onNavigationStateChange={editorNavigation}
        now={now}
        header={planContext}
        {...(guide && selected === 'new'
          ? { placeholder: GUIDE_PLACEHOLDER }
          : {})}
        staleEntry={detail.isError}
        onRetryEntry={() => void detail.refetch({ cancelRefetch: false })}
      />
    )
  }
  return (
    <Screen
      layout={browsing ? 'dashboard' : 'form'}
      {...(browsing
        ? { backgroundColor: '#F7FAF8', onRefresh: () => list.refetch() }
        : {})}
    >
      {!browsing && (
        <>
          <TextAction
            label={selected ? '← Về danh sách' : '← Trang của bạn'}
            onPress={back}
            testID="journal-back"
          />
          <Text accessibilityRole="header" style={s.title}>
            Nhật ký riêng tư
          </Text>
        </>
      )}
      {planContext}
      {saveNotice && !selected ? <Notice>{saveNotice}</Notice> : null}
      {selected ? (
        detail.isPending ? (
          <ActivityIndicator accessibilityLabel="Đang mở nhật ký" />
        ) : (
          <View style={s.panel}>
            <Notice error>{journalError(detail.error)}</Notice>
            <TextAction
              label="Thử mở lại nhật ký"
              onPress={() => void detail.refetch()}
            />
          </View>
        )
      ) : (
        <>
          <JournalOverview
            entries={
              canViewList
                ? (list.data?.pages.flatMap((page) => page.items) ?? [])
                : []
            }
            now={now()}
            pending={list.isPending}
            error={list.isError ? journalError(list.error) : undefined}
            complete={list.hasNextPage === false}
            hasMore={canViewList && list.hasNextPage}
            refreshing={list.isRefetching}
            failedMore={canViewList && list.isFetchNextPageError}
            fetchingMore={list.isFetchingNextPage}
            fonts={fonts}
            onEntry={setSelected}
            onRetry={() => {
              if (list.isFetchNextPageError && canViewList)
                void list.fetchNextPage({ cancelRefetch: false })
              else void list.refetch({ cancelRefetch: false })
            }}
            onMore={() => void list.fetchNextPage({ cancelRefetch: false })}
            onReflection={() => setComparison((value) => !value)}
            onNew={() => {
              setSaveNotice('')
              setOpenedOrigin(true)
              setWritingOrigin(
                originContext.data?.canWrite ? originContext.data.origin : null,
              )
              setSelected('new')
            }}
          />
          <TextAction
            label={
              comparison
                ? 'Ẩn phản ánh theo thời gian'
                : 'Nhìn lại nhật ký theo thời gian'
            }
            onPress={() => setComparison((value) => !value)}
          />
          {comparison && (
            <>
              <View style={s.panel}>
                <Text style={s.body}>
                  So sánh hai khoảng đã kết thúc, mỗi khoảng có cùng số ngày.
                  Chỉ dùng dữ liệu bạn đã lưu; hệ thống quyết định dữ liệu có đủ
                  để so sánh hay không.
                </Text>
                <View style={s.row}>
                  {([7, 14, 30] as const).map((value) => (
                    <Pressable
                      key={value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: days === value }}
                      onPress={() => setDays(value)}
                      style={[s.choice, days === value && s.selected]}
                    >
                      <Text style={s.label}>{value} ngày mỗi khoảng</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={s.source}>
                  UTC: {request.previousPeriod.startAt.slice(0, 10)} →{' '}
                  {request.previousPeriod.endAt.slice(0, 10)} và{' '}
                  {request.currentPeriod.startAt.slice(0, 10)} →{' '}
                  {request.currentPeriod.endAt.slice(0, 10)}. Không gồm ngày
                  cuối mỗi khoảng.
                </Text>
              </View>
              <JournalAnalysisPanel
                key={`${subject}:${days}:${comparisonEnd.toISOString().slice(0, 10)}`}
                api={api}
                subject={subject}
                target={{ kind: 'TREND', request }}
              />
            </>
          )}
        </>
      )}
    </Screen>
  )
}

export function JournalScreen({
  api,
  onBack,
  now = () => new Date(),
  planOrigin = noJournalOrigin,
  planApi,
  onReturnToPlan,
  onNavigationStateChange,
  guide = false,
}: Readonly<{
  api: JournalApi
  onBack: () => void
  /** `?compose=guide` from Mầm: a new entry with her nudge. */
  guide?: boolean
  now?: () => Date
  planOrigin?: JournalOriginInput
  planApi?: Pick<SupportPlanActionApi, 'getCurrent' | 'getOccurrences'>
  onReturnToPlan?: (origin: JournalPlanOrigin) => void
  onNavigationStateChange?: (state: JournalNavigationState) => void
}>) {
  const { session } = useSession()
  if (!session || session.role !== 'USER')
    return (
      <Screen>
        <Notice error>
          Đăng nhập bằng tài khoản của bạn để mở nhật ký riêng tư.
        </Notice>
      </Screen>
    )
  // A revision is scoped to an entry, not an account. Remount all local drafts
  // when the authenticated subject changes, even if navigation stays mounted.
  return (
    <JournalContent
      key={session.subject}
      api={api}
      subject={session.subject}
      onBack={onBack}
      now={now}
      planOrigin={planOrigin}
      guide={guide}
      {...(planApi ? { planApi } : {})}
      {...(onReturnToPlan ? { onReturnToPlan } : {})}
      {...(onNavigationStateChange ? { onNavigationStateChange } : {})}
    />
  )
}
