// Native port of web features/look-back/LookBackPage.tsx + view/LookBackView.tsx ("Nhìn lại"): tabs for "Từ lúc
// bắt đầu", each closed chặng and the running one, the journey map, and the close ritual before the screening.
// Data is aggregated on the device (look-back-api.ts mirrors the web BFF app/api/look-back/route.ts).
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams, type Href } from 'expo-router'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import { ApiError } from '@/api/api-error'
import { useSession } from '@/auth/session-context'
import { emphasisEasing, useStaggerProps } from '@/components/motion'
import { PressableScale } from '@/components/PressableScale'
import { PrimaryButton } from '@/components/PrimaryButton'
import { Text } from '@/components/Text'
import type { CompanionChapterRating } from '@/mam/core/companion-contract'
import { dispatchMamEvent } from '@/mam/core/mam-events'
import { useMamSuppress } from '@/mam/core/mam-suppression'
import { useMamAccountId } from '@/mam/mam-account'
import { useCompanionState } from '@/mam/use-companion-state'
import { FeatureScreen } from '@/parity/feature-ui'
import { useOwnerClient } from '@/parity/use-owner-client'
import { colors, radii, spacing } from '@/theme/tokens'

import { ChapterCloseStep, type ChapterCloseDraft } from './ChapterCloseStep'
import { JourneyMap } from './JourneyMap'
import {
  ActionCard,
  CardShell,
  DetailsDisclosure,
  HelpfulList,
  ToldSingle,
  ToldTimeline,
} from './LookBackCards'
import {
  createDayDetailApi,
  createLookBackApi,
  loadCurrentSelfReport,
  loadResourceTitles,
  saveSelfReport,
} from './look-back-api'
import { hasHardNews } from './look-back-chapters.generated'
import type { LookBack } from './look-back-model.generated'
import {
  CONNECTION_OPTIONS,
  NEXT_STEP,
  buildOverviewSections,
  buildWeekSections,
  companionChapterFor,
  formatChapterDateRange,
  getChapterComparison,
  getOverviewScreeningRows,
  getTopHelpfulActivities,
  hasClosedChapters,
  isSparseChapter,
  toLookBackView,
  type ChapterData,
  type ConnectionChoice,
} from './look-back-view'

type CloseIntent = 'screening' | 'later'
type Tab =
  | { id: 'overview'; label: string }
  | { id: `chapter-${number}`; label: string; chapterNumber: number }
  | { id: 'running'; label: string }

const PAGE_INTRO =
  'Một khoảng lặng để xem lại nhịp cảm xúc và những điều bạn đã tự ghi nhận.'
const NEXT_STEP_HREF: Record<LookBack['nextStep'], Href> = {
  PLAN: '/(user)/support-plan',
  SUPPORT: '/(user)/support-guide-history',
  CHECK_IN: '/(user)/emotion',
}
// Mầm's look-back reaction still speaks the companion rating words.
const RATING_OF: Record<string, CompanionChapterRating> = {
  BETTER: 'LIGHTER',
  ABOUT_THE_SAME: 'SAME',
  MORE_DIFFICULT: 'HEAVIER',
  UNSURE: 'UNSURE',
}
const toScreening = () =>
  router.push({
    pathname: '/(user)/assessment',
    params: { purpose: 'REASSESSMENT', returnTo: 'reassessment' },
  })
const toExperts = () => router.push('/(user)/specialists')

/** The blocks of a tab, in reading order; a false one (a condition that failed) is skipped. */
const blocks = (...nodes: ReactNode[]) => nodes

/** A block of the page: fades in and rises 40 ms after the one before it. */
function Reveal({
  step,
  children,
}: Readonly<{ step: number; children: ReactNode }>) {
  const motion = useStaggerProps(step)
  return <Animated.View {...motion}>{children}</Animated.View>
}

function Tabs({
  tabs,
  activeId,
  onSelect,
}: Readonly<{
  tabs: readonly Tab[]
  activeId: string
  onSelect: (id: string) => void
}>) {
  const reduceMotion = useReducedMotion()
  const scrollRef = useRef<ScrollView>(null)
  const layouts = useRef<Record<string, { x: number; width: number }>>({})
  const left = useSharedValue(0)
  const width = useSharedValue(0)
  const move = useCallback(
    (id: string) => {
      const box = layouts.current[id]
      if (!box) return
      const to = (value: number) =>
        reduceMotion
          ? value
          : withTiming(value, { duration: 240, easing: emphasisEasing })
      left.set(to(box.x))
      width.set(to(box.width))
      // A tab half hidden in the scrolling row slides fully into view.
      scrollRef.current?.scrollTo({
        x: Math.max(0, box.x - 24),
        animated: !reduceMotion,
      })
    },
    [left, width, reduceMotion],
  )
  useEffect(() => move(activeId), [activeId, move])
  const indicator = useAnimatedStyle(() => ({
    transform: [{ translateX: left.value }],
    width: width.value,
  }))
  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel="Các chặng nhìn lại"
      style={styles.tabScroll}
    >
      <View accessibilityRole="tablist" style={styles.tabList}>
        <Animated.View style={[styles.indicator, indicator]} />
        {tabs.map((tab) => {
          const selected = tab.id === activeId
          return (
            <PressableScale
              key={tab.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onLayout={(event) => {
                layouts.current[tab.id] = event.nativeEvent.layout
                if (selected) move(tab.id)
              }}
              onPress={() => onSelect(tab.id)}
              scaleTo={0.96}
              style={styles.tab}
            >
              <Text style={[styles.tabText, selected && styles.tabTextOn]}>
                {tab.label}
              </Text>
            </PressableScale>
          )
        })}
      </View>
    </ScrollView>
  )
}

function Skeleton() {
  return (
    <View
      accessibilityLabel="Đang tải trang Nhìn lại"
      accessibilityLiveRegion="polite"
      style={styles.stack}
    >
      <View style={[styles.bar, { height: 40 }]} />
      {[240, 240].map((height, index) => (
        <View key={index} style={[styles.skeletonCard, { minHeight: height }]}>
          <View style={[styles.bar, { width: '32%' }]} />
          <View style={[styles.bar, { height: height - 80 }]} />
        </View>
      ))}
    </View>
  )
}

export default function LookBackScreen() {
  const client = useOwnerClient()
  const { session } = useSession()
  const subject = session!.subject
  const params = useLocalSearchParams<{ close?: string }>()
  const [api] = useState(() => createLookBackApi(client, subject))
  const [loadDay] = useState(() => createDayDetailApi(client))
  const query = useQuery({
    queryKey: ['look-back', subject],
    queryFn: ({ signal }) => api(signal),
    retry: false,
  })
  const lookBack = query.data ?? null
  const journey = lookBack?.journey ?? null
  // Per closed chặng; null when its window could not be read (opening a day asks again).
  const [windows, setWindows] = useState<ReadonlyMap<number, LookBack | null>>(
    () => new Map(),
  )
  const loadingWindows = useRef(new Set<number>())
  const abort = useRef(new AbortController())
  useEffect(() => {
    const controller = abort.current
    return () => controller.abort()
  }, [])
  const [report, setReport] =
    useState<Awaited<ReturnType<typeof loadCurrentSelfReport>>>(null)
  const accountId = useMamAccountId()
  const { state: companion, patch } = useCompanionState(accountId)
  const titlesQuery = useQuery({
    queryKey: ['look-back-titles', subject],
    queryFn: () => loadResourceTitles(client),
    enabled: !!journey?.chapters.some(
      (chapter) => chapter.reflections.length > 0,
    ),
    retry: false,
  })

  const newest = journey?.chapters.at(-1)
  // No reaction while loading or beside hard news.
  useMamSuppress(
    lookBack === null ||
      lookBack.professionalPointer ||
      (newest !== undefined && hasHardNews(newest)),
  )

  // The default window is the newest closed chặng when nothing runs: keep it for that tab.
  const allWindows = useMemo(() => {
    const shown = journey?.chapters.find(
      (chapter) => chapter.startLocalDate === lookBack?.startLocalDate,
    )
    return shown && lookBack && !windows.has(shown.number)
      ? new Map(windows).set(shown.number, lookBack)
      : windows
  }, [journey, lookBack, windows])

  const due = journey?.running?.state === 'REVIEW_DUE' ? journey.running : null
  useEffect(() => {
    if (!due) return
    let active = true
    void loadCurrentSelfReport(client).then((value) => {
      if (active) setReport(value)
    })
    return () => {
      active = false
    }
  }, [due, client])

  const openChapter = useCallback(
    (number: number) => {
      const chapter = journey?.chapters.find((item) => item.number === number)
      if (
        !chapter?.days ||
        allWindows.get(number) ||
        loadingWindows.current.has(number)
      )
        return
      loadingWindows.current.add(number)
      api(abort.current.signal, {
        from: chapter.startLocalDate,
        to: chapter.endLocalDate,
      })
        .then((data) =>
          setWindows((current) => new Map(current).set(number, data)),
        )
        // The chặng still shows from the journey; its insight stays out and its days say what is missing.
        .catch(() =>
          setWindows((current) => new Map(current).set(number, null)),
        )
        .finally(() => loadingWindows.current.delete(number))
    },
    [api, journey, allWindows],
  )

  const data = useMemo(
    () =>
      lookBack
        ? toLookBackView({
            lookBack,
            companion: companion?.chapters ?? null,
            titles: titlesQuery.data ?? new Map(),
            windows: allWindows,
            report,
          })
        : null,
    [lookBack, companion, titlesQuery.data, allWindows, report],
  )

  const [closingChoice, setClosing] = useState<boolean | null>(null)
  // Home's "Khép chặng" lands here with ?close=1; it opens once the due chặng is known.
  const closing =
    closingChoice ?? (params.close !== undefined && !!data?.reviewDue)
  const [dismissedDueBanner, setDismissedDueBanner] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [activeTabId, setActiveTabId] = useState<string | null>(null)

  const saveClose = async (draft: ChapterCloseDraft, intent: CloseIntent) => {
    if (!due || !lookBack) return
    setIsSaving(true)
    setSaveError(null)
    try {
      let saved
      try {
        saved = await saveSelfReport(client, report, {
          currentExperience: draft.feeling,
          helpfulContext: draft.helpfulContext.trim() || null,
          difficultContext: draft.difficultContext.trim() || null,
        })
      } catch (error) {
        throw new Error(
          error instanceof ApiError && error.status === 409
            ? 'Cảm nhận vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé.'
            : 'Chưa lưu được cảm nhận. Bạn thử lại nhé.',
        )
      }
      setReport(saved)
      const next = await patch({
        chapter: {
          startedOn: due.startLocalDate,
          changes: draft.changedAspects,
        },
      })
      if (!next)
        throw new Error(
          'Đã lưu cảm nhận, nhưng chưa lưu được "Điều gì đã khác đi". Bạn thử lại nhé.',
        )
      // Mầm hears the answer (enum values only, never free text).
      dispatchMamEvent({
        type: 'lookback-answer',
        kind: 'rating',
        value: RATING_OF[draft.feeling]!,
        moderatePlus: lookBack.professionalPointer,
      })
      if (intent === 'screening') toScreening()
      else setClosing(false)
    } catch (error) {
      setSaveError(
        error instanceof Error && error.message
          ? error.message
          : 'Chưa lưu được. Bạn thử lại nhé.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  const changeConnection = (number: number, choice: ConnectionChoice) => {
    const chapter = journey?.chapters.find((item) => item.number === number)
    if (!chapter || !lookBack) return
    const startedOn =
      companionChapterFor(
        companion?.chapters ?? [],
        chapter.startLocalDate,
        chapter.endLocalDate,
      )?.startedOn ?? chapter.startLocalDate
    void patch({ chapter: { startedOn, connected: choice } }).then((next) => {
      if (next)
        dispatchMamEvent({
          type: 'lookback-answer',
          kind: 'connected',
          value: choice,
          moderatePlus: lookBack.professionalPointer,
        })
    })
  }

  const tabs = useMemo<Tab[]>(() => {
    if (!data) return []
    const list: Tab[] = []
    if (hasClosedChapters(data))
      list.push({ id: 'overview', label: 'Từ lúc bắt đầu' })
    for (const chapter of data.chapters)
      list.push({
        id: `chapter-${chapter.number}`,
        label: `Chặng ${chapter.number} · ${formatChapterDateRange(chapter.startLocalDate, chapter.endLocalDate)}`,
        chapterNumber: chapter.number,
      })
    if (data.running)
      list.push({
        id: 'running',
        label: `Chặng ${data.running.number} · ${data.reviewDue ? 'đủ 14 ngày' : data.running.paused ? 'tạm dừng' : 'đang diễn ra'}`,
      })
    return list
  }, [data])
  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0]
  const selectTab = (id: string) => {
    setActiveTabId(id)
    const next = tabs.find((tab) => tab.id === id)
    if (next && 'chapterNumber' in next) openChapter(next.chapterNumber)
  }

  // The close step is its own focused screen.
  if (closing && data?.reviewDue) {
    const dueView = data.reviewDue
    return (
      <ChapterCloseStep
        chapterNumber={dueView.chapterNumber}
        dateRangeLabel={formatChapterDateRange(
          dueView.startLocalDate,
          dueView.endLocalDate,
        )}
        initialValues={dueView.saved ?? undefined}
        isSaving={isSaving}
        saveError={saveError}
        onDismissLater={() => {
          setSaveError(null)
          setClosing(false)
        }}
        onSaveAndLater={(draft) => void saveClose(draft, 'later')}
        onContinueScreening={(draft) => void saveClose(draft, 'screening')}
        onOpenExperts={toExperts}
      />
    )
  }

  if (query.isPending)
    return (
      <FeatureScreen title="Nhìn lại" description={PAGE_INTRO}>
        <Skeleton />
      </FeatureScreen>
    )
  if (!data)
    return (
      <FeatureScreen title="Nhìn lại">
        <View accessibilityRole="alert" style={styles.card}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            Chưa tải được phần nhìn lại
          </Text>
          <Text style={styles.body}>
            Kết nối vừa gián đoạn. Dữ liệu của bạn vẫn được giữ nguyên.
          </Text>
          <PrimaryButton
            label="Thử lại"
            onPress={() => void query.refetch()}
            size="primary"
          />
        </View>
      </FeatureScreen>
    )

  const nextStep = NEXT_STEP[data.nextStep]
  const nextStepCard = (
    <ActionCard
      label="Bước tiếp theo"
      title={nextStep.title}
      description={nextStep.description}
      buttonLabel={nextStep.buttonLabel}
      onPress={() => router.push(NEXT_STEP_HREF[data.nextStep])}
    />
  )
  const expertCard = (
    <ActionCard
      label="Gợi ý kết nối chuyên gia"
      title="Trò chuyện với chuyên gia"
      description="Bạn có thể đặt lịch nói chuyện riêng với chuyên gia khi cần."
      buttonLabel="Xem chuyên gia"
      onPress={toExperts}
    />
  )
  const partialNotice = data.partial ? (
    <Text accessibilityRole="alert" style={styles.notice}>
      Một phần dữ liệu chưa tải được.
    </Text>
  ) : null
  const openClose = () => {
    setSaveError(null)
    setClosing(true)
  }

  const chapterPanel = (chapter: ChapterData): ReactNode[] => {
    const comparison = getChapterComparison(chapter)
    return blocks(
      chapter.days.length > 0 && (
        <JourneyMap
          title={`Bản đồ chòm sao Chặng ${chapter.number}`}
          sections={buildWeekSections(chapter.number, chapter.days, {
            ...(chapter.closed
              ? {}
              : {
                  lengthDays:
                    Math.floor(
                      (new Date(`${chapter.endLocalDate}T00:00:00Z`).getTime() -
                        new Date(`${chapter.startLocalDate}T00:00:00Z`).getTime()) /
                        86_400_000,
                    ) + 1,
                }),
            ...(chapter.weekMood ? { weekMood: chapter.weekMood } : {}),
          })}
          loadDay={loadDay}
          onOpenDay={openChapter}
        />
      ),
      isSparseChapter(chapter.days) && (
        <ActionCard
          label="Ghi cảm xúc"
          description="Chặng này có ít ngày ghi cảm xúc."
          buttonLabel="Ghi cảm xúc hôm nay"
          onPress={() => router.push(NEXT_STEP_HREF.CHECK_IN)}
        />
      ),
      data.professionalPointer && expertCard,
      <ToldSingle chapter={chapter} />,
      comparison && (
        <CardShell title="Hai nguồn cạnh nhau" label="Đối chiếu góc nhìn">
          <Text style={styles.body}>{comparison}</Text>
        </CardShell>
      ),
      partialNotice,
      <HelpfulList
        activities={chapter.helpfulActivities ?? []}
        insight={chapter.insight}
      />,
      companion && (
        <CardShell title="Kết nối">
          <Text style={styles.body}>
            Chặng này bạn đã trò chuyện thật lòng với ai chưa?
          </Text>
          <View accessibilityLabel="Trả lời về kết nối" style={styles.choices}>
            {CONNECTION_OPTIONS.map((option) => {
              const selected = chapter.connected === option.id
              return (
                <PressableScale
                  key={option.id}
                  accessibilityRole="button"
                  accessibilityLabel={option.label}
                  accessibilityState={{ selected }}
                  hitSlop={{ top: 6, bottom: 6 }}
                  onPress={() => changeConnection(chapter.number, option.id)}
                  scaleTo={0.95}
                  style={[styles.choice, selected && styles.choiceOn]}
                >
                  <Text
                    style={[styles.choiceText, selected && styles.choiceTextOn]}
                  >
                    {option.label}
                  </Text>
                </PressableScale>
              )
            })}
          </View>
          {chapter.connected === 'NOT_YET' ? (
            <View style={styles.stack}>
              <Text style={styles.body}>
                Nếu muốn bắt đầu bằng một tin nhắn nhẹ nhàng cho ai đó:
              </Text>
              <PrimaryButton
                label="Soạn tin nhắn cùng Mầm"
                onPress={() => router.push('/(user)/ai-companion')}
                size="secondary"
                tone="outline"
              />
            </View>
          ) : null}
        </CardShell>
      ),
      nextStepCard,
      <DetailsDisclosure
        mode="chapter"
        screening={chapter.screening}
        checkInDays={
          chapter.checkInDays ??
          chapter.days.filter((day) => day.emotionLevel !== null).length
        }
        totalDays={chapter.days.length || 14}
        support={chapter.support}
        conversations={chapter.conversations}
      />,
    )
  }

  const panel = (tab: Tab): ReactNode[] => {
    if (tab.id === 'overview') {
      const sections = buildOverviewSections(data)
      return blocks(
        sections.length > 0 && (
          <JourneyMap
            title="Bản đồ chòm sao từ lúc bắt đầu"
            sections={sections}
            jump
            startAtLatest
            loadDay={loadDay}
            onOpenDay={openChapter}
          />
        ),
        data.professionalPointer && expertCard,
        <ToldTimeline
          chapters={data.chapters}
          due={
            data.reviewDue
              ? {
                  chapterNumber: data.reviewDue.chapterNumber,
                  dateRange: formatChapterDateRange(
                    data.reviewDue.startLocalDate,
                    data.reviewDue.endLocalDate,
                  ),
                }
              : null
          }
          onCloseChapter={openClose}
        />,
        partialNotice,
        <HelpfulList activities={getTopHelpfulActivities(data.chapters, 3)} />,
        nextStepCard,
        <DetailsDisclosure
          mode="overview"
          rows={getOverviewScreeningRows(data.baseline, data.chapters)}
        />,
      )
    }
    if (tab.id === 'running' && data.running) {
      const running = data.running
      return blocks(
        <JourneyMap
          title={`Bản đồ chòm sao Chặng ${running.number}`}
          meta={[
            `Ngày ${running.currentDay}/${running.lengthDays}`,
            running.supportCompleted !== null &&
              `đã làm ${running.supportCompleted} việc trong kế hoạch`,
          ]
            .filter(Boolean)
            .join(', ')}
          sections={buildWeekSections(
            running.number,
            (running.days ?? []).slice(0, running.currentDay),
            { lengthDays: running.lengthDays },
          )}
          startAtLatest
          loadDay={loadDay}
        />,
        data.professionalPointer && expertCard,
        partialNotice,
        nextStepCard,
      )
    }
    if ('chapterNumber' in tab) {
      const chapter = data.chapters.find(
        (item) => item.number === tab.chapterNumber,
      )
      return chapter ? chapterPanel(chapter) : []
    }
    return []
  }

  const dueView = data.reviewDue
  return (
    <FeatureScreen title="Nhìn lại" description={PAGE_INTRO}>
      <View style={styles.stack}>
        {dueView && !dismissedDueBanner ? (
          <Reveal step={0}>
            <View accessible={false} style={styles.banner}>
              <Text accessibilityRole="header" style={styles.cardTitle}>
                Chặng {dueView.chapterNumber} đã đủ 14 ngày
              </Text>
              <Text style={styles.body}>
                {dueView.saved
                  ? 'Bạn đã ghi cảm nhận. Bước tiếp theo là bài sàng lọc ngắn, khoảng 3 phút.'
                  : 'Khi bạn sẵn sàng, hãy ghi lại vài dòng cảm nhận về chặng vừa rồi.'}
              </Text>
              <View style={styles.row}>
                {dueView.saved ? (
                  <>
                    <PrimaryButton
                      label="Làm bài sàng lọc"
                      onPress={toScreening}
                      size="primary"
                    />
                    <PrimaryButton
                      label="Sửa cảm nhận"
                      onPress={openClose}
                      size="secondary"
                      tone="outline"
                    />
                  </>
                ) : (
                  <>
                    <PrimaryButton
                      label="Khép chặng"
                      onPress={openClose}
                      size="primary"
                    />
                    <PrimaryButton
                      label="Để sau"
                      onPress={() => setDismissedDueBanner(true)}
                      size="secondary"
                      tone="outline"
                    />
                  </>
                )}
              </View>
            </View>
          </Reveal>
        ) : null}

        {data.pendingChoice ? (
          <Reveal step={1}>
            <View accessible={false} style={styles.banner}>
              <Text accessibilityRole="header" style={styles.cardTitle}>
                Chặng {data.pendingChoice.chapterNumber} đã khép lại
              </Text>
              <Text style={styles.body}>
                Bạn chọn giữ nguyên kế hoạch, điều chỉnh hay lập kế hoạch mới
                cho chặng tiếp theo.
              </Text>
              <PrimaryButton
                label="Chọn kế hoạch tiếp theo"
                onPress={() =>
                  router.push({
                    pathname: '/(user)/support-plan',
                    params: { review: 'open' },
                  })
                }
                size="primary"
              />
            </View>
          </Reveal>
        ) : null}

        {tabs.length > 1 && activeTab ? (
          <Reveal step={2}>
            <Tabs tabs={tabs} activeId={activeTab.id} onSelect={selectTab} />
          </Reveal>
        ) : null}

        {activeTab ? (
          <View key={activeTab.id} style={styles.stack}>
            {panel(activeTab)
              .filter(Boolean)
              .map((block, index) => (
                <Reveal key={index} step={index + 3}>
                  {block}
                </Reveal>
              ))}
          </View>
        ) : (
          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>
              Chưa có chặng nào để nhìn lại
            </Text>
            <Text style={styles.body}>
              Khi bạn bắt đầu kế hoạch 14 ngày, từng ngày bạn ghi cảm xúc sẽ
              hiện ở đây.
            </Text>
            <PrimaryButton
              label="Xem kế hoạch"
              onPress={() => router.push('/(user)/support-plan')}
              size="primary"
            />
          </View>
        )}
      </View>
    </FeatureScreen>
  )
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.panel,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg,
  },
  banner: {
    backgroundColor: colors.tealPale,
    borderRadius: radii.panel,
    gap: spacing.md,
    padding: spacing.lg,
  },
  cardTitle: {
    color: colors.tealDeep,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 24,
  },
  body: { color: colors.ink, fontSize: 15, lineHeight: 22 },
  notice: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.control,
    color: colors.inkSoft,
    fontSize: 14,
    lineHeight: 20,
    padding: spacing.md,
  },
  tabScroll: { flexGrow: 0 },
  tabList: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.control,
    flexDirection: 'row',
    gap: spacing.xs,
    padding: spacing.xs,
  },
  indicator: {
    backgroundColor: colors.surface,
    borderRadius: 9,
    bottom: spacing.xs,
    left: 0,
    position: 'absolute',
    top: spacing.xs,
  },
  tab: {
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: spacing.md,
  },
  tabText: { color: colors.inkSoft, fontSize: 14, lineHeight: 20 },
  tabTextOn: { color: colors.tealDeep, fontWeight: '600' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choice: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: spacing.md,
  },
  choiceOn: { backgroundColor: colors.tealPale, borderColor: colors.teal },
  choiceText: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  choiceTextOn: { color: colors.tealDeep, fontWeight: '600' },
  skeletonCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.panel,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg,
  },
  bar: { backgroundColor: colors.surfaceSoft, borderRadius: 8, height: 16 },
})
