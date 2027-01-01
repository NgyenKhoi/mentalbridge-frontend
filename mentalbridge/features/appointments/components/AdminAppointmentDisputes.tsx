'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@/lib/api/api-error'
import type {
  AppointmentDispute,
  ResolveAppointmentDisputeInput,
} from '@/lib/consultation/consultation-validation'
import { appointmentBrowserClient } from '../api/browser-client'
import { DisputeEvidenceGallery } from './DisputeEvidence'
import styles from './AdminAppointmentDisputes.module.css'

const OPEN_REASONS: Record<AppointmentDispute['reasonCode'], string> = {
  OUTCOME_INCORRECT: 'Kết quả phiên chưa đúng',
  PARTICIPATION_EVIDENCE_INCORRECT: 'Thông tin tham gia chưa đúng',
  SESSION_DELIVERY_NOT_RECOGNIZED: 'Không nhận ra phiên tư vấn',
  TECHNICAL_FAILURE: 'Sự cố kỹ thuật',
  SPECIALIST_CONDUCT: 'Thái độ của chuyên gia',
}

const EVIDENCE_LABELS: Record<
  NonNullable<AppointmentDispute['evidenceType']>,
  string
> = {
  ACCESS_LOG: 'Không truy cập được phòng',
  CONNECTION_INCIDENT: 'Mất kết nối',
  PROVIDER_INCIDENT: 'Lỗi từ hệ thống gọi',
}

const RESOLUTION_REASONS: Record<
  NonNullable<AppointmentDispute['resolutionReason']>,
  string
> = {
  EVIDENCE_SUPPORTS_RECORDED_OUTCOME: 'Căn cứ ủng hộ kết quả đã ghi nhận',
  EVIDENCE_INCONCLUSIVE_RELEASED: 'Chưa đủ căn cứ để giữ nguyên',
  TECHNICAL_FAILURE_CONFIRMED: 'Đã xác nhận sự cố kỹ thuật',
}

function format(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function outcomeCopy(item: AppointmentDispute) {
  return item.resolutionOutcome === 'RELEASE_USER_CREDIT'
    ? 'Đã trả lại lượt tư vấn'
    : 'Đã giữ nguyên kết quả phiên'
}

export default function AdminAppointmentDisputes({
  onOpenCount,
}: Readonly<{ onOpenCount?: (count: number) => void }>) {
  const [status, setStatus] = useState<'OPEN' | 'RESOLVED'>('OPEN')
  const [items, setItems] = useState<AppointmentDispute[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [drafts, setDrafts] = useState<
    Record<string, ResolveAppointmentDisputeInput>
  >({})
  const commands = useRef(new Map<string, { signature: string; key: string }>())
  const latestRead = useRef(0)

  const load = useCallback(async () => {
    const read = ++latestRead.current
    setLoading(true)
    setMessage('')
    setFailed(false)
    try {
      const result = await appointmentBrowserClient.disputes(status)
      if (read !== latestRead.current) return
      setItems(result.items)
    } catch {
      if (read !== latestRead.current) return
      setFailed(true)
      setItems([])
      setMessage('Chưa thể tải hàng đợi xem xét. Vui lòng thử lại.')
    } finally {
      if (read === latestRead.current) setLoading(false)
    }
  }, [status])

  // Loading starts with the click, so the other tab's list is never counted as the open one.
  function showStatus(next: 'OPEN' | 'RESOLVED') {
    if (next === status) return
    setLoading(true)
    setStatus(next)
  }

  useEffect(() => {
    const initialLoad = async () => {
      await Promise.resolve()
      await load()
    }
    void initialLoad()
  }, [load])

  useEffect(() => {
    if (status === 'OPEN' && !loading && !failed) onOpenCount?.(items.length)
  }, [status, loading, failed, items.length, onOpenCount])

  function draft(item: AppointmentDispute): ResolveAppointmentDisputeInput {
    return (
      drafts[item.id] ?? {
        outcome: 'UPHOLD_RECORDED_OUTCOME',
        reasonCode: 'EVIDENCE_SUPPORTS_RECORDED_OUTCOME',
      }
    )
  }

  function chooseOutcome(
    item: AppointmentDispute,
    outcome: ResolveAppointmentDisputeInput['outcome'],
  ) {
    setDrafts((current) => ({
      ...current,
      [item.id]:
        outcome === 'UPHOLD_RECORDED_OUTCOME'
          ? { outcome, reasonCode: 'EVIDENCE_SUPPORTS_RECORDED_OUTCOME' }
          : { outcome, reasonCode: 'EVIDENCE_INCONCLUSIVE_RELEASED' },
    }))
    setMessage('')
  }

  async function resolve(item: AppointmentDispute) {
    const input = draft(item)
    const signature = JSON.stringify(input)
    const current = commands.current.get(item.id)
    if (!current || current.signature !== signature)
      commands.current.set(item.id, { signature, key: crypto.randomUUID() })
    setBusyId(item.id)
    setMessage('')
    try {
      await appointmentBrowserClient.resolveDispute(
        item.id,
        input,
        item.version,
        commands.current.get(item.id)!.key,
      )
      commands.current.delete(item.id)
      setItems((values) => values.filter((value) => value.id !== item.id))
      setMessage(
        'Quyết định đã được ghi nhận cùng lịch sử điều chỉnh liên quan.',
      )
    } catch (caught) {
      if (
        caught instanceof ApiError &&
        [
          'APPOINTMENT_DISPUTE_ALREADY_RESOLVED',
          'APPOINTMENT_DISPUTE_VERSION_MISMATCH',
        ].includes(caught.code)
      )
        void load()
      setMessage(
        'Chưa thể ghi quyết định. Lựa chọn được giữ nguyên để bạn thử lại an toàn.',
      )
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className={styles.root}>
      <div className={styles.toolbar}>
        <div
          className={styles.filters}
          role="group"
          aria-label="Lọc yêu cầu xem xét"
        >
          <button
            type="button"
            aria-pressed={status === 'OPEN'}
            disabled={busyId !== null}
            onClick={() => showStatus('OPEN')}
          >
            Đang chờ xử lý
          </button>
          <button
            type="button"
            aria-pressed={status === 'RESOLVED'}
            disabled={busyId !== null}
            onClick={() => showStatus('RESOLVED')}
          >
            Đã xử lý
          </button>
        </div>
        <p className={styles.hint}>
          Chọn kết quả và lý do có sẵn. Nơi này không ghi nội dung buổi tư vấn.
        </p>
        <button
          type="button"
          className={styles.reload}
          onClick={() => void load()}
          disabled={loading}
        >
          {loading ? 'Đang tải…' : 'Tải lại'}
        </button>
      </div>

      {message && (
        <p className={styles.message} role={failed ? 'alert' : 'status'}>
          {message}
        </p>
      )}

      {loading ? (
        <p className={styles.empty} role="status">
          Đang tải hàng đợi…
        </p>
      ) : items.length === 0 ? (
        failed ? null : (
          <div className={styles.empty}>
            {status === 'OPEN'
              ? 'Không có yêu cầu nào đang chờ xử lý.'
              : 'Chưa có yêu cầu đã xử lý trong danh sách này.'}
          </div>
        )
      ) : (
        <ul className={styles.list}>
          {items.map((item) => {
            const input = draft(item)
            return (
              <li key={item.id} className={styles.row}>
                <div className={styles.facts}>
                  <div className={styles.rowHead}>
                    <h3>{OPEN_REASONS[item.reasonCode]}</h3>
                    <div className={styles.state} data-state={item.status}>
                      {item.status === 'OPEN' ? 'Đang xem xét' : 'Đã xử lý'}
                    </div>
                  </div>
                  <dl>
                    <div>
                      <dt>Người gửi</dt>
                      <dd>
                        {item.openedByRole === 'USER'
                          ? 'Người dùng'
                          : 'Chuyên gia'}
                      </dd>
                    </div>
                    <div>
                      <dt>Thời điểm gửi</dt>
                      <dd>{format(item.openedAt)}</dd>
                    </div>
                    <div>
                      <dt>Loại sự cố</dt>
                      <dd>
                        {item.evidenceType
                          ? EVIDENCE_LABELS[item.evidenceType]
                          : 'Không chọn'}
                        {item.evidenceOccurredAt &&
                          ` · ${format(item.evidenceOccurredAt)}`}
                      </dd>
                    </div>
                  </dl>
                  {item.evidenceImages.length > 0 && (
                    <DisputeEvidenceGallery images={item.evidenceImages} />
                  )}
                </div>

                {item.status === 'OPEN' ? (
                  <div className={styles.decision}>
                    <label>
                      Kết quả xử lý
                      <select
                        value={input.outcome}
                        disabled={busyId !== null}
                        onChange={(event) =>
                          chooseOutcome(
                            item,
                            event.target
                              .value as ResolveAppointmentDisputeInput['outcome'],
                          )
                        }
                      >
                        <option value="UPHOLD_RECORDED_OUTCOME">
                          Giữ nguyên kết quả đã ghi nhận
                        </option>
                        <option value="RELEASE_USER_CREDIT">
                          Trả lại lượt tư vấn
                        </option>
                      </select>
                    </label>
                    {input.outcome === 'RELEASE_USER_CREDIT' && (
                      <label>
                        Lý do
                        <select
                          value={input.reasonCode}
                          disabled={busyId !== null}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [item.id]: {
                                outcome: 'RELEASE_USER_CREDIT',
                                reasonCode: event.target.value as
                                  | 'EVIDENCE_INCONCLUSIVE_RELEASED'
                                  | 'TECHNICAL_FAILURE_CONFIRMED',
                              },
                            }))
                          }
                        >
                          <option value="EVIDENCE_INCONCLUSIVE_RELEASED">
                            Chưa đủ căn cứ để giữ nguyên
                          </option>
                          <option value="TECHNICAL_FAILURE_CONFIRMED">
                            Đã xác nhận sự cố kỹ thuật
                          </option>
                        </select>
                      </label>
                    )}
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void resolve(item)}
                    >
                      {busyId === item.id
                        ? 'Đang ghi nhận…'
                        : 'Ghi nhận quyết định'}
                    </button>
                  </div>
                ) : (
                  <div className={styles.outcome}>
                    <strong>
                      {outcomeCopy(item)}
                      {item.resolutionReason &&
                        ` · ${RESOLUTION_REASONS[item.resolutionReason]}`}
                    </strong>
                    {item.resolvedAt && <div>{format(item.resolvedAt)}</div>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
