'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@/lib/api/api-error'
import { Dialog } from '@/components/ui/Dialog'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Skeleton } from '@/components/ui/Skeleton'
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  LockKeyhole,
  MessageSquare,
  Send,
  X,
} from 'lucide-react'
import type { AppointmentChatEligibility } from '@/lib/consultation/consultation-validation'
import {
  createCheckInCommand,
  createHeartbeatCommand,
  createMessageCommand,
  createSocketIoFactory,
  createSubscribeCommand,
  RealtimeTransport,
  type ConnectionState,
  type ServerEventV1,
} from '@/lib/realtime'
import {
  chatEligibility,
  chatHistory,
  removeChatMessage,
  reportChatMessage,
  socketCredential,
  type ChatReportReason,
  type ChatMessage,
} from '../api/chat-browser-client'
import { mergeAppointmentChatMessages } from '../model/chat-messages'
import { ChatMessageMenu } from './ChatMessageMenu'
import styles from './AppointmentChatPanel.module.css'
import thread from './SpecialistChatView.module.css'

const reportReasons: readonly (readonly [ChatReportReason, string])[] = [
  ['HARASSMENT', 'Quấy rối'],
  ['PRIVACY_CONCERN', 'Lo ngại quyền riêng tư'],
  ['SELF_HARM_OR_CRISIS_CONCERN', 'Lo ngại an toàn'],
  ['SPAM', 'Tin rác'],
  ['SEXUAL_OR_VIOLENT_CONTENT', 'Nội dung bạo lực hoặc tình dục'],
  ['OTHER', 'Lý do khác'],
]

const phaseText: Record<AppointmentChatEligibility['phase'], string> = {
  NOT_AVAILABLE: 'Lịch hẹn này chưa đủ điều kiện mở chat.',
  TOO_EARLY: 'Phòng chờ sẽ mở trước giờ hẹn 10 phút.',
  WAITING: 'Bạn đang ở phòng chờ. Gửi tin nhắn sẽ mở đúng giờ hẹn.',
  ACTIVE: 'Buổi chat đang diễn ra.',
  ENDED_PROCESSING:
    'Buổi chat đã kết thúc. Hệ thống đang tổng hợp bằng chứng tham gia.',
  COMPLETED: 'Buổi chat đã hoàn thành và credit đã được sử dụng.',
  USER_NO_SHOW: 'Buổi chat kết thúc với kết quả người dùng không tham gia.',
  SPECIALIST_NO_SHOW:
    'Buổi chat kết thúc với kết quả chuyên gia không tham gia.',
  BOTH_NO_SHOW: 'Buổi chat kết thúc vì cả hai bên không tham gia.',
  INSUFFICIENT_EVIDENCE:
    'Chưa đủ bằng chứng để xác nhận buổi chat đã hoàn thành.',
  EVIDENCE_REVIEW:
    'Dữ liệu tham gia đã được chuyển sang trạng thái cần đối soát.',
  CANCELLED: 'Lịch hẹn đã bị hủy. Lịch sử hiện chỉ đọc.',
  RESCHEDULED: 'Lịch hẹn đã được đổi. Lịch sử của lịch cũ hiện chỉ đọc.',
}

const creditText: Record<AppointmentChatEligibility['creditState'], string> = {
  HELD: 'Credit đang được giữ trong lúc buổi hẹn được xử lý.',
  CONSUMED: 'Credit đã được sử dụng cho buổi tư vấn hoàn thành.',
  FORFEITED: 'Credit đã bị trừ theo kết quả người dùng không tham gia.',
  AVAILABLE: 'Credit đã được hoàn lại để bạn có thể đặt lịch khác.',
  REVOKED: 'Credit đã bị thu hồi khi chủ gói hủy đăng ký.',
}

const phaseLabel: Record<AppointmentChatEligibility['phase'], string> = {
  NOT_AVAILABLE: 'Chưa mở',
  TOO_EARLY: 'Sắp diễn ra',
  WAITING: 'Phòng chờ',
  ACTIVE: 'Đang diễn ra',
  ENDED_PROCESSING: 'Đang xử lý',
  COMPLETED: 'Đã hoàn thành',
  USER_NO_SHOW: 'Người dùng vắng mặt',
  SPECIALIST_NO_SHOW: 'Chuyên gia vắng mặt',
  BOTH_NO_SHOW: 'Hai bên vắng mặt',
  INSUFFICIENT_EVIDENCE: 'Chưa đủ dữ liệu',
  EVIDENCE_REVIEW: 'Cần đối soát',
  CANCELLED: 'Đã hủy',
  RESCHEDULED: 'Đã đổi lịch',
}

function sessionPresentation(
  eligibility: AppointmentChatEligibility,
  timezone: string,
) {
  const start = new Date(eligibility.scheduledStartAt)
  const end = new Date(eligibility.scheduledEndAt)
  const server = new Date(eligibility.serverTime)
  const time = (value: Date) =>
    new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: timezone,
    }).format(value)
  const date = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: timezone,
  }).format(start)
  const totalMinutes = Math.max(1, (end.getTime() - start.getTime()) / 60_000)
  const elapsedMinutes = Math.max(
    0,
    Math.min(totalMinutes, (server.getTime() - start.getTime()) / 60_000),
  )
  const remainingMinutes = Math.max(0, Math.ceil(totalMinutes - elapsedMinutes))

  return {
    range: `${time(start)} – ${time(end)}`,
    date,
    totalMinutes: Math.round(totalMinutes),
    elapsedMinutes: Math.floor(elapsedMinutes),
    remainingMinutes,
    progress: Math.round((elapsedMinutes / totalMinutes) * 100),
    endTime: time(end),
    startTime: time(start),
    // The waiting room opens 10 minutes before the start.
    openTime: time(new Date(start.getTime() - 10 * 60_000)),
  }
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'BS'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[parts.length - 2][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function AppointmentChatPanel({
  appointmentId,
  viewerRole = 'USER',
  embedded = false,
  bare = false,
  timelineLabel,
  specialistName = 'Chuyên gia',
  clientName = 'Khách hàng',
  timezone = 'Asia/Ho_Chi_Minh',
  onBackToInbox,
}: {
  appointmentId: string
  viewerRole?: 'USER' | 'SPECIALIST'
  embedded?: boolean
  /** Inside the messages page: the page owns the header and the info drawer, so only the thread renders, in the same look as an ended session. */
  bare?: boolean
  timelineLabel?: string
  specialistName?: string
  /** The client name a specialist sees; Consultation has none, so the caller supplies it from Care. */
  clientName?: string
  timezone?: string
  onBackToInbox?: () => void
}) {
  const [eligibility, setEligibility] = useState<AppointmentChatEligibility>()
  const [connection, setConnection] = useState<ConnectionState>()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  // undefined until a first page is read. Later refreshes must not move it back.
  // shortcut: over 100 messages missed between two reads leave a gap until reopened.
  const [olderCursor, setOlderCursor] = useState<string | null>()
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [content, setContent] = useState('')
  const [error, setError] = useState('')
  const [errorDismissed, setErrorDismissed] = useState(false)
  const [showSessionDetails, setShowSessionDetails] = useState(
    viewerRole !== 'SPECIALIST',
  )
  const [wideSessionDetails, setWideSessionDetails] = useState(false)
  const [refreshing, setRefreshing] = useState(true)
  const [sending, setSending] = useState(false)
  const [checkingIn, setCheckingIn] = useState(false)
  const [followingLive, setFollowingLive] = useState(true)
  const [messageToDelete, setMessageToDelete] = useState<ChatMessage | null>(
    null,
  )
  const [messageToReport, setMessageToReport] = useState<ChatMessage | null>(
    null,
  )
  const [reportReason, setReportReason] = useState<ChatReportReason | ''>('')
  const [reportContext, setReportContext] = useState('')
  const [reportError, setReportError] = useState('')
  const [moderatingMessageId, setModeratingMessageId] = useState<string>()
  const [moderationNotice, setModerationNotice] = useState('')
  const transportRef = useRef<RealtimeTransport | undefined>(undefined)
  const messagesRef = useRef<HTMLElement | null>(null)
  const detailsButtonRef = useRef<HTMLButtonElement>(null)
  const refreshSequence = useRef(0)
  const decisionRef = useRef<AppointmentChatEligibility | undefined>(undefined)
  const commandBusy = useRef({ send: false, checkIn: false })
  const moderationKeys = useRef(new Map<string, string>())
  const followMessages = useRef(true)
  const composingRef = useRef(false)
  const checkInCommandId = useRef<string | undefined>(undefined)
  const pendingSend = useRef<
    | {
        command: ReturnType<typeof createMessageCommand>
        draft: string
        timer: number
      }
    | undefined
  >(undefined)
  const retrySend = useRef<
    | { command: ReturnType<typeof createMessageCommand>; draft: string }
    | undefined
  >(undefined)
  const isSpecialist = viewerRole === 'SPECIALIST'
  const restoreDetailsFocus = useCallback(() => detailsButtonRef.current, [])
  const finishPendingSend = useCallback(
    (acknowledged: boolean, failure?: string) => {
      const pending = pendingSend.current
      if (!pending) return
      window.clearTimeout(pending.timer)
      pendingSend.current = undefined
      commandBusy.current.send = false
      setSending(false)
      if (acknowledged) {
        retrySend.current = undefined
        setContent((current) => (current === pending.draft ? '' : current))
        followMessages.current = true
        setFollowingLive(true)
      } else {
        setError(
          failure ??
            'Chưa gửi được tin nhắn. Bản nháp vẫn được giữ; vui lòng thử lại.',
        )
      }
    },
    [],
  )

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const media = window.matchMedia(
      isSpecialist ? '(min-width: 1440px)' : '(min-width: 1280px)',
    )
    const update = () => {
      setWideSessionDetails(media.matches)
      if (!media.matches) setShowSessionDetails(false)
    }
    const timer = window.setTimeout(() => {
      update()
      setShowSessionDetails(media.matches)
    }, 0)
    media.addEventListener?.('change', update)
    return () => {
      window.clearTimeout(timer)
      media.removeEventListener?.('change', update)
    }
  }, [isSpecialist])

  const applyDecision = useCallback((decision: AppointmentChatEligibility) => {
    decisionRef.current = decision
    setEligibility(decision)
    if (!decision.historyAllowed) {
      setMessages([])
      setOlderCursor(undefined)
    }
  }, [])

  const mergeMessages = useCallback((incoming: readonly ChatMessage[]) => {
    setMessages((current) => mergeAppointmentChatMessages(current, incoming))
  }, [])

  const mergeNewestPage = useCallback(
    (page: Awaited<ReturnType<typeof chatHistory>>) => {
      mergeMessages(page.items)
      setOlderCursor((current) =>
        current !== undefined ? current : page.hasMore ? page.nextCursor : null,
      )
    },
    [mergeMessages],
  )

  const refresh = useCallback(async () => {
    const sequence = ++refreshSequence.current
    setRefreshing(true)
    let decision: AppointmentChatEligibility
    try {
      decision = await chatEligibility(appointmentId, 'history')
      if (sequence !== refreshSequence.current) return undefined
      applyDecision(decision)
      setError('')
    } catch (caught) {
      if (sequence !== refreshSequence.current) return undefined
      const denied = caught instanceof ApiError && caught.status === 404
      // A failed poll is not a revoked room: keep the last decision and transcript.
      if (!denied && decisionRef.current) {
        setRefreshing(false)
        setError('Không thể cập nhật phòng chat. Vui lòng thử lại.')
        return undefined
      }
      decisionRef.current = undefined
      finishPendingSend(false)
      setEligibility(undefined)
      setMessages([])
      setOlderCursor(undefined)
      setRefreshing(false)
      setError(
        denied
          ? 'Bạn không có quyền truy cập phòng chat này.'
          : 'Không thể cập nhật phòng chat. Vui lòng thử lại.',
      )
      return undefined
    }
    if (decision.historyAllowed) {
      try {
        const page = await chatHistory(decision.conversationId)
        if (
          sequence !== refreshSequence.current ||
          !decisionRef.current?.historyAllowed
        )
          return undefined
        mergeNewestPage(page)
      } catch {
        if (sequence !== refreshSequence.current) return undefined
        setError(
          'Không thể đồng bộ lịch sử chat. Bạn vẫn có thể thử kết nối lại.',
        )
      }
    }
    if (sequence === refreshSequence.current) setRefreshing(false)
    return decision
  }, [appointmentId, applyDecision, mergeNewestPage, finishPendingSend])

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0)
    const timer = window.setInterval(() => void refresh(), 15_000)
    return () => {
      window.clearTimeout(initial)
      window.clearInterval(timer)
      refreshSequence.current += 1
      decisionRef.current = undefined
      if (pendingSend.current) window.clearTimeout(pendingSend.current.timer)
    }
  }, [refresh])

  useEffect(() => {
    if (!eligibility?.subscribeAllowed || transportRef.current) return
    const conversationId = eligibility.conversationId
    let socketEndpoint = window.location.origin
    // One renewal per ready session, so a refused new credential cannot spin.
    let renewed = false
    const transport = new RealtimeTransport({
      socketFactory: (handshake) =>
        createSocketIoFactory(socketEndpoint)(handshake),
      credentialProvider: async () => {
        try {
          const credential = await socketCredential()
          socketEndpoint = credential.endpoint
          return {
            status: 'available' as const,
            credential: {
              accessToken: credential.accessToken,
              expiresAtEpochMs: Date.parse(credential.expiresAt),
            },
          }
        } catch {
          return {
            status: 'unavailable' as const,
            reason: 'Không thể cấp quyền kết nối chat.',
          }
        }
      },
      eligibility: {
        check: async (conversationId, operation) => {
          try {
            const current = await chatEligibility(conversationId, operation)
            applyDecision(current)
            const allowed =
              operation === 'subscribe'
                ? current.subscribeAllowed
                : operation === 'send'
                  ? current.sendAllowed
                  : operation === 'history'
                    ? current.historyAllowed
                    : current.checkInAllowed
            return allowed ? 'eligible' : 'denied'
          } catch {
            return 'unavailable'
          }
        },
      },
      history: {
        recover: async (conversationId) => {
          try {
            const page = await chatHistory(conversationId)
            if (decisionRef.current?.historyAllowed) mergeNewestPage(page)
            return {
              status: 'recovered' as const,
              boundary: {},
              count: page.items.length,
            }
          } catch {
            return {
              status: 'unavailable' as const,
              reason: 'Không thể đồng bộ lịch sử.',
            }
          }
        },
      },
      onState: (state) => {
        setConnection(state)
        if (state.phase === 'ready') renewed = false
        // The access token ran out mid-session: connect again with a new one.
        else if (state.phase === 'authentication-expired' && !renewed) {
          renewed = true
          transport.connect()
        }
      },
      onEvent: (event: ServerEventV1) => {
        if (
          event.eventType === 'message.created' &&
          decisionRef.current?.historyAllowed
        ) {
          mergeMessages([event.payload])
          const pending = pendingSend.current?.command
          if (
            pending?.commandType === 'message.send' &&
            pending.payload.clientMessageId === event.payload.clientMessageId
          )
            finishPendingSend(true)
        }
      },
      onAcknowledgement: (acknowledgement) => {
        if (acknowledgement.commandId === checkInCommandId.current) {
          checkInCommandId.current = undefined
          void refresh()
        }
        if (
          acknowledgement.commandId === pendingSend.current?.command.commandId
        )
          finishPendingSend(true)
      },
      onError: (issue) => {
        if (pendingSend.current) finishPendingSend(false)
        if (!issue.retryable)
          setError('Phiên chat không thể tiếp tục ở trạng thái hiện tại.')
      },
    })
    transportRef.current = transport
    transport.connect()
    void transport.subscribe(
      conversationId,
      createSubscribeCommand(conversationId),
    )
    const resume = () => transport.resume()
    window.addEventListener('online', resume)
    return () => {
      window.removeEventListener('online', resume)
      transport.stop()
      if (transportRef.current === transport) transportRef.current = undefined
    }
  }, [
    eligibility?.conversationId,
    eligibility?.subscribeAllowed,
    mergeMessages,
    mergeNewestPage,
    applyDecision,
    finishPendingSend,
    refresh,
  ])

  useEffect(() => {
    if (eligibility && !eligibility.subscribeAllowed && transportRef.current) {
      transportRef.current.stop()
      transportRef.current = undefined
      setConnection(undefined)
    }
  }, [eligibility])

  async function loadOlder() {
    if (!eligibility || !olderCursor || loadingOlder) return
    setLoadingOlder(true)
    try {
      const page = await chatHistory(eligibility.conversationId, olderCursor)
      if (!decisionRef.current?.historyAllowed) return
      // Stay where the reader is instead of jumping to the newest message.
      followMessages.current = false
      setFollowingLive(false)
      mergeMessages(page.items)
      setOlderCursor(page.hasMore ? page.nextCursor : null)
    } catch {
      setError('Chưa tải được tin nhắn cũ hơn. Vui lòng thử lại.')
    } finally {
      setLoadingOlder(false)
    }
  }

  async function send() {
    const draft = content
    const text = content.trim()
    if (
      !text ||
      !eligibility?.sendAllowed ||
      !transportRef.current ||
      commandBusy.current.send
    )
      return
    commandBusy.current.send = true
    setSending(true)
    const command =
      retrySend.current?.draft === draft
        ? retrySend.current.command
        : createMessageCommand(eligibility.conversationId, text)
    retrySend.current = { command, draft }
    pendingSend.current = {
      command,
      draft,
      timer: window.setTimeout(
        () =>
          finishPendingSend(
            false,
            'Chưa nhận được xác nhận gửi tin. Bản nháp vẫn được giữ; kiểm tra lịch sử trước khi thử lại.',
          ),
        10_000,
      ),
    }
    try {
      const result = await transportRef.current.sendMessage(
        eligibility.conversationId,
        command,
      )
      // "sent" means dispatched, not acknowledged. Keep the draft until an ACK/event.
      if (result !== 'sent') {
        finishPendingSend(false)
        await refresh()
        setError(
          'Chưa gửi được tin nhắn. Bản nháp vẫn được giữ; hãy kiểm tra kết nối rồi thử lại.',
        )
      }
    } catch {
      finishPendingSend(false)
    }
  }

  async function checkIn() {
    if (
      !eligibility?.checkInAllowed ||
      eligibility.participantCheckedIn ||
      commandBusy.current.checkIn ||
      !transportRef.current
    )
      return
    commandBusy.current.checkIn = true
    setCheckingIn(true)
    const command = createCheckInCommand(eligibility.conversationId)
    checkInCommandId.current = command.commandId
    try {
      const result = await transportRef.current.checkIn(
        eligibility.conversationId,
        command,
      )
      if (result === 'sent') await refresh()
      else setError('Không thể ghi nhận điểm danh. Vui lòng thử lại.')
    } catch {
      setError('Không thể ghi nhận điểm danh. Vui lòng thử lại.')
    } finally {
      commandBusy.current.checkIn = false
      setCheckingIn(false)
    }
  }

  async function deleteMessage(message: ChatMessage) {
    if (!eligibility || moderatingMessageId) return
    setModeratingMessageId(message.messageId)
    setModerationNotice('')
    const fingerprint = `DELETE_MESSAGE:${message.messageId}`
    const idempotencyKey =
      moderationKeys.current.get(fingerprint) ?? crypto.randomUUID()
    moderationKeys.current.set(fingerprint, idempotencyKey)
    try {
      const result = await removeChatMessage(
        eligibility.conversationId,
        message.messageId,
        idempotencyKey,
      )
      if (result.messageId !== message.messageId)
        throw new Error('Delete receipt identity mismatch')
      setMessages((current) =>
        current.map((item) =>
          item.messageId === result.messageId
            ? {
                ...item,
                content: null,
                state: 'DELETED',
                deletedAt: result.deletedAt,
              }
            : item,
        ),
      )
      moderationKeys.current.delete(fingerprint)
      setModerationNotice('Tin nhắn của bạn đã được xóa.')
    } catch {
      setError('Chưa thể xóa tin nhắn. Nội dung hiện tại vẫn được giữ nguyên.')
    } finally {
      setModeratingMessageId(undefined)
      setMessageToDelete(null)
    }
  }

  async function reportMessage(
    message: ChatMessage,
    reason: ChatReportReason,
    context: string,
  ) {
    if (!eligibility || moderatingMessageId) return
    setModeratingMessageId(message.messageId)
    setModerationNotice('')
    setReportError('')
    const fingerprint = `REPORT_MESSAGE:${message.messageId}:${reason}:${context}`
    const idempotencyKey =
      moderationKeys.current.get(fingerprint) ?? crypto.randomUUID()
    moderationKeys.current.set(fingerprint, idempotencyKey)
    try {
      await reportChatMessage(
        eligibility.conversationId,
        message.messageId,
        idempotencyKey,
        reason,
        context || undefined,
      )
      moderationKeys.current.delete(fingerprint)
      setModerationNotice('Báo cáo đã được gửi để xem xét.')
      setMessageToReport(null)
    } catch {
      // The dialog stays open, so the reason shows there and a retry reuses the same key.
      setReportError(
        'Chưa gửi được báo cáo. Tin nhắn chưa bị thay đổi, bạn thử lại nhé.',
      )
    } finally {
      setModeratingMessageId(undefined)
    }
  }

  useEffect(() => {
    if (
      !eligibility?.subscribeAllowed ||
      (connection?.phase !== 'ready' && connection?.phase !== 'degraded')
    )
      return
    const timer = window.setInterval(() => {
      const transport = transportRef.current
      if (transport) void transport.heartbeat(createHeartbeatCommand())
    }, 15_000)
    return () => window.clearInterval(timer)
  }, [connection?.phase, eligibility?.subscribeAllowed])

  useEffect(() => {
    const container = messagesRef.current
    if (container && followMessages.current)
      container.scrollTop = container.scrollHeight
  }, [messages])

  useEffect(() => {
    const timer = window.setTimeout(() => setErrorDismissed(false), 0)
    return () => window.clearTimeout(timer)
  }, [error, connection?.issue])

  const reconnecting =
    eligibility?.subscribeAllowed === true &&
    (connection?.phase === 'reconnecting' ||
      connection?.phase === 'resubscribing')
  const connectionFailure =
    eligibility?.subscribeAllowed === true &&
    connection?.issue &&
    (connection.phase === 'disconnected' ||
      connection.phase === 'authentication-expired')
      ? 'Không thể duy trì kết nối chat. Vui lòng tải lại để thử lại.'
      : ''
  const displayedError = errorDismissed ? '' : error || connectionFailure
  const session = eligibility
    ? sessionPresentation(eligibility, timezone)
    : null
  const viewerAccountId = eligibility
    ? viewerRole === 'SPECIALIST'
      ? eligibility.specialistAccountId
      : eligibility.userAccountId
    : null
  const counterpartLabel =
    viewerRole === 'SPECIALIST' ? clientName : 'Chuyên gia'
  const quickReplies =
    viewerRole === 'SPECIALIST'
      ? [
          'Chào bạn, hôm nay bạn muốn chia sẻ điều gì?',
          'Chào bạn, bạn đã sẵn sàng bắt đầu buổi chat chưa?',
        ]
      : [
          'Chào chuyên gia, mình đã sẵn sàng bắt đầu.',
          'Chào chuyên gia, cảm ơn bạn đã đồng hành cùng mình hôm nay.',
        ]

  const sessionDetails =
    eligibility && session ? (
      <>
        <header className={styles.detailsHeader}>
          <h2 id="appointment-details-title">
            <CalendarDays size={20} aria-hidden="true" />
            Thông tin buổi hẹn
          </h2>
          {isSpecialist && (
            <button
              type="button"
              className={styles.refreshButton}
              aria-label="Đóng thông tin buổi hẹn"
              onClick={() => setShowSessionDetails(false)}
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </header>
        <div className={styles.sessionSchedule}>
          <span className={styles.detailsEyebrow}>Thời gian tư vấn</span>
          <strong className={styles.sessionTime}>{session.range}</strong>
          <p className={styles.sessionDate}>{session.date}</p>
          <div
            className={styles.progress}
            role="progressbar"
            aria-valuenow={session.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Thời gian buổi hẹn đã trôi qua"
          >
            <i style={{ width: `${session.progress}%` }} />
          </div>
          <div className={styles.progressLabels}>
            <span>Đã qua {session.elapsedMinutes} phút</span>
            <span>Tổng {session.totalMinutes} phút</span>
          </div>
        </div>
        <dl className={styles.sessionFacts}>
          <div>
            <dt>Hình thức</dt>
            <dd>Chat trong ứng dụng</dd>
          </div>
          <div>
            <dt>Trạng thái</dt>
            <dd>{phaseLabel[eligibility.phase]}</dd>
          </div>
          <div>
            <dt>{isSpecialist ? 'Điểm danh của bạn' : 'Điểm danh'}</dt>
            <dd>
              {eligibility.participantCheckedIn
                ? 'Đã xác nhận'
                : 'Chưa xác nhận'}
            </dd>
          </div>
        </dl>
        <div className={styles.creditState}>
          <LockKeyhole size={20} aria-hidden="true" />
          <div>
            <strong>Quyền lợi buổi hẹn</strong>
            <p>
              {isSpecialist
                ? creditText[eligibility.creditState].replaceAll(
                    'Credit',
                    'Buổi tư vấn',
                  )
                : creditText[eligibility.creditState]}
            </p>
          </div>
        </div>
        {isSpecialist && eligibility.phase !== 'COMPLETED' && (
          <div className={styles.detailsLinks}>
            <Link
              href={`/specialist/clients?appointmentId=${encodeURIComponent(appointmentId)}`}
            >
              Xem chuẩn bị khách hàng
            </Link>
          </div>
        )}
      </>
    ) : null

  const notices = (
    <>
      {reconnecting && (
        <div className={styles.notice}>
          Đang kết nối lại và đồng bộ tin nhắn…
        </div>
      )}
      {displayedError && (
        <div className={styles.error} role="alert">
          <span>{displayedError}</span>
          <div>
            <button type="button" onClick={() => void refresh()}>
              Thử lại
            </button>
            <button
              type="button"
              onClick={() => setErrorDismissed(true)}
              aria-label="Đóng thông báo lỗi"
            >
              ×
            </button>
          </div>
        </div>
      )}
      {moderationNotice && (
        <div className={styles.notice} role="status">
          {moderationNotice}
        </div>
      )}
    </>
  )

  const attendance = eligibility?.checkInAllowed ? (
    <section
      className={`${styles.attendance} ${bare ? styles.attendanceInline : ''}`}
      aria-label="Điểm danh buổi tư vấn"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {eligibility.participantCheckedIn ? (
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        ) : (
          <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3zM9 12l2 2 4-4" />
        )}
      </svg>
      <div>
        <strong>
          {eligibility.participantCheckedIn
            ? 'Đã ghi nhận điểm danh'
            : 'Xác nhận bạn đã tham gia'}
        </strong>
        <p>
          Hệ thống chỉ ghi nhận thông tin tham gia, không dùng nội dung chat để
          đánh giá mức tham gia.
        </p>
      </div>
      <button
        type="button"
        onClick={() => void checkIn()}
        disabled={eligibility.participantCheckedIn || checkingIn}
      >
        {eligibility.participantCheckedIn
          ? 'Đã điểm danh'
          : checkingIn
            ? 'Đang ghi nhận…'
            : 'Xác nhận tham gia'}
      </button>
    </section>
  ) : null

  function messageMenu(message: ChatMessage, own: boolean) {
    // A deleted message from the other side stays reportable: realtime keeps its content for the admin review.
    if (
      own
        ? message.state !== 'VISIBLE'
        : message.state !== 'VISIBLE' && message.state !== 'DELETED'
    )
      return null
    return (
      <ChatMessageMenu
        action={own ? 'delete' : 'report'}
        busy={moderatingMessageId === message.messageId}
        onSelect={() => {
          if (own) setMessageToDelete(message)
          else {
            setReportReason('')
            setReportContext('')
            setReportError('')
            setMessageToReport(message)
          }
        }}
      />
    )
  }

  const appendReply = (reply: string) =>
    setContent((current) =>
      (current.trim() ? `${current.trimEnd()} ${reply}` : reply).slice(0, 4000),
    )

  const olderMessages = olderCursor && (
    <div className={thread.emptyNoteActions}>
      <button
        type="button"
        disabled={loadingOlder}
        onClick={() => void loadOlder()}
      >
        {loadingOlder ? 'Đang tải tin cũ hơn…' : 'Xem tin nhắn cũ hơn'}
      </button>
    </div>
  )

  const reportTitleId = 'chat-report-title'
  const deleteConfirm = (
    <>
      <Dialog
        open={messageToReport !== null}
        onOpenChange={(next) => {
          if (!next && !moderatingMessageId) setMessageToReport(null)
        }}
        labelledBy={reportTitleId}
        className={styles.reportDialog}
      >
        <form
          className={styles.reportForm}
          onSubmit={(event) => {
            event.preventDefault()
            if (messageToReport && reportReason)
              void reportMessage(
                messageToReport,
                reportReason,
                reportContext.trim(),
              )
          }}
        >
          <h2 id={reportTitleId}>Báo cáo tin nhắn</h2>
          <fieldset disabled={Boolean(moderatingMessageId)}>
            <legend>Lý do báo cáo</legend>
            {reportReasons.map(([value, label]) => (
              <label key={value}>
                <input
                  type="radio"
                  name="chat-report-reason"
                  value={value}
                  checked={reportReason === value}
                  onChange={() => setReportReason(value)}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <label className={styles.reportContext}>
            Điều bạn muốn quản trị viên biết (không bắt buộc)
            <textarea
              value={reportContext}
              maxLength={1000}
              rows={3}
              disabled={Boolean(moderatingMessageId)}
              onChange={(event) => setReportContext(event.target.value)}
            />
          </label>
          {reportError ? (
            <p className={styles.reportError} role="alert">
              {reportError}
            </p>
          ) : !reportReason ? (
            <p className={styles.reportHint}>Chọn một lý do để gửi báo cáo.</p>
          ) : null}
          <div className={styles.reportActions}>
            <button
              type="button"
              disabled={Boolean(moderatingMessageId)}
              onClick={() => setMessageToReport(null)}
            >
              Hủy
            </button>
            <button
              type="submit"
              className={styles.reportSubmit}
              disabled={!reportReason || Boolean(moderatingMessageId)}
            >
              {moderatingMessageId ? 'Đang gửi…' : 'Gửi báo cáo'}
            </button>
          </div>
        </form>
      </Dialog>
      <ConfirmDialog
        request={
          messageToDelete
            ? {
                title: 'Xóa tin nhắn này?',
                description:
                  'Nội dung sẽ được thay bằng thông báo đã xóa và không thể khôi phục trong cuộc trò chuyện.',
                confirmLabel: 'Xóa tin nhắn',
                cancelLabel: 'Giữ lại',
                tone: 'danger',
                // The trigger goes away with the deleted bubble, so focus lands in the composer.
                restoreFocusTo: () =>
                  document.getElementById('appointment-chat-message'),
              }
            : null
        }
        onResolve={(confirmed) => {
          const target = messageToDelete
          if (confirmed && target) void deleteMessage(target)
          else setMessageToDelete(null)
        }}
      />
    </>
  )

  if (bare) {
    const phase = eligibility?.phase
    const userLabel = viewerRole === 'SPECIALIST' ? clientName : 'Bạn'
    const emptyNote = !eligibility
      ? {
          title: refreshing ? 'Đang mở phòng chat…' : 'Chưa mở được phòng chat',
          text: refreshing ? '' : 'Thử lại sau ít phút.',
        }
      : eligibility.sendAllowed
        ? {
            title: 'Chưa có tin nhắn',
            text: 'Gửi lời chào để bắt đầu buổi tư vấn.',
          }
        : phase === 'TOO_EARLY' && session
          ? {
              title: 'Phòng chat chưa mở',
              text: `Phòng chờ mở lúc ${session.openTime}, 10 phút trước buổi hẹn.`,
            }
          : phase === 'WAITING' && session
            ? {
                title: 'Bạn đang ở phòng chờ',
                text: `Có thể gửi tin nhắn từ ${session.startTime}.`,
              }
            : {
                title: 'Chưa có tin nhắn',
                text: phase
                  ? phaseText[phase].replaceAll('credit', 'buổi tư vấn')
                  : '',
              }

    return (
      <div className={thread.bareThread} data-purpose="live-chat-thread">
        {notices}
        <section
          ref={messagesRef}
          className={`${thread.messagesContainer} ${thread.customScroll}`}
          aria-live="polite"
          aria-label="Tin nhắn tư vấn"
          role="log"
          aria-busy={refreshing}
          onScroll={(event) => {
            const node = event.currentTarget
            const following =
              node.scrollHeight - node.scrollTop - node.clientHeight < 80
            followMessages.current = following
            setFollowingLive(following)
          }}
        >
          {timelineLabel && (
            <div className={thread.timelinePill}>
              <span className={thread.timelineText}>
                {timelineLabel}
                {phase === 'ACTIVE' && session
                  ? ` • còn ${session.remainingMinutes} phút`
                  : ''}
              </span>
            </div>
          )}
          {attendance}
          {olderMessages}
          {messages.length === 0 ? (
            <div
              className={thread.emptyNote}
              data-testid="chat-empty-state"
              role="status"
            >
              <span className={thread.emptyNoteIcon} aria-hidden="true">
                {eligibility?.sendAllowed || !eligibility ? (
                  <MessageSquare size={18} />
                ) : (
                  <Clock size={18} />
                )}
              </span>
              <strong>{emptyNote.title}</strong>
              {emptyNote.text && <p>{emptyNote.text}</p>}
              {eligibility?.sendAllowed && !isSpecialist && (
                <div className={thread.emptyNoteActions}>
                  {quickReplies.map((reply, index) => (
                    <button
                      key={reply}
                      type="button"
                      onClick={() => appendReply(reply)}
                    >
                      {index === 0 ? 'Gửi lời chào' : 'Xác nhận sẵn sàng'}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            messages.map((message) => {
              const own = message.senderId === viewerAccountId
              const fromSpecialist =
                message.senderId === eligibility?.specialistAccountId
              const name = fromSpecialist ? specialistName : userLabel
              const time = new Intl.DateTimeFormat('vi-VN', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
                timeZone: timezone,
              }).format(new Date(message.sentAt))
              const text =
                message.state === 'DELETED'
                  ? 'Tin nhắn này đã được xóa.'
                  : message.content
              // The viewer's own messages sit on the right on both sides of the conversation.
              return !own ? (
                <article
                  key={message.messageId}
                  className={thread.messageRowDoctor}
                  aria-label={own ? 'Tin nhắn của bạn' : `Tin nhắn từ ${name}`}
                >
                  <div className={thread.msgAvatarDoctor} aria-hidden="true">
                    {initials(name)}
                  </div>
                  <div className={thread.msgBodyDoctor}>
                    <div className={thread.msgHeaderDoctor}>
                      <span className={thread.msgAuthorDoctor}>{name}</span>
                      <time
                        className={thread.msgTime}
                        dateTime={message.sentAt}
                      >
                        {time}
                      </time>
                    </div>
                    <div className={styles.bubbleLine}>
                      <div className={thread.bubbleDoctor}>
                        <p className={thread.bubbleText}>{text}</p>
                      </div>
                      {messageMenu(message, own)}
                    </div>
                  </div>
                </article>
              ) : (
                <article
                  key={message.messageId}
                  className={thread.messageRowPatient}
                  aria-label={own ? 'Tin nhắn của bạn' : `Tin nhắn từ ${name}`}
                >
                  <div className={thread.msgBodyPatient}>
                    <div className={thread.msgHeaderPatient}>
                      <time
                        className={thread.msgTime}
                        dateTime={message.sentAt}
                      >
                        {time}
                      </time>
                      <span className={thread.msgAuthorPatient}>{name}</span>
                    </div>
                    <div className={styles.bubbleLine}>
                      {messageMenu(message, own)}
                      <div className={thread.bubblePatient}>
                        <p className={thread.bubbleText}>{text}</p>
                      </div>
                    </div>
                  </div>
                  <div className={thread.msgAvatarPatient} aria-hidden="true">
                    {initials(name)}
                  </div>
                </article>
              )
            })
          )}
        </section>
        {!followingLive && messages.length > 0 && (
          <button
            className={styles.jumpToLatest}
            type="button"
            onClick={() => {
              followMessages.current = true
              setFollowingLive(true)
              if (messagesRef.current)
                messagesRef.current.scrollTop = messagesRef.current.scrollHeight
            }}
          >
            Xuống tin nhắn mới nhất
          </button>
        )}
        <footer className={thread.chatFooter}>
          {isSpecialist && !eligibility?.sendAllowed ? (
            <div className={thread.readOnlyBanner}>
              <div className={thread.bannerText}>
                <LockKeyhole size={15} aria-hidden="true" />
                <span>
                  {refreshing && !eligibility
                    ? 'Đang kiểm tra quyền gửi tin…'
                    : eligibility
                      ? 'Cuộc trò chuyện hiện ở chế độ chỉ đọc.'
                      : 'Chưa xác định được quyền gửi tin. Hãy thử lại sau.'}
                </span>
              </div>
              {eligibility?.phase === 'COMPLETED' && (
                <Link
                  className={thread.btnSecondary}
                  href={`/specialist/clients?appointmentId=${encodeURIComponent(appointmentId)}`}
                >
                  Tạo bản tóm tắt
                </Link>
              )}
            </div>
          ) : (
            <form
              className={thread.composerForm}
              onSubmit={(event) => {
                event.preventDefault()
                void send()
              }}
            >
              <label htmlFor="appointment-chat-message" className="sr-only">
                Tin nhắn
              </label>
              {isSpecialist && eligibility?.sendAllowed && (
                <div className={styles.composerSuggestions}>
                  <span>Mẫu nhanh:</span>
                  {quickReplies.map((reply, index) => (
                    <button
                      type="button"
                      key={reply}
                      title={reply}
                      onClick={() => appendReply(reply)}
                    >
                      {index === 0 ? 'Chào đón ấm áp' : 'Xác nhận sẵn sàng'}
                    </button>
                  ))}
                </div>
              )}
              <div className={thread.composerInputRow}>
                <textarea
                  id="appointment-chat-message"
                  className={thread.composerTextarea}
                  value={content}
                  rows={1}
                  maxLength={4000}
                  onChange={(event) => setContent(event.target.value)}
                  onCompositionStart={() => {
                    composingRef.current = true
                  }}
                  onCompositionEnd={() => {
                    composingRef.current = false
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.key === 'Enter' &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing &&
                      !composingRef.current &&
                      event.keyCode !== 229
                    ) {
                      event.preventDefault()
                      void send()
                    }
                  }}
                  disabled={!eligibility?.sendAllowed || sending}
                  placeholder={
                    eligibility?.sendAllowed
                      ? 'Nhập tin nhắn… (Enter để gửi)'
                      : phase === 'TOO_EARLY' || phase === 'WAITING'
                        ? 'Có thể gửi tin khi buổi tư vấn bắt đầu'
                        : 'Khung chat hiện ở chế độ chỉ đọc'
                  }
                />
                <button
                  type="submit"
                  className={thread.sendBtn}
                  disabled={
                    !eligibility?.sendAllowed || !content.trim() || sending
                  }
                  aria-label="Gửi tin nhắn"
                >
                  <Send size={15} aria-hidden="true" />
                </button>
              </div>
              {sending && (
                <p className="sr-only" role="status">
                  Đang gửi tin nhắn…
                </p>
              )}
            </form>
          )}
        </footer>
        {deleteConfirm}
      </div>
    )
  }

  return (
    <div
      className={`${styles.page} ${embedded ? styles.embedded : ''} ${isSpecialist ? styles.specialist : ''}`}
      data-specialist-journey={isSpecialist ? 'chat' : undefined}
    >
      {!embedded && (
        <Link
          className={styles.backLink}
          href={
            viewerRole === 'SPECIALIST'
              ? '/specialist/appointments'
              : '/appointments'
          }
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Lịch hẹn
        </Link>
      )}
      <div
        className={`${styles.layout} ${showSessionDetails && eligibility && session && (!isSpecialist || wideSessionDetails) ? styles.withSessionDetails : ''}`}
      >
        <section className={styles.chat} aria-label="Cuộc trò chuyện">
          <header className={styles.chatHeader}>
            {onBackToInbox && (
              <button
                type="button"
                className={`${styles.refreshButton} ${styles.backToInbox}`}
                onClick={onBackToInbox}
                aria-label="Quay lại hộp thư"
              >
                <ArrowLeft size={20} aria-hidden="true" />
              </button>
            )}
            <span className={styles.avatar} aria-hidden="true">
              {counterpartLabel.slice(0, 1)}
            </span>
            <div className={styles.chatIdentity}>
              <div className={styles.chatTitleRow}>
                <strong tabIndex={-1} id="appointment-chat-title">
                  {counterpartLabel}
                </strong>
                {eligibility && (
                  <span
                    className={styles.phaseBadge}
                    data-phase={eligibility.phase}
                  >
                    <i /> {phaseLabel[eligibility.phase]}
                  </span>
                )}
              </div>
              <div className={styles.chatMeta}>
                {!isSpecialist && <h1>Phòng chat lịch hẹn</h1>}
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M21 12a8 8 0 0 1-11.8 7L4 20l1.2-4.4A8 8 0 1 1 21 12z" />
                </svg>
                <span>Chat trong ứng dụng</span>
                <span aria-hidden="true">·</span>
                {!isSpecialist && (
                  <p>
                    {eligibility
                      ? phaseText[eligibility.phase]
                      : 'Đang kiểm tra lịch hẹn…'}
                  </p>
                )}
              </div>
            </div>
            <div className={styles.chatActions}>
              {eligibility?.phase === 'ACTIVE' && session && (
                <div className={styles.timeRemaining}>
                  <strong>Còn {session.remainingMinutes} phút</strong>
                  <span>Kết thúc lúc {session.endTime}</span>
                </div>
              )}
              <button
                className={styles.refreshButton}
                type="button"
                onClick={() => void refresh()}
                disabled={refreshing}
                aria-label="Tải lại phòng chat"
                title="Tải lại"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
                </svg>
              </button>
              <button
                ref={detailsButtonRef}
                className={styles.refreshButton}
                type="button"
                onClick={() => setShowSessionDetails((visible) => !visible)}
                aria-controls="appointment-session-details"
                aria-expanded={showSessionDetails}
                aria-label={
                  showSessionDetails
                    ? 'Ẩn thông tin buổi hẹn'
                    : 'Hiện thông tin buổi hẹn'
                }
                title="Thông tin buổi hẹn"
                disabled={!eligibility}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 8h.01M11 12h1v4h1M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" />
                </svg>
              </button>
            </div>
          </header>
          {isSpecialist && eligibility && (
            <div className={styles.phaseNotice} data-phase={eligibility.phase}>
              <span
                className={styles.phaseBadge}
                data-phase={eligibility.phase}
              >
                {phaseLabel[eligibility.phase]}
              </span>
              <p>
                {phaseText[eligibility.phase].replaceAll(
                  'credit',
                  'buổi tư vấn',
                )}
              </p>
            </div>
          )}

          {notices}
          {attendance}

          <section
            ref={messagesRef}
            className={styles.messages}
            aria-live="polite"
            aria-label="Tin nhắn tư vấn"
            role="log"
            aria-busy={refreshing}
            onScroll={(event) => {
              const node = event.currentTarget
              const following =
                node.scrollHeight - node.scrollTop - node.clientHeight < 80
              followMessages.current = following
              setFollowingLive(following)
            }}
          >
            {olderMessages}
            {!eligibility && refreshing ? (
              <div className={styles.historySkeleton} role="status">
                <span>Đang kiểm tra phòng chat…</span>
                <Skeleton height={64} />
                <Skeleton height={90} />
                <Skeleton height={64} />
              </div>
            ) : !eligibility ? null : messages.length === 0 ? (
              <div className={styles.empty}>
                <svg viewBox="0 0 120 84" aria-hidden="true">
                  <path d="M4 84V50a56 56 0 0 1 112 0v34" />
                  <path d="M20 84V50a40 40 0 0 1 80 0v34" />
                  <path d="M36 84V50a24 24 0 0 1 48 0v34" />
                </svg>
                <h2>Chưa có tin nhắn trong lịch hẹn này</h2>
                <p>
                  {eligibility?.sendAllowed
                    ? 'Gửi lời chào để mở đầu buổi tư vấn.'
                    : eligibility?.phase === 'WAITING' ||
                        eligibility?.phase === 'TOO_EARLY'
                      ? 'Tin nhắn sẽ được mở khi buổi tư vấn bắt đầu.'
                      : 'Chưa có lịch sử tin nhắn được cấp quyền trong phiên này.'}
                </p>
                {eligibility?.sendAllowed && !isSpecialist && (
                  <div className={styles.quickReplies}>
                    {quickReplies.map((reply, index) => (
                      <button
                        key={reply}
                        type="button"
                        onClick={() =>
                          setContent((current) =>
                            (current.trim()
                              ? `${current.trimEnd()} ${reply}`
                              : reply
                            ).slice(0, 4000),
                          )
                        }
                      >
                        {index === 0 ? 'Gửi lời chào' : 'Xác nhận sẵn sàng'}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              messages.map((message) => {
                const own = message.senderId === viewerAccountId
                return (
                  <article
                    key={message.messageId}
                    className={`${styles.messageRow} ${own ? styles.own : ''}`}
                    aria-label={
                      own
                        ? 'Tin nhắn của bạn'
                        : `Tin nhắn từ ${counterpartLabel}`
                    }
                  >
                    <div className={styles.bubbleLine}>
                      {own && messageMenu(message, own)}
                      <p>
                        {message.state === 'DELETED'
                          ? 'Tin nhắn này đã được xóa.'
                          : message.content}
                      </p>
                      {!own && messageMenu(message, own)}
                    </div>
                    <time dateTime={message.sentAt}>
                      {new Intl.DateTimeFormat('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                        timeZone: timezone,
                      }).format(new Date(message.sentAt))}
                    </time>
                  </article>
                )
              })
            )}
          </section>
          {!followingLive && messages.length > 0 && (
            <button
              className={styles.jumpToLatest}
              type="button"
              onClick={() => {
                followMessages.current = true
                setFollowingLive(true)
                if (messagesRef.current)
                  messagesRef.current.scrollTop =
                    messagesRef.current.scrollHeight
              }}
            >
              Xuống tin nhắn mới nhất
            </button>
          )}

          {isSpecialist && !eligibility?.sendAllowed ? (
            <footer className={styles.readOnly}>
              <LockKeyhole size={18} aria-hidden="true" />
              <p>
                {refreshing && !eligibility
                  ? 'Đang kiểm tra quyền gửi tin…'
                  : eligibility
                    ? 'Cuộc trò chuyện hiện ở chế độ chỉ đọc.'
                    : 'Chưa xác định được quyền gửi tin. Hãy thử tải lại phòng chat.'}
              </p>
              {eligibility?.phase === 'COMPLETED' && (
                <Link
                  href={`/specialist/clients?appointmentId=${encodeURIComponent(appointmentId)}`}
                >
                  Tạo bản tóm tắt
                </Link>
              )}
            </footer>
          ) : (
            <form
              className={styles.composer}
              onSubmit={(event) => {
                event.preventDefault()
                void send()
              }}
            >
              <label htmlFor="appointment-chat-message">Tin nhắn</label>
              {isSpecialist && eligibility?.sendAllowed && (
                <div className={styles.composerSuggestions}>
                  <span>Mẫu nhanh:</span>
                  {quickReplies.map((reply, index) => (
                    <button
                      type="button"
                      key={reply}
                      title={reply}
                      onClick={() =>
                        setContent((current) =>
                          (current.trim()
                            ? `${current.trimEnd()} ${reply}`
                            : reply
                          ).slice(0, 4000),
                        )
                      }
                    >
                      {index === 0 ? 'Chào đón ấm áp' : 'Xác nhận sẵn sàng'}
                    </button>
                  ))}
                </div>
              )}
              <div className={styles.composerBox}>
                <textarea
                  id="appointment-chat-message"
                  value={content}
                  rows={1}
                  maxLength={4000}
                  onChange={(event) => setContent(event.target.value)}
                  onCompositionStart={() => {
                    composingRef.current = true
                  }}
                  onCompositionEnd={() => {
                    composingRef.current = false
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.key === 'Enter' &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing &&
                      !composingRef.current &&
                      event.keyCode !== 229
                    ) {
                      event.preventDefault()
                      void send()
                    }
                  }}
                  disabled={!eligibility?.sendAllowed || sending}
                  placeholder={
                    eligibility?.sendAllowed
                      ? 'Nhập tin nhắn…'
                      : 'Chat hiện ở chế độ chỉ đọc'
                  }
                />
                <button
                  type="submit"
                  disabled={
                    !eligibility?.sendAllowed || !content.trim() || sending
                  }
                  aria-label="Gửi tin nhắn"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
                  </svg>
                </button>
              </div>
              <p role={sending ? 'status' : undefined}>
                {sending
                  ? 'Đang gửi tin nhắn…'
                  : 'Enter để gửi, Shift + Enter để xuống dòng.'}
              </p>
            </form>
          )}
        </section>

        {eligibility &&
          session &&
          showSessionDetails &&
          (!isSpecialist || wideSessionDetails) && (
            <aside
              id="appointment-session-details"
              className={styles.sessionCard}
              aria-label="Thông tin buổi hẹn"
            >
              {sessionDetails}
            </aside>
          )}
      </div>
      {isSpecialist && (
        <Dialog
          open={Boolean(
            showSessionDetails && !wideSessionDetails && sessionDetails,
          )}
          onOpenChange={setShowSessionDetails}
          labelledBy="appointment-details-title"
          className={styles.infoDialog}
          restoreFocusTo={restoreDetailsFocus}
        >
          <section
            id="appointment-session-details"
            className={styles.sessionCard}
            aria-label="Thông tin buổi hẹn"
          >
            {!wideSessionDetails && sessionDetails}
          </section>
        </Dialog>
      )}
      {deleteConfirm}
    </div>
  )
}
