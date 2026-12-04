'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@/lib/api/api-error'
import {
  messageReportsBrowserClient,
  type MessageReportDetail,
  type MessageReportReason,
  type MessageReportResolution,
  type MessageReportState,
  type MessageReportSummary,
} from '../api/message-reports-browser-client'
import disputeStyles from './AdminAppointmentDisputes.module.css'
import styles from './AdminMessageReports.module.css'

const REASONS: Record<MessageReportReason, string> = {
  HARASSMENT: 'Quấy rối',
  PRIVACY_CONCERN: 'Lo ngại về quyền riêng tư',
  SELF_HARM_OR_CRISIS_CONCERN: 'Dấu hiệu tự hại hoặc khủng hoảng',
  SPAM: 'Tin rác',
  SEXUAL_OR_VIOLENT_CONTENT: 'Nội dung tình dục hoặc bạo lực',
  OTHER: 'Lý do khác',
}

const RESOLUTIONS: Record<MessageReportResolution, string> = {
  NO_ACTION: 'Không xử lý',
  MESSAGE_REMOVED: 'Gỡ tin nhắn',
}

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'medium',
  timeStyle: 'short',
})
const format = (value: string) => dateTime.format(new Date(value))

function resolveError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'REPORT_ALREADY_RESOLVED')
      return 'Báo cáo này đã được xử lý trước đó. Danh sách vừa được tải lại.'
    if (error.status === 403)
      return 'Bạn không có quyền xử lý báo cáo tin nhắn.'
    if (error.status === 404) return 'Không tìm thấy báo cáo này.'
  }
  return 'Chưa thể ghi quyết định. Lý do bạn nhập được giữ nguyên để thử lại an toàn.'
}

function loadError(error: unknown, what: string) {
  return error instanceof ApiError && error.status === 403
    ? 'Bạn không có quyền xem báo cáo tin nhắn.'
    : `Chưa thể tải ${what}. Vui lòng thử lại.`
}

function ReportDetail({
  report,
  onResolved,
  onStale,
}: Readonly<{
  report: MessageReportSummary
  onResolved: () => void
  onStale: () => void
}>) {
  const [detail, setDetail] = useState<MessageReportDetail | null>(null)
  const [error, setError] = useState('')
  const [resolution, setResolution] =
    useState<MessageReportResolution>('NO_ACTION')
  const [reason, setReason] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [busy, setBusy] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const attempt = useRef<{ signature: string; key: string } | null>(null)

  useEffect(() => {
    let current = true
    messageReportsBrowserClient
      .detail(report.reportId)
      .then((value) => current && setDetail(value))
      .catch(
        (cause) => current && setError(loadError(cause, 'chi tiết báo cáo')),
      )
    return () => {
      current = false
    }
  }, [report.reportId])

  async function submit() {
    const trimmed = reason.trim()
    if (!trimmed) {
      setInvalid(true)
      return
    }
    const signature = `${resolution}\n${trimmed}`
    if (attempt.current?.signature !== signature)
      attempt.current = { signature, key: crypto.randomUUID() }
    setBusy(true)
    setSubmitError('')
    try {
      await messageReportsBrowserClient.resolve(
        report.reportId,
        { resolution, reason: trimmed },
        attempt.current.key,
      )
      onResolved()
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'REPORT_ALREADY_RESOLVED')
        onStale()
      setSubmitError(resolveError(cause))
    } finally {
      setBusy(false)
    }
  }

  if (error)
    return (
      <p className={styles.error} role="alert">
        {error}
      </p>
    )
  if (!detail)
    return (
      <p className={styles.muted} role="status">
        Đang tải chi tiết…
      </p>
    )
  const message = detail.message
  return (
    <div className={styles.detail}>
      <div>
        <h4 className={styles.label}>Tin nhắn bị báo cáo</h4>
        {message ? (
          <>
            <p className={styles.content}>{message.content}</p>
            <p className={styles.muted}>
              Gửi lúc {format(message.sentAt)}
              {message.state === 'DELETED' && message.deletedAt
                ? ` · đã bị xóa lúc ${format(message.deletedAt)}`
                : ''}
            </p>
          </>
        ) : (
          <p className={styles.muted}>Không còn nội dung tin nhắn này.</p>
        )}
      </div>
      {detail.context && (
        <div>
          <h4 className={styles.label}>Bối cảnh người báo cáo cung cấp</h4>
          <p className={styles.content}>{detail.context}</p>
        </div>
      )}
      {report.state === 'OPEN' && (
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <fieldset className={styles.choices} disabled={busy}>
            <legend className={styles.label}>Kết quả xử lý</legend>
            {(Object.keys(RESOLUTIONS) as MessageReportResolution[]).map(
              (value) => (
                <label key={value}>
                  <input
                    type="radio"
                    name={`resolution-${report.reportId}`}
                    checked={resolution === value}
                    onChange={() => setResolution(value)}
                  />
                  {RESOLUTIONS[value]}
                </label>
              ),
            )}
          </fieldset>
          <div className={styles.reason}>
            <label
              htmlFor={`reason-${report.reportId}`}
              className={styles.label}
            >
              Lý do xử lý
            </label>
            <textarea
              id={`reason-${report.reportId}`}
              value={reason}
              maxLength={500}
              rows={3}
              aria-required="true"
              aria-invalid={invalid}
              aria-describedby={`reason-help-${report.reportId}`}
              disabled={busy}
              onChange={(event) => {
                setReason(event.target.value)
                setInvalid(false)
              }}
            />
            <span
              id={`reason-help-${report.reportId}`}
              className={invalid ? styles.errorText : styles.muted}
            >
              {invalid
                ? 'Nhập lý do xử lý trước khi ghi nhận.'
                : `${reason.length}/500 ký tự`}
            </span>
          </div>
          {submitError && (
            <p className={styles.error} role="alert">
              {submitError}
            </p>
          )}
          <button type="submit" className={styles.submit} disabled={busy}>
            {busy ? 'Đang ghi nhận…' : 'Ghi nhận quyết định'}
          </button>
        </form>
      )}
    </div>
  )
}

export default function AdminMessageReports({
  onOpenCount,
}: Readonly<{ onOpenCount?: (count: number) => void }>) {
  const [state, setState] = useState<MessageReportState>('OPEN')
  const [items, setItems] = useState<MessageReportSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const noticeRef = useRef<HTMLParagraphElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setItems((await messageReportsBrowserClient.list(state)).items)
    } catch (cause) {
      setItems([])
      setError(loadError(cause, 'báo cáo tin nhắn'))
    } finally {
      setLoading(false)
    }
  }, [state])

  useEffect(() => {
    const initialLoad = async () => {
      await Promise.resolve()
      await load()
    }
    void initialLoad()
  }, [load])

  useEffect(() => {
    if (state === 'OPEN' && !loading && !error) onOpenCount?.(items.length)
  }, [state, loading, error, items.length, onOpenCount])

  function resolved(reportId: string) {
    setItems((values) => values.filter((value) => value.reportId !== reportId))
    setOpenId(null)
    setNotice('Quyết định đã được ghi nhận.')
    // The row that held focus is gone; the notice takes it.
    requestAnimationFrame(() => noticeRef.current?.focus())
  }

  return (
    <div className={disputeStyles.root}>
      <div className={disputeStyles.toolbar}>
        <div
          className={disputeStyles.filters}
          role="group"
          aria-label="Lọc báo cáo tin nhắn"
        >
          {(['OPEN', 'RESOLVED'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={state === value}
              onClick={() => {
                setState(value)
                setOpenId(null)
                setNotice('')
              }}
            >
              {value === 'OPEN' ? 'Đang chờ xử lý' : 'Đã xử lý'}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={disputeStyles.reload}
          onClick={() => void load()}
          disabled={loading}
        >
          {loading ? 'Đang tải…' : 'Tải lại'}
        </button>
      </div>

      {notice && (
        <p
          ref={noticeRef}
          tabIndex={-1}
          className={disputeStyles.message}
          role="status"
        >
          {notice}
        </p>
      )}
      {error && (
        <p className={disputeStyles.message} role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className={disputeStyles.empty} role="status">
          Đang tải báo cáo…
        </p>
      ) : items.length === 0 ? (
        error ? null : (
          <div className={disputeStyles.empty}>
            {state === 'OPEN'
              ? 'Không có báo cáo tin nhắn nào đang chờ xử lý.'
              : 'Chưa có báo cáo tin nhắn nào đã xử lý.'}
          </div>
        )
      ) : (
        <ul className={disputeStyles.list}>
          {items.map((item) => {
            const open = openId === item.reportId
            return (
              <li key={item.reportId} className={disputeStyles.row}>
                <div className={disputeStyles.facts}>
                  <div className={disputeStyles.rowHead}>
                    <h3>{REASONS[item.reason]}</h3>
                    <div
                      className={disputeStyles.state}
                      data-state={item.state}
                    >
                      {item.state === 'OPEN'
                        ? 'Đang chờ xử lý'
                        : item.resolution
                          ? RESOLUTIONS[item.resolution]
                          : 'Đã xử lý'}
                    </div>
                  </div>
                  <p className={styles.muted}>
                    Báo cáo lúc {format(item.createdAt)}
                    {item.state === 'RESOLVED' &&
                      ` · xử lý lúc ${format(item.updatedAt)}`}
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.toggle}
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : item.reportId)}
                >
                  {open ? 'Ẩn chi tiết' : 'Xem chi tiết'}
                </button>
                {open && (
                  <ReportDetail
                    report={item}
                    onResolved={() => resolved(item.reportId)}
                    onStale={() => void load()}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
