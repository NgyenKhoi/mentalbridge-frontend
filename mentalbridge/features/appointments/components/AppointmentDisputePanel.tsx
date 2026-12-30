'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { ApiError } from '@/lib/api/api-error'
import type {
  Appointment,
  AppointmentDispute,
  OpenAppointmentDisputeInput,
} from '@/lib/consultation/consultation-validation'
import { appointmentBrowserClient } from '../api/browser-client'
import {
  DisputeEvidenceGallery,
  DisputeEvidenceUploader,
} from './DisputeEvidence'
import styles from './AppointmentDisputePanel.module.css'

type Reason = OpenAppointmentDisputeInput['reasonCode']
type EvidenceType = NonNullable<OpenAppointmentDisputeInput['evidenceType']>

const REASONS: ReadonlyArray<{ value: Reason; label: string; hint: string }> = [
  {
    value: 'OUTCOME_INCORRECT',
    label: 'Kết quả phiên chưa đúng',
    hint: 'Phiên đã diễn ra nhưng kết quả ghi nhận chưa phản ánh đúng.',
  },
  {
    value: 'PARTICIPATION_EVIDENCE_INCORRECT',
    label: 'Thông tin tham gia chưa đúng',
    hint: 'Việc có mặt trong phiên được ghi nhận chưa đúng.',
  },
  {
    value: 'SESSION_DELIVERY_NOT_RECOGNIZED',
    label: 'Không nhận ra phiên tư vấn này',
    hint: 'Buổi tư vấn này không khớp với những gì bạn đã tham gia.',
  },
  {
    value: 'TECHNICAL_FAILURE',
    label: 'Có sự cố kỹ thuật',
    hint: 'Cuộc gọi hoặc tin nhắn bị gián đoạn do lỗi kỹ thuật.',
  },
]

// Only the user may report specialist conduct (contract).
const CONDUCT_REASON = {
  value: 'SPECIALIST_CONDUCT',
  label: 'Thái độ của chuyên gia',
  hint: 'Chuyên gia có thái độ hoặc lời nói khiến bạn thấy không phù hợp. Bạn có thể thêm ảnh sau khi gửi.',
} as const

const EVIDENCE: ReadonlyArray<{ value: EvidenceType; label: string }> = [
  { value: 'ACCESS_LOG', label: 'Không truy cập được phòng' },
  { value: 'CONNECTION_INCIDENT', label: 'Mất kết nối' },
  { value: 'PROVIDER_INCIDENT', label: 'Lỗi từ hệ thống gọi' },
]

const TIME_ERROR = 'Hãy chọn thời điểm trong giờ diễn ra buổi tư vấn.'

// datetime-local values carry no zone: read and write them in the appointment's own zone.
function wallClock(instant: number, timezone: string) {
  const part = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(new Date(instant))
      .map((item) => [item.type, item.value]),
  )
  return `${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}`
}

function toInstant(local: string, timezone: string) {
  const asUtc = Date.parse(`${local}:00Z`)
  const wall = Date.parse(`${wallClock(asUtc, timezone)}:00Z`)
  return asUtc - (wall - asUtc)
}

function format(value: string, timezone: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: timezone,
  }).format(new Date(value))
}

function statusCopy(dispute: AppointmentDispute) {
  if (dispute.status === 'OPEN')
    return {
      title: 'Yêu cầu đang được xem xét',
      description:
        'Kết quả tài chính liên quan được tạm dừng cho đến khi có quyết định.',
    }
  if (dispute.resolutionOutcome === 'RELEASE_USER_CREDIT')
    return {
      title: 'Đã trả lại buổi tư vấn',
      description:
        'Quyết định đã được ghi nhận mà không thay đổi âm thầm kết quả phiên trước đó.',
    }
  return {
    title: 'Đã giữ nguyên kết quả phiên',
    description:
      'Yêu cầu đã được xem xét và kết quả đã ghi nhận được giữ nguyên.',
  }
}

function message(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'APPOINTMENT_DISPUTE_WINDOW_EXPIRED')
      return 'Thời hạn gửi yêu cầu xem xét cho lịch hẹn này đã kết thúc.'
    if (error.code === 'APPOINTMENT_DISPUTE_ALREADY_EXISTS')
      return 'Lịch hẹn này đã có một yêu cầu xem xét.'
    if (error.code === 'APPOINTMENT_DISPUTE_NOT_ELIGIBLE')
      return 'Lịch hẹn này chưa đủ điều kiện để gửi yêu cầu xem xét.'
    if (error.code === 'IDEMPOTENCY_KEY_REUSED')
      return 'Nội dung yêu cầu đã thay đổi. Hãy gửi lại một lần nữa.'
  }
  return 'Chưa thể gửi yêu cầu. Nội dung vẫn được giữ để bạn thử lại.'
}

export function AppointmentDisputePanel({
  appointment,
  role,
  generatedAt,
}: Readonly<{
  appointment: Appointment
  role: 'USER' | 'SPECIALIST'
  generatedAt: string
}>) {
  const [dispute, setDispute] = useState<AppointmentDispute | null>(null)
  const [loading, setLoading] = useState(true)
  const [readFailed, setReadFailed] = useState(false)
  const [readAttempt, setReadAttempt] = useState(0)
  const [open, setOpen] = useState(false)
  const [reasonCode, setReasonCode] = useState<Reason | null>(null)
  const [evidenceType, setEvidenceType] = useState<EvidenceType | ''>('')
  const [occurredAt, setOccurredAt] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const statusRef = useRef<HTMLElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const timeRef = useRef<HTMLInputElement>(null)
  const ids = useId()
  const command = useRef<{ signature: string; key: string } | null>(null)
  const withinWindow = Boolean(
    appointment.sessionSettledAt &&
    generatedAt &&
    Date.parse(generatedAt) <=
      Date.parse(appointment.sessionSettledAt) + 24 * 60 * 60 * 1000,
  )

  useEffect(() => {
    let active = true
    void appointmentBrowserClient
      .dispute(appointment.id, role)
      .then((value) => {
        if (active) setDispute(value)
      })
      .catch((caught: unknown) => {
        // Without the read we cannot know whether a report already exists.
        if (active && (!(caught instanceof ApiError) || caught.status !== 404))
          setReadFailed(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [appointment.id, role, readAttempt])

  if (loading)
    return (
      <p className={styles.loading} role="status">
        Đang kiểm tra yêu cầu xem xét…
      </p>
    )
  if (!dispute && !withinWindow && !readFailed) return null

  const windowStart = Date.parse(appointment.scheduledStartAt)
  const windowEnd = Date.parse(appointment.scheduledEndAt)

  async function submit() {
    if (!reasonCode) return
    let evidenceOccurredAt: string | null = null
    if (evidenceType) {
      const instant = occurredAt
        ? toInstant(occurredAt, appointment.timezone)
        : Number.NaN
      if (!(instant >= windowStart && instant <= windowEnd)) {
        setError(TIME_ERROR)
        timeRef.current?.focus()
        return
      }
      evidenceOccurredAt = new Date(instant).toISOString()
    }
    const body: OpenAppointmentDisputeInput = {
      reasonCode,
      evidenceType: evidenceType || null,
      evidenceOccurredAt,
    }
    const signature = JSON.stringify(body)
    if (!command.current || command.current.signature !== signature)
      command.current = { signature, key: crypto.randomUUID() }
    setSubmitting(true)
    setError('')
    try {
      const created = await appointmentBrowserClient.openDispute(
        appointment.id,
        role,
        body,
        command.current.key,
      )
      command.current = null
      setDispute(created)
    } catch (caught) {
      setError(message(caught))
      if (
        caught instanceof ApiError &&
        caught.code === 'IDEMPOTENCY_KEY_REUSED'
      )
        command.current = null
    } finally {
      setSubmitting(false)
    }
  }

  const copy = dispute ? statusCopy(dispute) : null
  const reasons = role === 'USER' ? [...REASONS, CONDUCT_REASON] : REASONS

  return (
    <>
      {dispute && copy ? (
        <section
          ref={statusRef}
          tabIndex={-1}
          className={styles.status}
          aria-label="Trạng thái yêu cầu xem xét"
        >
          <span data-state={dispute.status}>{copy.title}</span>
          <p>{copy.description}</p>
          <small>
            {dispute.status === 'OPEN' ? 'Đã gửi' : 'Đã xử lý'}{' '}
            {format(
              dispute.resolvedAt ?? dispute.openedAt,
              appointment.timezone,
            )}
          </small>
          {role === 'USER' &&
            dispute.openedByRole === 'USER' &&
            (dispute.status === 'OPEN' ? (
              <DisputeEvidenceUploader
                appointmentId={appointment.id}
                uploaded={dispute.evidenceImages}
                onUploaded={(image) =>
                  setDispute(
                    (current) =>
                      current && {
                        ...current,
                        evidenceImages: [...current.evidenceImages, image],
                      },
                  )
                }
              />
            ) : (
              <DisputeEvidenceGallery images={dispute.evidenceImages} />
            ))}
        </section>
      ) : readFailed ? (
        <div className={styles.entry}>
          <p className={styles.error} role="alert">
            Chưa thể tải trạng thái xem xét. Vui lòng thử lại.
          </p>
          <button
            type="button"
            className={styles.trigger}
            onClick={() => {
              setReadFailed(false)
              setLoading(true)
              setReadAttempt((value) => value + 1)
            }}
          >
            Thử lại
          </button>
        </div>
      ) : (
        <div className={styles.entry}>
          <button
            ref={triggerRef}
            type="button"
            className={styles.trigger}
            onClick={() => setOpen(true)}
          >
            Báo lỗi buổi tư vấn
          </button>
        </div>
      )}
      <Dialog
        open={open}
        onOpenChange={setOpen}
        labelledBy={`${ids}-title`}
        describedBy={`${ids}-privacy`}
        restoreFocusTo={() => statusRef.current ?? triggerRef.current}
        className={styles.dialog}
      >
        <div className={styles.content}>
          <header>
            <h2 id={`${ids}-title`}>Báo lỗi buổi tư vấn</h2>
            <p id={`${ids}-privacy`}>
              Chọn lý do phù hợp. Không nhập nội dung sức khỏe, tin nhắn riêng
              hay thông tin nhận dạng vào yêu cầu này.
            </p>
          </header>

          <fieldset className={styles.reasons} disabled={submitting}>
            <legend>Vấn đề gặp phải</legend>
            {reasons.map((reason) => (
              <label key={reason.value} className={styles.reason}>
                <input
                  type="radio"
                  name={`${ids}-reason`}
                  value={reason.value}
                  checked={reasonCode === reason.value}
                  onChange={() => {
                    setReasonCode(reason.value)
                    setError('')
                  }}
                />
                <span className={styles.reasonText}>
                  <strong>{reason.label}</strong>
                  <small>{reason.hint}</small>
                </span>
              </label>
            ))}
          </fieldset>

          <div className={styles.field}>
            <label htmlFor={`${ids}-evidence`}>
              Loại sự cố (không bắt buộc)
            </label>
            <select
              id={`${ids}-evidence`}
              value={evidenceType}
              disabled={submitting}
              onChange={(event) => {
                setEvidenceType(event.target.value as EvidenceType | '')
                setOccurredAt('')
                setError('')
              }}
            >
              <option value="">Không chọn</option>
              {EVIDENCE.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          {evidenceType && (
            <div className={styles.field} data-enter>
              <label htmlFor={`${ids}-time`}>Thời điểm xảy ra</label>
              <input
                ref={timeRef}
                id={`${ids}-time`}
                type="datetime-local"
                aria-invalid={error === TIME_ERROR || undefined}
                aria-describedby={
                  error === TIME_ERROR ? `${ids}-error` : undefined
                }
                value={occurredAt}
                min={wallClock(windowStart, appointment.timezone)}
                max={wallClock(windowEnd, appointment.timezone)}
                required
                disabled={submitting}
                onChange={(event) => {
                  setOccurredAt(event.target.value)
                  setError('')
                }}
              />
            </div>
          )}

          {error && (
            <p id={`${ids}-error`} className={styles.error} role="alert">
              {error}
            </p>
          )}

          <footer>
            <button
              type="button"
              className={styles.cancel}
              onClick={() => setOpen(false)}
              disabled={submitting}
            >
              Để sau
            </button>
            <button
              type="button"
              className={styles.submit}
              disabled={submitting || !reasonCode}
              onClick={() => void submit()}
            >
              {submitting ? 'Đang gửi…' : 'Gửi yêu cầu xem xét'}
            </button>
          </footer>
        </div>
      </Dialog>
    </>
  )
}
