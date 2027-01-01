'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, Clock, Lock, MessageSquare, RotateCw } from 'lucide-react'

import { Skeleton } from '@/components/ui/Skeleton'
import AppointmentChatPanel from '@/features/appointments/components/AppointmentChatPanel'
import { mergeAppointmentChatMessages } from '@/features/appointments/model/chat-messages'
import thread from '@/features/appointments/components/SpecialistChatView.module.css'
import {
  chatEligibility,
  chatHistory,
  type ChatMessage,
} from '@/features/appointments/api/chat-browser-client'
import type { Appointment } from '@/lib/consultation/consultation-validation'
import {
  messageClock,
  sessionFullDate,
  sessionTimeRange,
} from './messages-format'
import { initialsOf } from './messages-model'
import type { MessagesViewer } from './messages-viewer'
import styles from './messages.module.css'

type HistoryState =
  | { kind: 'loading' }
  | {
      kind: 'ready'
      messages: ChatMessage[]
      conversationId: string
      /** Set while the service holds earlier messages. */
      cursor: string | null
    }
  | { kind: 'empty' }
  | { kind: 'notOpen'; notice: string }
  | { kind: 'error' }

// The waiting room opens 10 minutes before the appointment (see AppointmentChatPanel).
function notOpenNotice(appointment: Appointment, scheduledStartAt: string) {
  const opensAt = Date.parse(scheduledStartAt) - 10 * 60_000
  if (!Number.isFinite(opensAt)) return 'Chưa có nội dung trò chuyện để xem.'
  const parts = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    hourCycle: 'h23',
    timeZone: appointment.timezone || 'Asia/Ho_Chi_Minh',
  }).formatToParts(opensAt)
  const part = (type: string) => parts.find((p) => p.type === type)?.value
  return `Phòng chat mở lúc ${part('hour')}:${part('minute')}, ${part('day')}/${part('month')}`
}

function useSessionHistory(appointment: Appointment, enabled: boolean) {
  const id = appointment.id
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<{
    id: string
    attempt: number
    state: HistoryState
  }>()

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    void (async () => {
      let state: HistoryState
      try {
        const eligibility = await chatEligibility(id, 'history')
        if (eligibility.historyAllowed && eligibility.conversationId) {
          const history = await chatHistory(eligibility.conversationId)
          state =
            history.items && history.items.length > 0
              ? {
                  kind: 'ready',
                  // The service answers newest first; a thread reads downwards.
                  messages: mergeAppointmentChatMessages([], history.items),
                  conversationId: eligibility.conversationId,
                  cursor: history.hasMore ? history.nextCursor : null,
                }
              : { kind: 'empty' }
        } else {
          state = {
            kind: 'notOpen',
            notice: notOpenNotice(appointment, eligibility.scheduledStartAt),
          }
        }
      } catch {
        state = { kind: 'error' }
      }
      if (!cancelled) setLoaded({ id, attempt, state })
    })()
    return () => {
      cancelled = true
    }
  }, [id, enabled, appointment, attempt])

  // Never paint another session's messages while this one loads.
  const state: HistoryState =
    loaded?.id === id && loaded.attempt === attempt
      ? loaded.state
      : { kind: 'loading' }

  // Keyed by session, so one session's progress never shows on the next.
  const [olderRead, setOlderRead] = useState<{
    id: string
    phase: 'idle' | 'loading' | 'error'
  }>()
  const older = olderRead?.id === id ? olderRead.phase : 'idle'
  async function loadOlder() {
    if (state.kind !== 'ready' || !state.cursor || older === 'loading') return
    setOlderRead({ id, phase: 'loading' })
    try {
      const page = await chatHistory(state.conversationId, state.cursor)
      // A page that arrives after a session switch belongs to nobody here.
      setLoaded((current) =>
        current?.id === id &&
        current.attempt === attempt &&
        current.state.kind === 'ready'
          ? {
              ...current,
              state: {
                ...current.state,
                messages: mergeAppointmentChatMessages(
                  current.state.messages,
                  page.items,
                ),
                cursor: page.hasMore ? page.nextCursor : null,
              },
            }
          : current,
      )
      setOlderRead({ id, phase: 'idle' })
    } catch {
      setOlderRead({ id, phase: 'error' })
    }
  }

  return {
    history: state,
    retry: () => setAttempt((n) => n + 1),
    older,
    loadOlder,
  }
}

const LIVE = ['CONFIRMED', 'IN_PROGRESS']
const ENDED = ['COMPLETED', 'SESSION_ENDED', 'CANCELLED']

export default function SessionThread({
  appointment,
  viewer = 'USER',
  counterpartName,
}: Readonly<{
  appointment: Appointment
  viewer?: MessagesViewer
  /** The client's name on the specialist side; the user side reads the specialist's from the appointment. */
  counterpartName?: string
}>) {
  // The specialist keeps the live panel after the session: it carries check-in and the summary link.
  const live = viewer === 'SPECIALIST' || LIVE.includes(appointment.status)
  const ended = ENDED.includes(appointment.status)
  const { history, retry, older, loadOlder } = useSessionHistory(
    appointment,
    !live,
  )
  const name = appointment.specialistDisplayName || 'Chuyên gia'
  const timeline = `Phiên tham vấn lúc ${sessionTimeRange(appointment)} • ${sessionFullDate(appointment)}`

  if (live) {
    return (
      <div className={styles.threadLive} data-purpose="live-chat">
        <AppointmentChatPanel
          key={appointment.id}
          appointmentId={appointment.id}
          viewerRole={viewer}
          timezone={appointment.timezone}
          specialistName={viewer === 'SPECIALIST' ? 'Bạn' : name}
          clientName={counterpartName}
          timelineLabel={timeline}
          embedded
          bare
        />
      </div>
    )
  }

  return (
    <div className={styles.threadHistory}>
      <div
        className={`${thread.messagesContainer} ${thread.customScroll}`}
        data-purpose="chat-messages-container"
      >
        <div className={thread.timelinePill}>
          <span className={thread.timelineText}>{timeline}</span>
        </div>

        {history.kind === 'loading' && (
          <div
            className={styles.threadSkeleton}
            data-testid="chat-loading-state"
            role="status"
            aria-label="Đang tải lịch sử hội thoại"
          >
            <Skeleton width="62%" height={44} />
            <Skeleton width="48%" height={44} className={styles.skeletonEnd} />
            <Skeleton width="56%" height={44} />
          </div>
        )}

        {history.kind === 'notOpen' && (
          <div
            className={thread.emptyNote}
            data-testid="chat-not-open-state"
            role="status"
          >
            <span className={thread.emptyNoteIcon} aria-hidden="true">
              <Clock size={18} />
            </span>
            <strong>{history.notice}</strong>
          </div>
        )}

        {history.kind === 'error' && (
          <div
            className={thread.emptyNote}
            data-testid="chat-error-state"
            role="alert"
          >
            <span className={thread.emptyNoteIcon} aria-hidden="true">
              <AlertCircle size={18} />
            </span>
            <strong>Chưa tải được lịch sử trò chuyện</strong>
            <p>Kiểm tra kết nối rồi thử lại.</p>
            <div className={styles.infoRetry}>
              <button
                type="button"
                onClick={retry}
                aria-label="Thử tải lại lịch sử trò chuyện"
              >
                <RotateCw size={14} aria-hidden="true" />
                Thử lại
              </button>
            </div>
          </div>
        )}

        {history.kind === 'empty' && (
          <div
            className={thread.emptyNote}
            data-testid="chat-empty-state"
            role="status"
          >
            <span className={thread.emptyNoteIcon} aria-hidden="true">
              <MessageSquare size={18} />
            </span>
            <strong>Buổi này không có tin nhắn nào</strong>
          </div>
        )}

        {history.kind === 'ready' && history.cursor && (
          <div className={thread.emptyNoteActions}>
            {older === 'error' && (
              <p role="alert">Chưa tải được tin nhắn cũ hơn.</p>
            )}
            <button
              type="button"
              disabled={older === 'loading'}
              onClick={() => void loadOlder()}
            >
              {older === 'loading'
                ? 'Đang tải tin cũ hơn…'
                : 'Xem tin nhắn cũ hơn'}
            </button>
          </div>
        )}

        {history.kind === 'ready' &&
          history.messages.map((message) => {
            const fromSpecialist =
              message.senderId === appointment.specialistAccountId
            const author = fromSpecialist ? name : 'Bạn'
            const clock = messageClock(appointment, message.sentAt)
            // A deleted message has no content (MB-694).
            const text = message.content ?? 'Tin nhắn này đã được xóa.'
            return fromSpecialist ? (
              <article
                key={message.messageId}
                className={thread.messageRowDoctor}
                aria-label={`Tin nhắn từ ${author}`}
              >
                <div className={thread.msgAvatarDoctor} aria-hidden="true">
                  {initialsOf(author)}
                </div>
                <div className={thread.msgBodyDoctor}>
                  <div className={thread.msgHeaderDoctor}>
                    <span className={thread.msgAuthorDoctor}>{author}</span>
                    <time className={thread.msgTime} dateTime={message.sentAt}>
                      {clock}
                    </time>
                  </div>
                  <div className={thread.bubbleDoctor}>
                    <p className={thread.bubbleText}>{text}</p>
                  </div>
                </div>
              </article>
            ) : (
              <article
                key={message.messageId}
                className={thread.messageRowPatient}
                aria-label="Tin nhắn của bạn"
              >
                <div className={thread.msgBodyPatient}>
                  <div className={thread.msgHeaderPatient}>
                    <time className={thread.msgTime} dateTime={message.sentAt}>
                      {clock}
                    </time>
                    <span className={thread.msgAuthorPatient}>{author}</span>
                  </div>
                  <div className={thread.bubblePatient}>
                    <p className={thread.bubbleText}>{text}</p>
                  </div>
                </div>
                <div className={thread.msgAvatarPatient} aria-hidden="true">
                  {initialsOf(author)}
                </div>
              </article>
            )
          })}
      </div>

      <div className={styles.readOnlyBar} role="note">
        <Lock size={15} aria-hidden="true" />
        <div>
          {ended
            ? 'Phiên đã kết thúc. Khung chat chỉ đọc.'
            : 'Khung chat chưa mở cho phiên này.'}
        </div>
      </div>
    </div>
  )
}
