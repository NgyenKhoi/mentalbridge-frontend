'use client'

import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CalendarX,
  CheckCircle2,
  Hourglass,
  MessageSquare,
  Radio,
  TimerOff,
  UserX,
  Video,
  XCircle,
  type LucideIcon,
} from 'lucide-react'

import type {
  Appointment,
  AppointmentHistoryEntry,
} from '@/lib/consultation/consultation-validation'
import {
  appointmentModalityLabel,
  appointmentStatusLabel,
  canOpenChat,
} from '../model/appointment-view'
import { AppointmentDisputePanel } from './AppointmentDisputePanel'
import { AppointmentRatingDialog } from './AppointmentRatingDialog'
import { ConsultationBriefEditor } from './ConsultationBriefEditor'
import { SessionSummaryPanel } from './SessionSummaryPanel'
import styles from './AppointmentDetailView.module.css'

type Tone = 'wait' | 'active' | 'live' | 'done' | 'stop' | 'muted'

const STATUS_LOOK: Record<
  Appointment['status'],
  { tone: Tone; icon: LucideIcon }
> = {
  REQUESTED: { tone: 'wait', icon: Hourglass },
  CONFIRMED: { tone: 'active', icon: CalendarCheck },
  IN_PROGRESS: { tone: 'live', icon: Radio },
  SESSION_ENDED: { tone: 'wait', icon: UserX },
  COMPLETED: { tone: 'done', icon: CheckCircle2 },
  REJECTED: { tone: 'stop', icon: XCircle },
  EXPIRED: { tone: 'muted', icon: TimerOff },
  CANCELLED: { tone: 'muted', icon: CalendarX },
}

const CREDIT_CHIP: Record<
  Appointment['creditState'],
  { label: string; tone: Tone }
> = {
  AVAILABLE: { label: 'Đã hoàn lại', tone: 'done' },
  HELD: { label: 'Đang giữ', tone: 'wait' },
  CONSUMED: { label: 'Đã dùng', tone: 'active' },
  FORFEITED: { label: 'Bị mất', tone: 'stop' },
  REVOKED: { label: 'Đã thu hồi', tone: 'muted' },
}

const ACTOR: Record<AppointmentHistoryEntry['actorType'], string> = {
  USER: 'Bạn',
  SPECIALIST: 'Chuyên gia',
  ADMIN: 'Quản trị viên',
  SYSTEM: 'Hệ thống',
}

const REASON: Record<AppointmentHistoryEntry['reason'], string> = {
  APPOINTMENT_REQUESTED: 'Gửi yêu cầu đặt lịch',
  USER_CANCELLED: 'Bạn hủy lịch',
  USER_RESCHEDULED: 'Bạn đổi sang lịch mới',
  OWNER_SUBSCRIPTION_CANCELLED: 'Gói đăng ký đã hủy',
  SPECIALIST_ACCEPTED: 'Chuyên gia nhận lịch',
  SPECIALIST_REJECTED: 'Chuyên gia không nhận lịch',
  DECISION_DEADLINE_EXPIRED: 'Quá hạn xác nhận',
  SPECIALIST_SUSPENDED: 'Chuyên gia tạm ngừng hoạt động',
  SESSION_ACTIVITY_OBSERVED: 'Phiên bắt đầu',
  SCHEDULED_WINDOW_ENDED: 'Hết thời gian phiên',
  EVIDENCE_REQUIREMENTS_MET: 'Xác nhận phiên đã diễn ra',
  SPECIALIST_VIDEO_END_CONFIRMED: 'Chuyên gia kết thúc cuộc gọi',
  VIDEO_MANUAL_REVIEW_REQUIRED: 'Chuyển sang xem xét thêm',
}

const CREDIT_OUTCOME: Record<
  NonNullable<Appointment['cancellationCreditOutcome']>,
  string
> = {
  RELEASED: 'Đã hoàn lại vào gói',
  FORFEITED: 'Không được hoàn lại (hủy dưới 24 giờ)',
  TRANSFERRED_TO_REPLACEMENT: 'Chuyển sang lịch mới',
  REVOKED: 'Thu hồi khi gói đăng ký bị hủy',
}

const ENDED = new Set<Appointment['status']>([
  'REJECTED',
  'EXPIRED',
  'CANCELLED',
])

function dateParts(value: string, timezone: string) {
  const date = new Date(value)
  return {
    day: new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: timezone,
    }).format(date),
    time: new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: timezone,
    }).format(date),
  }
}

function initials(name: string) {
  const parts = name
    .replace(/^[^ ]+\. /, '')
    .trim()
    .split(/\s+/)
  return (
    parts.length > 1
      ? parts[parts.length - 2][0] + parts[parts.length - 1][0]
      : name.slice(0, 2)
  ).toUpperCase()
}

function endedFacts(appointment: Appointment) {
  if (appointment.status === 'REJECTED')
    return { actor: 'Chuyên gia', at: appointment.decidedAt }
  if (appointment.status === 'EXPIRED')
    return { actor: 'Hệ thống', at: appointment.decidedAt }
  const actor =
    appointment.cancellationReason === 'SPECIALIST_SUSPENDED' ||
    appointment.cancellationReason === 'OWNER_SUBSCRIPTION_CANCELLED'
      ? 'Hệ thống'
      : appointment.cancellationActor === 'ADMIN'
        ? 'Quản trị viên'
        : appointment.cancellationReason === 'USER_RESCHEDULED'
          ? 'Bạn (đổi lịch)'
          : 'Bạn'
  return { actor, at: appointment.cancelledAt }
}

export function AppointmentDetailView({
  appointment,
  guidance,
  earlierAppointments,
  generatedAt,
  lateConfirmed,
  busy,
  cancelling,
  onReschedule,
  onCancel,
}: Readonly<{
  appointment: Appointment
  guidance: string
  earlierAppointments: readonly Appointment[]
  generatedAt: string
  lateConfirmed: boolean
  busy: boolean
  cancelling: boolean
  onReschedule: () => void
  onCancel: () => void
}>) {
  const { tone, icon: StatusIcon } = STATUS_LOOK[appointment.status]
  const tz = appointment.timezone || 'Asia/Ho_Chi_Minh'
  const start = dateParts(appointment.scheduledStartAt, tz)
  const end = dateParts(appointment.scheduledEndAt, tz)
  const requested = dateParts(appointment.requestedAt, tz)
  const deadline = dateParts(appointment.decisionDeadlineAt, tz)
  const credit = CREDIT_CHIP[appointment.creditState]
  const isVideo = appointment.modality === 'IN_APP_VIDEO'
  const live = ['CONFIRMED', 'IN_PROGRESS'].includes(appointment.status)
  const changeable = ['REQUESTED', 'CONFIRMED'].includes(appointment.status)
  const settled =
    Boolean(appointment.sessionSettledAt) &&
    ['SESSION_ENDED', 'COMPLETED'].includes(appointment.status)
  const videoHref = `/appointments/${encodeURIComponent(appointment.id)}/video`
  const chatHref = `/messages?appointmentId=${encodeURIComponent(appointment.id)}`
  const rebookHref = `/specialists?specialist=${encodeURIComponent(appointment.specialistAccountId)}`
  const history = [...appointment.history].sort(
    (left, right) => Date.parse(right.occurredAt) - Date.parse(left.occurredAt),
  )
  const ended = ENDED.has(appointment.status) ? endedFacts(appointment) : null

  return (
    <div className={styles.detail} id="appointment-from-reminder">
      <Link className={styles.back} href="/appointments">
        <ArrowLeft size={18} aria-hidden="true" />
        Tất cả lịch hẹn
      </Link>

      <section
        className={styles.hero}
        aria-labelledby="appointment-detail-heading"
      >
        <div className={styles.heroTop}>
          <div className={styles.identity}>
            <span className={styles.avatar} aria-hidden="true">
              {initials(appointment.specialistDisplayName)}
            </span>
            <div>
              <h1 id="appointment-detail-heading">
                {appointment.specialistDisplayName}
              </h1>
              <Link className={styles.inlineLink} href={rebookHref}>
                Xem hồ sơ chuyên gia
              </Link>
            </div>
          </div>
          <div className={styles.status}>
            <span className={styles.badge} data-tone={tone}>
              <StatusIcon size={16} aria-hidden="true" />
              {appointmentStatusLabel(appointment)}
            </span>
            <p>{guidance}</p>
          </div>
        </div>

        <dl className={styles.facts}>
          <div>
            <dt>Thời gian</dt>
            <dd>
              <strong>{start.day}</strong>
              <span>
                {start.time} – {end.time}
              </span>
            </dd>
          </div>
          <div>
            <dt>Hình thức</dt>
            <dd>
              <strong className={styles.withIcon}>
                {isVideo ? (
                  <Video size={17} aria-hidden="true" />
                ) : (
                  <MessageSquare size={17} aria-hidden="true" />
                )}
                {appointmentModalityLabel(appointment.modality)}
              </strong>
            </dd>
          </div>
          <div>
            <dt>Ngày đặt</dt>
            <dd>
              <strong>{requested.day}</strong>
              <span>{requested.time}</span>
            </dd>
          </div>
          {appointment.status === 'REQUESTED' && (
            <div data-tone="wait">
              <dt>Hạn chuyên gia xác nhận</dt>
              <dd>
                <strong>{deadline.day}</strong>
                <span>{deadline.time}</span>
              </dd>
            </div>
          )}
          <div>
            <dt>Buổi trong gói</dt>
            <dd>
              <span className={styles.chip} data-tone={credit.tone}>
                {credit.label}
              </span>
            </dd>
          </div>
        </dl>

        {lateConfirmed && (
          <p className={styles.warning}>
            <AlertTriangle size={18} aria-hidden="true" />
            Lịch hẹn diễn ra trong chưa đầy 24 giờ. Nếu hủy hoặc đổi lúc này,
            buổi trong gói sẽ không được hoàn lại.
          </p>
        )}

        <div className={styles.actions}>
          {isVideo && live && (
            <Link
              className={styles.primary}
              href={videoHref}
              aria-label={`Mở phòng tư vấn với ${appointment.specialistDisplayName}, buổi ${start.day} ${start.time}`}
            >
              <Video size={18} aria-hidden="true" />
              Mở phòng tư vấn
            </Link>
          )}
          {!isVideo && live && canOpenChat(appointment) && (
            <Link className={styles.primary} href={chatHref}>
              <MessageSquare size={18} aria-hidden="true" />
              Mở tin nhắn
            </Link>
          )}
          {isVideo &&
            ['SESSION_ENDED', 'COMPLETED'].includes(appointment.status) && (
              <Link
                className={styles.secondary}
                href={videoHref}
                aria-label={`Xem phiên tư vấn video với ${appointment.specialistDisplayName}, buổi ${start.day} ${start.time}`}
              >
                <Video size={18} aria-hidden="true" />
                Xem phiên tư vấn video
              </Link>
            )}
          {!live && canOpenChat(appointment) && (
            <Link className={styles.secondary} href={chatHref}>
              <MessageSquare size={18} aria-hidden="true" />
              Xem lại tin nhắn
            </Link>
          )}
          {changeable && (
            <>
              {/* aria-disabled, not disabled, so focus stays on the button during a cancel. */}
              <button
                type="button"
                className={
                  appointment.status === 'REQUESTED'
                    ? styles.primary
                    : styles.secondary
                }
                onClick={() => !busy && onReschedule()}
                aria-disabled={busy}
              >
                Đổi lịch
              </button>
              <button
                type="button"
                className={styles.danger}
                onClick={() => !busy && onCancel()}
                aria-disabled={busy}
                aria-busy={cancelling}
              >
                Hủy lịch
              </button>
            </>
          )}
          {appointment.replacedByAppointmentId && (
            <Link
              className={styles.primary}
              href={`/appointments/${encodeURIComponent(appointment.replacedByAppointmentId)}`}
            >
              Xem lịch thay thế
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          )}
          {ended && (
            <Link
              className={
                appointment.replacedByAppointmentId
                  ? styles.secondary
                  : styles.primary
              }
              href={rebookHref}
            >
              Đặt lịch khác
            </Link>
          )}
        </div>
        {appointment.replacesAppointmentId && (
          <p className={styles.note}>
            Lịch này thay cho một lịch cũ.{' '}
            <Link
              className={styles.inlineLink}
              href={`/appointments/${encodeURIComponent(appointment.replacesAppointmentId)}`}
            >
              Xem lịch cũ
            </Link>
          </p>
        )}
      </section>

      <div className={styles.grid}>
        <div className={styles.main}>
          {appointment.status === 'CONFIRMED' && (
            <section className={styles.block}>
              <ConsultationBriefEditor
                key={appointment.id}
                appointmentId={appointment.id}
                scheduledStartAt={appointment.scheduledStartAt}
                earlierAppointments={earlierAppointments}
              />
            </section>
          )}

          {appointment.status === 'COMPLETED' && (
            <SessionSummaryPanel
              appointmentId={appointment.id}
              viewer="USER"
              defaultOpen
            />
          )}

          {appointment.status === 'COMPLETED' && (
            <section className={styles.block} aria-labelledby="detail-rating">
              <div className={styles.blockRow}>
                <div>
                  <h2 id="detail-rating">Đánh giá chuyên gia</h2>
                  <p>Phản hồi của bạn giúp chuyên gia đồng hành tốt hơn.</p>
                </div>
                <AppointmentRatingDialog appointment={appointment} />
              </div>
            </section>
          )}

          {settled && (
            <section className={styles.block} aria-labelledby="detail-dispute">
              <h2 id="detail-dispute">Báo lỗi buổi tư vấn</h2>
              <p>
                Nếu kết quả phiên chưa đúng, có sự cố kỹ thuật hoặc thái độ
                chuyên gia chưa phù hợp, bạn có thể báo lỗi trong 24 giờ sau khi
                có kết quả.
              </p>
              <AppointmentDisputePanel
                appointment={appointment}
                role="USER"
                generatedAt={generatedAt}
              />
            </section>
          )}

          {ended && (
            <section className={styles.block} aria-labelledby="detail-ended">
              <h2 id="detail-ended">
                {appointment.status === 'CANCELLED'
                  ? 'Thông tin hủy lịch'
                  : 'Lịch hẹn không diễn ra'}
              </h2>
              <dl className={styles.facts}>
                <div>
                  <dt>Thực hiện bởi</dt>
                  <dd>
                    <strong>{ended.actor}</strong>
                  </dd>
                </div>
                {ended.at && (
                  <div>
                    <dt>Thời điểm</dt>
                    <dd>
                      <strong>{dateParts(ended.at, tz).day}</strong>
                      <span>{dateParts(ended.at, tz).time}</span>
                    </dd>
                  </div>
                )}
                <div>
                  <dt>Buổi trong gói</dt>
                  <dd>
                    <strong>
                      {appointment.cancellationCreditOutcome
                        ? CREDIT_OUTCOME[appointment.cancellationCreditOutcome]
                        : credit.label}
                    </strong>
                  </dd>
                </div>
              </dl>
            </section>
          )}
        </div>

        <aside className={styles.timeline} aria-labelledby="detail-timeline">
          <div className={styles.blockRow}>
            <h2 id="detail-timeline">Dòng thời gian</h2>
            <span>{history.length} sự kiện</span>
          </div>
          {history.length === 0 ? (
            <p>Chưa có sự kiện nào.</p>
          ) : (
            <ol aria-label="Các sự kiện của lịch hẹn, mới nhất trước">
              {history.map((event) => {
                const at = dateParts(event.occurredAt, tz)
                return (
                  <li key={event.eventId}>
                    <strong>
                      {appointmentStatusLabel({ status: event.toStatus })}
                    </strong>
                    <p>{REASON[event.reason] ?? ''}</p>
                    {event.creditOutcome && (
                      <p>{CREDIT_OUTCOME[event.creditOutcome]}</p>
                    )}
                    <small>
                      {ACTOR[event.actorType]} · {at.day} lúc {at.time}
                    </small>
                  </li>
                )
              })}
            </ol>
          )}
        </aside>
      </div>
    </div>
  )
}
