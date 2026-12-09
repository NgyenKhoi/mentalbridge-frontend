'use client'

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowLeft,
  CalendarDays,
  Check,
  PanelRight,
  RotateCw,
  UserRound,
  X,
} from 'lucide-react'

import {
  appointmentCreditLabel,
  appointmentModalityLabel,
  appointmentStatusLabel,
} from '@/features/appointments/model/appointment-view'
import { sessionSummaryBrowserClient } from '@/features/appointments/api/session-summary-browser-client'
import type { SessionSummary } from '@/lib/consultation/session-summary-validation'
import SessionThread from './SessionThread'
import {
  sessionFullDate,
  sessionMinutes,
  sessionShortDate,
  sessionTimeRange,
} from './messages-format'
import { isUpcoming, type ExpertGroup } from './messages-model'
import { VIEWER_COPY, type MessagesViewer } from './messages-viewer'
import styles from './messages.module.css'

// Below 768px the info column is a sheet over the chat, so it starts closed there.
const NARROW_QUERY = '(max-width: 768px)'
function subscribeNarrow(onChange: () => void) {
  const query = window.matchMedia?.(NARROW_QUERY)
  query?.addEventListener('change', onChange)
  return () => query?.removeEventListener('change', onChange)
}
const isNarrowViewport = () =>
  window.matchMedia?.(NARROW_QUERY).matches ?? false

type SummaryState =
  | { status: 'loading'; summary: null }
  | { status: 'failed'; summary: null; retrying?: boolean }
  | { status: 'ready'; summary: SessionSummary | null }

function useSessionSummary(appointmentId: string, viewer: MessagesViewer) {
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<
    { id: string; attempt: number } & SummaryState
  >()
  useEffect(() => {
    let cancelled = false
    sessionSummaryBrowserClient
      .list(appointmentId, viewer)
      .then(
        (r): SummaryState => ({
          status: 'ready',
          summary: r.items?.[0] ?? null,
        }),
        (): SummaryState => ({ status: 'failed', summary: null }),
      )
      .then((state) => {
        if (!cancelled) setLoaded({ id: appointmentId, attempt, ...state })
      })
    return () => {
      cancelled = true
    }
  }, [appointmentId, attempt, viewer])
  // Fail closed: never show one session's summary next to another session.
  const current = loaded?.id === appointmentId ? loaded : undefined
  const state: SummaryState =
    current && current.attempt === attempt
      ? current
      : current?.status === 'failed'
        ? { status: 'failed', summary: null, retrying: true }
        : { status: 'loading', summary: null }
  return { ...state, retry: () => setAttempt((n) => n + 1) }
}

export default function ExpertConversation({
  group,
  initialSelectedId,
  urlAppointmentId,
  now,
  onSelect,
  viewer = 'USER',
}: Readonly<{
  group: ExpertGroup
  viewer?: MessagesViewer
  initialSelectedId: string
  /** `?appointmentId=` as the URL has it now; a change from outside re-selects. */
  urlAppointmentId: string | null
  now: number
  onSelect: (appointmentId: string) => void
}>) {
  const narrow = useSyncExternalStore(
    subscribeNarrow,
    isNarrowViewport,
    () => false,
  )
  const reduce = useReducedMotion()
  const [selectedId, setSelectedId] = useState(initialSelectedId)
  const [seenUrlId, setSeenUrlId] = useState(urlAppointmentId)
  if (urlAppointmentId !== seenUrlId) {
    setSeenUrlId(urlAppointmentId)
    if (
      urlAppointmentId &&
      group.sessions.some((s) => s.id === urlAppointmentId)
    ) {
      setSelectedId(urlAppointmentId)
    }
  }
  const [railFilter, setRailFilter] = useState<'all' | 'upcoming'>('all')
  const [infoOverride, setInfoOverride] = useState<boolean | null>(null)
  const infoOpen = infoOverride ?? !narrow

  const selected =
    group.sessions.find((s) => s.id === selectedId) ?? group.latest
  const copy = VIEWER_COPY[viewer]
  const summaryState = useSessionSummary(selected.id, viewer)
  const summary = summaryState.summary
  const focusAfterSummaryRetry = useRef(false)
  const retrySummary = () => {
    if (summaryState.status === 'failed' && summaryState.retrying) return
    focusAfterSummaryRetry.current = true
    summaryState.retry()
  }

  const railSessions = useMemo(
    () =>
      railFilter === 'upcoming'
        ? group.sessions.filter((s) => isUpcoming(s, now))
        : group.sessions,
    [group.sessions, railFilter, now],
  )
  const upcomingTotal = group.upcomingCount

  const infoHeading = useRef<HTMLHeadingElement>(null)
  const focusInfo = useRef(false)
  useEffect(() => {
    if (infoOpen && focusInfo.current) {
      focusInfo.current = false
      infoHeading.current?.focus()
    }
  }, [infoOpen])
  const summaryRetrying =
    summaryState.status === 'failed' && summaryState.retrying
  useEffect(() => {
    if (!focusAfterSummaryRetry.current) return
    if (summaryState.status === 'ready') infoHeading.current?.focus()
    // A retry that fails again ends here too, so a later load cannot steal focus.
    if (summaryState.status === 'ready' || !summaryRetrying)
      focusAfterSummaryRetry.current = false
  }, [summaryState.status, summaryRetrying])
  const setInfo = (open: boolean) => {
    focusInfo.current = open
    setInfoOverride(open)
  }

  const choose = (id: string) => {
    if (id === selectedId) return
    setSelectedId(id)
    onSelect(id)
    // On a phone the info sheet covers the chat; picking another session closes it.
    if (narrow) setInfoOverride(false)
  }

  const nextSessionHref = `/specialists?specialist=${encodeURIComponent(group.id)}`
  const steps = summary?.agreedNextSteps ?? []
  const note =
    summary?.specialistNoteForUser || summary?.progressSummary || null

  const info = (
    <>
      <div className={styles.infoHead}>
        <h2 ref={infoHeading} tabIndex={-1}>
          Thông tin buổi hẹn
        </h2>
        <button
          type="button"
          className={styles.iconBtn}
          onClick={() => setInfo(false)}
          aria-label="Đóng thông tin buổi hẹn"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <section className={styles.infoBlock}>
        <h3>Thời gian tư vấn</h3>
        <div className={styles.infoTime}>{sessionTimeRange(selected)}</div>
        <div className={styles.infoMuted}>
          {sessionFullDate(selected)} ({sessionMinutes(selected)} phút)
        </div>
        <div className={styles.infoMuted}>
          Hình thức:{' '}
          <strong>{appointmentModalityLabel(selected.modality)}</strong>
        </div>
        <div className={styles.infoMuted}>
          {appointmentCreditLabel(selected)}
        </div>
      </section>
      <section className={styles.infoBlock}>
        <h3>Tóm tắt phiên</h3>
        {summaryState.status === 'loading' ? (
          <div className={styles.infoMuted} role="status">
            Đang tải tóm tắt…
          </div>
        ) : summaryState.status === 'failed' ? (
          <div className={styles.infoRetry}>
            <div className={styles.infoMuted} role="alert">
              Chưa tải được tóm tắt và bước tiếp theo.
            </div>
            <button
              type="button"
              aria-disabled={summaryState.retrying ?? false}
              aria-busy={summaryState.retrying ?? false}
              onClick={retrySummary}
            >
              <RotateCw size={14} aria-hidden="true" />
              {summaryState.retrying ? 'Đang tải lại…' : 'Thử lại'}
            </button>
          </div>
        ) : note ? (
          <div className={styles.infoText}>{note}</div>
        ) : (
          <div className={styles.infoMuted}>{copy.noSummary}</div>
        )}
      </section>
      {summaryState.status === 'ready' && (
        <section className={styles.infoBlock}>
          <h3>Bước tiếp theo</h3>
          {steps.length > 0 ? (
            <ol className={styles.steps}>
              {steps.map((step) => (
                <li key={step.id}>
                  {step.state === 'COMPLETED' && (
                    <Check size={14} aria-label="Đã xong" />
                  )}
                  <div>{step.title}</div>
                </li>
              ))}
            </ol>
          ) : (
            <div className={styles.infoMuted}>Chưa có bước tiếp theo.</div>
          )}
        </section>
      )}
    </>
  )

  const duration = reduce ? 0 : 0.26
  const infoMotion = narrow
    ? {
        initial: { y: '100%' },
        animate: { y: 0 },
        exit: { y: '100%' },
      }
    : {
        initial: { width: 0, opacity: 0 },
        animate: { width: 320, opacity: 1 },
        exit: { width: 0, opacity: 0 },
      }

  return (
    <div
      className={styles.conversation}
      data-testid="expert-conversation"
      data-info-open={infoOpen || undefined}
    >
      <header className={`${styles.convHeader} ${styles.rise}`}>
        <Link href={copy.base} className={styles.btnSecondary}>
          <ArrowLeft size={15} aria-hidden="true" />
          <span>{copy.back}</span>
        </Link>
        <div className={styles.convIdentity}>
          <div className={styles.avatarMd} aria-hidden="true">
            {group.initials}
          </div>
          <div className={styles.convName}>
            <h1 title={group.name}>{group.name}</h1>
            <div>{group.sessions.length} buổi tư vấn</div>
          </div>
        </div>
        <div className={styles.convActions}>
          <button
            type="button"
            className={styles.btnSecondary}
            aria-expanded={infoOpen}
            aria-controls="messages-info"
            onClick={() => setInfo(!infoOpen)}
          >
            <PanelRight size={15} aria-hidden="true" />
            <span>{infoOpen ? 'Ẩn thông tin' : 'Thông tin buổi hẹn'}</span>
          </button>
          {viewer === 'SPECIALIST' ? (
            <Link
              href={`/specialist/clients?appointmentId=${encodeURIComponent(selected.id)}`}
              className={styles.btnPrimary}
            >
              <UserRound size={15} aria-hidden="true" />
              <span>Hồ sơ khách hàng</span>
            </Link>
          ) : (
            <Link href={nextSessionHref} className={styles.btnPrimary}>
              <CalendarDays size={15} aria-hidden="true" />
              <span>Đặt buổi tiếp theo</span>
            </Link>
          )}
        </div>
      </header>

      <div className={styles.convBody}>
        <nav
          className={`${styles.rail} ${styles.rise}`}
          aria-label="Lịch sử các buổi"
        >
          <div className={styles.railHead}>
            <h2>Lịch sử các buổi ({group.sessions.length})</h2>
            {upcomingTotal > 0 && (
              <div
                role="group"
                aria-label="Lọc các buổi"
                className={styles.segmented}
              >
                {(
                  [
                    ['all', 'Tất cả'],
                    ['upcoming', 'Sắp diễn ra'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={railFilter === id}
                    onClick={() => setRailFilter(id)}
                    className={styles.segment}
                    data-active={railFilter === id || undefined}
                  >
                    {railFilter === id && (
                      <motion.span
                        layoutId="messages-rail-pill"
                        className={styles.segmentPill}
                        transition={{ duration: 0.22 }}
                      />
                    )}
                    <span className={styles.segmentLabel}>{label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <ul className={styles.railList}>
            {railSessions.map((session) => (
              <li key={session.id}>
                <button
                  type="button"
                  className={styles.railItem}
                  aria-current={session.id === selected.id ? 'true' : undefined}
                  onClick={() => choose(session.id)}
                >
                  <div className={styles.railWhen}>
                    {sessionShortDate(session)} · {sessionTimeRange(session)}
                  </div>
                  <div
                    className={styles.railStatus}
                    data-tone={isUpcoming(session, now) ? 'upcoming' : 'done'}
                  >
                    {appointmentStatusLabel(session, viewer)}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className={styles.threadColumn}>
          <div className={styles.threadHead}>
            <div className={styles.threadDate}>
              {sessionFullDate(selected)} · {sessionTimeRange(selected)} ·{' '}
              {sessionMinutes(selected)} phút
            </div>
            <div
              className={styles.railStatus}
              data-tone={isUpcoming(selected, now) ? 'upcoming' : 'done'}
            >
              {appointmentStatusLabel(selected, viewer)}
            </div>
          </div>
          <motion.div
            key={selected.id}
            className={styles.threadSwap}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduce ? 0 : 0.18 }}
          >
            <SessionThread
              appointment={selected}
              viewer={viewer}
              counterpartName={group.name}
            />
          </motion.div>
        </div>

        <AnimatePresence initial={false}>
          {infoOpen && narrow && (
            <motion.div
              key="backdrop"
              className={styles.infoBackdrop}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration }}
              onClick={() => setInfo(false)}
            />
          )}
          {infoOpen && (
            <motion.aside
              key="info"
              id="messages-info"
              className={styles.info}
              aria-label="Thông tin buổi hẹn"
              {...infoMotion}
              transition={{ duration, ease: [0.16, 1, 0.3, 1] }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setInfo(false)
              }}
            >
              <div className={styles.infoInner}>{info}</div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
