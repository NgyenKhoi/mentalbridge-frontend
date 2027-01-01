'use client'

import {
  ArrowRight,
  CheckCircle2,
  MessageCircle,
  RotateCcw,
} from 'lucide-react'
import Link from 'next/link'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'

import { ChapterCloseStep, type ChapterCloseDraft } from './ChapterCloseStep'
import { ConstellationSky } from './ConstellationSky'
import { DetailsDisclosure } from './DetailsDisclosure'
import { HelpfulList } from './HelpfulList'
import { ToldCard } from './ToldCard'
import {
  buildOverviewSections,
  buildWeekSections,
  formatChapterDateRange,
  getChapterComparison,
  getNextStepSpec,
  getOverviewScreeningRows,
  getTopHelpfulActivities,
  hasClosedChapters,
  isSparseChapter,
} from './lookBackLogic'
import type { ConnectionChoice, LookBackPayload } from './look-back-view-model'
import styles from './LookBackView.module.css'

export type LookBackLoadState = 'ready' | 'loading' | 'error'
export type CloseIntent = 'screening' | 'later'

type TabDescriptor =
  | { id: 'overview'; label: string }
  | { id: `chapter-${number}`; label: string; chapterNumber: number }
  | { id: 'running'; label: string }

const SCREENING_HREF = '/initial-check?purpose=reassessment'
/** The newest retake set beside the one before, with the self-report form. */
const COMPARISON_HREF = '/nhin-lai/so-sanh'
const EXPERT_HREF = '/specialists'
const NEXT_STEP_HREF = {
  PLAN: '/support-plan',
  SUPPORT: '/support-guides',
  CHECK_IN: '/dashboard',
} as const

const CONNECTION_OPTIONS: Array<{ id: ConnectionChoice; label: string }> = [
  { id: 'YES', label: 'Rồi' },
  { id: 'NOT_YET', label: 'Chưa' },
  { id: 'PREFER_NOT_SAY', label: 'Không muốn nói' },
]

type LookBackViewProps = Readonly<{
  data: LookBackPayload | null
  loadState: LookBackLoadState
  onRetry: () => void
  /** Saves the close-step answers; rejects with a user-facing message when it could not. */
  onSaveClose: (draft: ChapterCloseDraft, intent: CloseIntent) => Promise<void>
  onConnectionChange?: (chapterNumber: number, choice: ConnectionChoice) => void
  /** A chapter tab was opened; the container may load its window (insight, conversations). */
  onOpenChapter?: (chapterNumber: number) => void
  /** Open the close step on arrival (Home "Khép chặng" link). */
  startClosing?: boolean
  /** The saved closing answers are still being read; the close step waits for them. */
  reportPending?: boolean
}>

const PAGE_INTRO =
  'Một khoảng lặng để xem lại nhịp cảm xúc và những điều bạn đã tự ghi nhận.'

export function LookBackView({
  data,
  loadState,
  onRetry,
  onSaveClose,
  onConnectionChange,
  onOpenChapter,
  startClosing = false,
  reportPending = false,
}: LookBackViewProps) {
  const [dismissedDueBanner, setDismissedDueBanner] = useState(false)
  // null until the user opens or leaves the step; ?close=1 opens it once the due chặng is known.
  const [closingChoice, setClosing] = useState<boolean | null>(null)
  const closing =
    !reportPending && (closingChoice ?? (!!startClosing && !!data?.reviewDue))
  const [isSavingClose, setIsSavingClose] = useState(false)
  const [closeSaveError, setCloseSaveError] = useState<string | null>(null)
  const [activeTabId, setActiveTabId] = useState<string | null>(null)
  const tabListRef = useRef<HTMLDivElement | null>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [indicator, setIndicator] = useState({
    left: 0,
    width: 0,
    ready: false,
  })

  const tabs = useMemo<TabDescriptor[]>(() => {
    if (!data) return []
    const list: TabDescriptor[] = []
    if (hasClosedChapters(data))
      list.push({ id: 'overview', label: 'Từ lúc bắt đầu' })
    for (const ch of data.chapters)
      list.push({
        id: `chapter-${ch.number}`,
        label: `Chặng ${ch.number} · ${formatChapterDateRange(ch.startLocalDate, ch.endLocalDate)}`,
        chapterNumber: ch.number,
      })
    if (data.running)
      list.push({
        id: 'running',
        label: `Chặng ${data.running.number} · ${data.reviewDue ? 'đủ 14 ngày' : data.running.paused ? 'tạm dừng' : 'đang diễn ra'}`,
      })
    return list
  }, [data])
  const overviewSections = useMemo(
    () => (data ? buildOverviewSections(data) : []),
    [data],
  )

  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0]
  const activeTabIndex = activeTab
    ? tabs.findIndex((tab) => tab.id === activeTab.id)
    : -1

  useEffect(() => {
    if (closing) window.scrollTo({ top: 0 })
  }, [closing])

  useLayoutEffect(() => {
    const sync = () => {
      const button = tabRefs.current[activeTabIndex]
      if (!button) return
      setIndicator({
        left: button.offsetLeft,
        width: button.offsetWidth,
        ready: true,
      })
    }
    sync()
    const list = tabListRef.current
    if (!list) return
    const observer = new ResizeObserver(sync)
    observer.observe(list)
    return () => observer.disconnect()
  }, [activeTabIndex, tabs.length, loadState, closing])

  const selectTab = (nextId: string) => {
    if (nextId === activeTab?.id) return
    setActiveTabId(nextId)
    // A tab half hidden in the scrolling row on a phone slides fully into view.
    tabRefs.current[
      tabs.findIndex((tab) => tab.id === nextId)
    ]?.scrollIntoView?.({
      block: 'nearest',
      inline: 'nearest',
    })
    const next = tabs.find((tab) => tab.id === nextId)
    if (next && 'chapterNumber' in next) onOpenChapter?.(next.chapterNumber)
  }

  const onTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    if (tabs.length <= 1) return
    const target =
      event.key === 'ArrowRight'
        ? (idx + 1) % tabs.length
        : event.key === 'ArrowLeft'
          ? (idx - 1 + tabs.length) % tabs.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? tabs.length - 1
              : null
    if (target === null) return
    event.preventDefault()
    selectTab(tabs[target].id)
    tabRefs.current[target]?.focus()
  }

  const submitClose = async (draft: ChapterCloseDraft, intent: CloseIntent) => {
    setIsSavingClose(true)
    setCloseSaveError(null)
    try {
      await onSaveClose(draft, intent)
      if (intent === 'later') setClosing(false)
    } catch (error) {
      setCloseSaveError(
        error instanceof Error && error.message
          ? error.message
          : 'Chưa lưu được. Bạn thử lại nhé.',
      )
    } finally {
      setIsSavingClose(false)
    }
  }

  // Screen 2: the focused close step.
  if (closing && data?.reviewDue) {
    const due = data.reviewDue
    return (
      <ChapterCloseStep
        chapterNumber={due.chapterNumber}
        dateRangeLabel={formatChapterDateRange(
          due.startLocalDate,
          due.endLocalDate,
        )}
        initialValues={due.saved ?? undefined}
        isSaving={isSavingClose}
        saveError={closeSaveError}
        onDismissLater={() => {
          setCloseSaveError(null)
          setClosing(false)
        }}
        onSaveAndLater={(draft) => void submitClose(draft, 'later')}
        onContinueScreening={(draft) => void submitClose(draft, 'screening')}
        expertHref={EXPERT_HREF}
      />
    )
  }

  if (loadState === 'error' && !data) {
    return (
      <div className={styles.page}>
        <header
          className={styles.pageHeader}
          data-user-page-header
          data-user-page-heading
        >
          <span data-user-page-kicker>Hành trình 14 ngày</span>
          <h1 className={styles.pageTitle}>Nhìn lại</h1>
        </header>
        <section className={styles.errorCard} role="alert">
          <h2 className={styles.errorTitle}>Chưa tải được phần nhìn lại</h2>
          <p className={styles.errorMessage}>
            Kết nối vừa gián đoạn. Dữ liệu của bạn vẫn được giữ nguyên.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className={styles.duePrimaryButton}
          >
            <RotateCcw size={16} aria-hidden="true" />
            Thử lại
          </button>
        </section>
      </div>
    )
  }

  if (!data) {
    return (
      <div
        className={styles.page}
        aria-busy="true"
        aria-label="Đang tải trang Nhìn lại"
      >
        <header
          className={styles.pageHeader}
          data-user-page-header
          data-user-page-heading
        >
          <span data-user-page-kicker>Hành trình 14 ngày</span>
          <h1 className={styles.pageTitle}>Nhìn lại</h1>
          <p className={styles.pageSubtitle}>{PAGE_INTRO}</p>
        </header>
        <div className={styles.skeletonTabs} />
        <div className={styles.skeletonCard} style={{ minHeight: '240px' }}>
          <div className={styles.skeletonBar} style={{ width: '32%' }} />
          <div className={styles.skeletonBlock} />
        </div>
        <div className={styles.skeletonCard} style={{ minHeight: '240px' }}>
          <div className={styles.skeletonBar} style={{ width: '28%' }} />
          <div className={styles.skeletonBlock} />
          <div className={styles.skeletonBlock} />
        </div>
        <div role="status" className="sr-only">
          Đang tải phần nhìn lại…
        </div>
      </div>
    )
  }

  const nextStepSpec = getNextStepSpec(data.nextStep)
  const openClose = () => {
    setCloseSaveError(null)
    setClosing(true)
  }

  const expertCard = (
    <section
      aria-label="Gợi ý kết nối chuyên gia"
      className={styles.expertCard}
    >
      <div className={styles.expertCardText}>
        <h2 className={styles.expertCardTitle}>Trò chuyện với chuyên gia</h2>
        <p className={styles.expertCardSubtitle}>
          Bạn có thể đặt lịch nói chuyện riêng với chuyên gia khi cần.
        </p>
      </div>
      <Link href={EXPERT_HREF} className={styles.outlineActionButton}>
        <span>Xem chuyên gia</span>
        <ArrowRight
          size={15}
          className={styles.actionArrow}
          aria-hidden="true"
        />
      </Link>
    </section>
  )

  const nextStepCard = (
    <section aria-label="Bước tiếp theo" className={styles.nextStepCard}>
      <div>
        <h2 className={styles.nextStepTitle}>{nextStepSpec.title}</h2>
        <p className={styles.nextStepDesc}>{nextStepSpec.description}</p>
      </div>
      <Link
        href={NEXT_STEP_HREF[data.nextStep]}
        className={styles.outlineActionButton}
      >
        <span>{nextStepSpec.buttonLabel}</span>
        <ArrowRight
          size={15}
          className={styles.actionArrow}
          aria-hidden="true"
        />
      </Link>
    </section>
  )

  const partialNotice = (
    <p className={styles.partialNotice} role="status">
      Một phần dữ liệu chưa tải được.
    </p>
  )

  const renderTabContent = () => {
    if (!activeTab) return null
    if (activeTab.id === 'overview') {
      return (
        <div key="overview" className={styles.panelStage}>
          {overviewSections.length > 0 && (
            <ConstellationSky
              title="Bản đồ chòm sao từ lúc bắt đầu"
              sections={overviewSections}
              overview
              onOpenDay={onOpenChapter}
            />
          )}
          {data.professionalPointer && expertCard}
          <div className={styles.editorialGrid}>
            <div className={styles.primaryColumn}>
              <ToldCard
                mode="timeline"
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
                closePending={reportPending}
              />
            </div>
            <div className={styles.secondaryColumn}>
              {data.partial && partialNotice}
              <HelpfulList
                activities={getTopHelpfulActivities(data.chapters, 3)}
              />
              {nextStepCard}
            </div>
          </div>
          <DetailsDisclosure
            mode="overview"
            rows={getOverviewScreeningRows(data.baseline, data.chapters)}
          />
        </div>
      )
    }
    if (activeTab.id === 'running' && data.running) {
      return (
        <div key="running" className={styles.panelStage}>
          <ConstellationSky
            title={`Bản đồ chòm sao Chặng ${data.running.number}`}
            meta={[
              `Ngày ${data.running.currentDay}/${data.running.lengthDays}`,
              data.running.supportCompleted !== null &&
                `đã làm ${data.running.supportCompleted} việc trong kế hoạch`,
            ]
              .filter(Boolean)
              .join(', ')}
            sections={buildWeekSections(
              data.running.number,
              (data.running.days ?? []).slice(0, data.running.currentDay),
              { lengthDays: data.running.lengthDays },
            )}
          />
          {data.professionalPointer && expertCard}
          {data.partial && partialNotice}
          {nextStepCard}
        </div>
      )
    }
    if ('chapterNumber' in activeTab) {
      const chapter = data.chapters.find(
        (item) => item.number === activeTab.chapterNumber,
      )
      if (!chapter) return null
      const comparison = getChapterComparison(chapter)
      return (
        <div key={`ch-${chapter.number}`} className={styles.panelStage}>
          {chapter.days.length > 0 && (
            <ConstellationSky
              title={`Bản đồ chòm sao Chặng ${chapter.number}`}
              sections={buildWeekSections(chapter.number, chapter.days, {
                weekMood: chapter.weekMood,
              })}
              onOpenDay={onOpenChapter}
            />
          )}
          {isSparseChapter(chapter.days) && (
            <section aria-label="Ghi cảm xúc" className={styles.nextStepCard}>
              <p className={styles.nextStepDesc}>
                Chặng này có ít ngày ghi cảm xúc.
              </p>
              <Link
                href={NEXT_STEP_HREF.CHECK_IN}
                className={styles.outlineActionButton}
              >
                Ghi cảm xúc hôm nay
              </Link>
            </section>
          )}
          {data.professionalPointer && expertCard}
          <div className={styles.editorialGrid}>
            <div className={styles.primaryColumn}>
              <ToldCard mode="single" chapter={chapter} />
              {comparison && (
                <section
                  aria-label="Đối chiếu góc nhìn"
                  className={styles.comparisonCard}
                >
                  <span className={styles.comparisonMark} aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
                      <path
                        d="M3 9.5C6 7 9 7 12 9.5C15 12 18 12 21 9.5"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                      />
                      <path
                        d="M3 15.2C6 12.7 9 12.7 12 15.2C15 17.7 18 17.7 21 15.2"
                        stroke="currentColor"
                        strokeOpacity="0.55"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                  <div className={styles.comparisonBody}>
                    <h3 className={styles.comparisonLabel}>
                      Hai nguồn cạnh nhau
                    </h3>
                    <div className={styles.comparisonText}>
                      {comparison.text}
                    </div>
                  </div>
                </section>
              )}
              {nextStepCard}
            </div>
            <div className={styles.secondaryColumn}>
              {data.partial && partialNotice}
              <HelpfulList
                activities={chapter.helpfulActivities ?? []}
                insight={chapter.insight}
              />
              {onConnectionChange && (
                <section
                  aria-labelledby="connection-heading"
                  className={styles.connectionCard}
                >
                  <h2
                    id="connection-heading"
                    className={styles.connectionTitle}
                  >
                    Kết nối
                  </h2>
                  <p className={styles.connectionQuestion}>
                    Chặng này bạn đã trò chuyện thật lòng với ai chưa?
                  </p>
                  <div
                    className={styles.connectionOptions}
                    role="group"
                    aria-label="Trả lời về kết nối"
                  >
                    {CONNECTION_OPTIONS.map((option) => {
                      const selected = chapter.connected === option.id
                      return (
                        <button
                          key={option.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() =>
                            onConnectionChange(chapter.number, option.id)
                          }
                          className={`${styles.choiceButton} ${selected ? styles.choiceButtonActive : ''}`}
                        >
                          {option.label}
                        </button>
                      )
                    })}
                  </div>
                  {chapter.connected === 'NOT_YET' && (
                    <div className={styles.mamSuggestion}>
                      <p className={styles.mamSuggestionText}>
                        Nếu muốn bắt đầu bằng một tin nhắn nhẹ nhàng cho ai đó:
                      </p>
                      <Link
                        href="/ai-companion?draft=connect"
                        className={styles.outlineActionButton}
                      >
                        <MessageCircle size={15} aria-hidden="true" />
                        <span>Soạn tin nhắn cùng Mầm</span>
                      </Link>
                    </div>
                  )}
                </section>
              )}
            </div>
          </div>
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
          />
        </div>
      )
    }
    return null
  }

  const due = data.reviewDue
  return (
    <div className={styles.page}>
      <header
        className={styles.pageHeader}
        data-user-page-header
        data-user-page-heading
      >
        <span data-user-page-kicker>Hành trình 14 ngày</span>
        <h1 className={styles.pageTitle}>Nhìn lại</h1>
        <p className={styles.pageSubtitle}>{PAGE_INTRO}</p>
      </header>

      {due && !dismissedDueBanner && (
        <section aria-labelledby="look-back-due" className={styles.dueBanner}>
          <CheckCircle2
            size={28}
            aria-hidden="true"
            className={styles.dueDoneIcon}
          />
          <div className={styles.dueTextGroup}>
            <h2 id="look-back-due" className={styles.dueTitle}>
              {due.retakeDone
                ? `Bạn đã làm lại bài sàng lọc của chặng ${due.chapterNumber}`
                : `Bạn đã đi hết 14 ngày của chặng ${due.chapterNumber}`}
            </h2>
            <p className={styles.dueSubtitle}>
              {due.retakeDone
                ? 'Xem kết quả mới đặt cạnh lần trước và những gì bạn đã chia sẻ trong 14 ngày qua, rồi chọn bước tiếp theo.'
                : due.saved
                  ? 'Bạn đã ghi cảm nhận. Giờ hãy làm lại bài sàng lọc, khoảng 3 phút, để đặt kết quả mới cạnh lần trước.'
                  : 'Hãy làm lại bài sàng lọc, khoảng 3 phút, để đặt kết quả mới cạnh lần trước. Bạn sẽ ghi vài dòng cảm nhận trước.'}
            </p>
          </div>
          <div className={styles.dueActions}>
            {due.retakeDone ? (
              <Link href={COMPARISON_HREF} className={styles.duePrimaryButton}>
                Xem so sánh với lần trước
              </Link>
            ) : due.saved ? (
              <>
                <Link href={SCREENING_HREF} className={styles.duePrimaryButton}>
                  Làm lại bài sàng lọc
                </Link>
                <button
                  type="button"
                  onClick={openClose}
                  className={styles.dueSecondaryButton}
                >
                  Sửa cảm nhận
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={openClose}
                  disabled={reportPending}
                  className={styles.duePrimaryButton}
                >
                  Bắt đầu làm lại
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedDueBanner(true)}
                  className={styles.dueSecondaryButton}
                >
                  Để sau
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {data.pendingChoice && (
        <section
          aria-labelledby="look-back-choice"
          className={styles.dueBanner}
        >
          <div className={styles.dueTextGroup}>
            <h2 id="look-back-choice" className={styles.dueTitle}>
              Chặng {data.pendingChoice.chapterNumber} đã khép lại
            </h2>
            <p className={styles.dueSubtitle}>
              Bạn chọn giữ nguyên kế hoạch, điều chỉnh hay lập kế hoạch mới cho
              chặng tiếp theo.
            </p>
          </div>
          <div className={styles.dueActions}>
            <Link
              href="/support-plan?review=open"
              className={styles.duePrimaryButton}
            >
              Chọn kế hoạch tiếp theo
            </Link>
          </div>
        </section>
      )}

      {tabs.length > 1 && (
        <div className={styles.tabBarWrap}>
          <div
            ref={tabListRef}
            role="tablist"
            aria-label="Các chặng nhìn lại"
            className={styles.tabList}
          >
            {indicator.ready && (
              <span
                aria-hidden="true"
                className={styles.tabIndicator}
                style={{
                  width: `${indicator.width}px`,
                  transform: `translateX(${indicator.left}px)`,
                }}
              />
            )}
            {tabs.map((tab, idx) => {
              const selected = activeTab?.id === tab.id
              return (
                <button
                  key={tab.id}
                  ref={(element) => {
                    tabRefs.current[idx] = element
                  }}
                  type="button"
                  role="tab"
                  id={`lookback-tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`lookback-panel-${tab.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => selectTab(tab.id)}
                  onKeyDown={(event) => onTabKeyDown(event, idx)}
                  className={`${styles.tabButton} ${selected ? styles.tabButtonActive : ''}`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {activeTab ? (
        <div
          role={tabs.length > 1 ? 'tabpanel' : undefined}
          id={`lookback-panel-${activeTab.id}`}
          aria-labelledby={
            tabs.length > 1 ? `lookback-tab-${activeTab.id}` : undefined
          }
          tabIndex={tabs.length > 1 ? 0 : undefined}
          className={styles.tabPanel}
        >
          {renderTabContent()}
        </div>
      ) : (
        <section className={styles.errorCard}>
          <h2 className={styles.errorTitle}>Chưa có chặng nào để nhìn lại</h2>
          <p className={styles.errorMessage}>
            Khi bạn bắt đầu kế hoạch 14 ngày, từng ngày bạn ghi cảm xúc sẽ hiện
            ở đây.
          </p>
          <Link href="/support-plan" className={styles.duePrimaryButton}>
            Xem kế hoạch
          </Link>
        </section>
      )}
    </div>
  )
}
