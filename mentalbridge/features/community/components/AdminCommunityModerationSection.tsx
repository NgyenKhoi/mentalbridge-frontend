'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react'
import {
  createCommunityModerationAction,
  getCommunityModerationOverview,
  type CommunityOperationsSummary,
  type CreateModerationActionRequest,
  type ModerationCase,
  type ReportReason,
} from '../api/browser-community'
import styles from './AdminCommunityModerationSection.module.css'

type Action = CreateModerationActionRequest['action']
type Filter = 'ACTIVE' | 'RESOLVED'
type Toast = { type: 'success' | 'error'; text: string }

const REASON_LABELS: Record<ReportReason, string> = {
  HARASSMENT: 'Quấy rối',
  PRIVACY_OR_DOXXING: 'Lộ thông tin cá nhân',
  MEDICAL_MISINFORMATION: 'Thông tin y khoa sai lệch',
  SELF_HARM_OR_CRISIS_CONCERN: 'Dấu hiệu tự hại hoặc khủng hoảng',
  SPAM: 'Spam',
  SEXUAL_OR_VIOLENT_CONTENT: 'Nội dung tình dục hoặc bạo lực',
  OTHER: 'Lý do khác',
}

const ACTION_LABELS: Record<Action, string> = {
  NO_ACTION: 'Không vi phạm, đóng báo cáo',
  HIDE: 'Ẩn nội dung',
  REMOVE: 'Gỡ nội dung',
  RESTORE: 'Khôi phục nội dung',
  RESTRICT_COMMUNITY_ACCESS: 'Hạn chế quyền cộng đồng của tác giả',
  APPLY_SENSITIVE_WARNING: 'Gắn cảnh báo nội dung nhạy cảm',
  REMOVE_SENSITIVE_WARNING: 'Gỡ cảnh báo nội dung nhạy cảm',
}

const ACTIONS = Object.keys(ACTION_LABELS) as Action[]

// Free-form reason codes are bounded to [A-Z0-9_]{1,64}; offer the report reasons plus "no violation".
const ACTION_REASONS: Record<string, string> = {
  ...REASON_LABELS,
  NO_VIOLATION: 'Không vi phạm',
}

const STATE_LABELS: Record<ModerationCase['state'], string> = {
  OPEN: 'Chờ xử lý',
  IN_REVIEW: 'Đang xem xét',
  RESOLVED: 'Đã xử lý',
}

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
})

function CaseRow({
  item,
  busy,
  onApply,
}: Readonly<{
  item: ModerationCase
  busy: boolean
  onApply: (item: ModerationCase, input: CreateModerationActionRequest) => void
}>) {
  const [action, setAction] = useState<Action>('NO_ACTION')
  const [reasonCode, setReasonCode] = useState<string>(
    item.reportReasons[0] ?? 'OTHER',
  )
  const resolved = item.state === 'RESOLVED'
  const last = item.actions.at(-1)

  return (
    <li className={styles.case}>
      <div className={styles.caseHead}>
        <strong>{item.targetType === 'POST' ? 'Bài viết' : 'Bình luận'}</strong>
        {item.priority === 'HIGH' && (
          <div className={`${styles.pill} ${styles.high}`}>Ưu tiên cao</div>
        )}
        <div
          className={`${styles.pill} ${resolved ? styles.done : styles.open}`}
        >
          {STATE_LABELS[item.state]}
        </div>
        <time className={styles.time} dateTime={item.createdAt}>
          {dateTime.format(new Date(item.createdAt))}
        </time>
      </div>

      <p className={styles.reasons}>
        {item.reportReasons.map((reason) => REASON_LABELS[reason]).join(' · ')}
      </p>
      <blockquote className={styles.evidence}>
        {item.evidence.content}
      </blockquote>
      {item.reportContexts.length > 0 && (
        <div className={styles.contextBlock}>
          <p className={styles.contextLabel} id={`notes-${item.caseId}`}>
            Ghi chú người báo cáo tự viết ({item.reportContexts.length})
          </p>
          <ul
            className={styles.contexts}
            aria-labelledby={`notes-${item.caseId}`}
          >
            {item.reportContexts.map((context, index) => (
              <li key={index}>{context}</li>
            ))}
          </ul>
        </div>
      )}

      {resolved ? (
        last && (
          <p className={styles.reasons}>
            {ACTION_LABELS[last.action]} ·{' '}
            {dateTime.format(new Date(last.createdAt))}
          </p>
        )
      ) : (
        <form
          className={styles.decision}
          onSubmit={(event) => {
            event.preventDefault()
            onApply(item, { action, reasonCode })
          }}
        >
          <label>
            Hành động
            <select
              value={action}
              disabled={busy}
              onChange={(event) => setAction(event.target.value as Action)}
            >
              {ACTIONS.map((value) => (
                <option key={value} value={value}>
                  {ACTION_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Lý do
            <select
              value={reasonCode}
              disabled={busy}
              onChange={(event) => setReasonCode(event.target.value)}
            >
              {Object.entries(ACTION_REASONS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={styles.primary} disabled={busy}>
            {busy ? 'Đang ghi nhận…' : 'Áp dụng'}
          </button>
        </form>
      )}
    </li>
  )
}

export default function AdminCommunityModerationSection() {
  const [summary, setSummary] = useState<CommunityOperationsSummary | null>(
    null,
  )
  const [cases, setCases] = useState<ModerationCase[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [filter, setFilter] = useState<Filter>('ACTIVE')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const keys = useRef(new Map<string, { signature: string; key: string }>())
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  )

  const show = useCallback((next: Toast) => {
    clearTimeout(toastTimer.current)
    setToast(next)
    toastTimer.current = setTimeout(() => setToast(null), 4000)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    try {
      const overview = await getCommunityModerationOverview()
      setSummary(overview.summary)
      setCases(overview.cases)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const initialLoad = async () => {
      await Promise.resolve()
      await load()
    }
    void initialLoad()
    return () => clearTimeout(toastTimer.current)
  }, [load])

  async function apply(
    item: ModerationCase,
    input: CreateModerationActionRequest,
  ) {
    const signature = JSON.stringify(input)
    const current = keys.current.get(item.caseId)
    if (!current || current.signature !== signature)
      keys.current.set(item.caseId, { signature, key: crypto.randomUUID() })
    setBusyId(item.caseId)
    try {
      const updated = await createCommunityModerationAction(
        item.caseId,
        input,
        keys.current.get(item.caseId)!.key,
      )
      keys.current.delete(item.caseId)
      setCases((values) =>
        values.map((value) =>
          value.caseId === updated.caseId ? updated : value,
        ),
      )
      setSummary((value) =>
        value && item.state !== 'RESOLVED'
          ? {
              ...value,
              openModerationCases: Math.max(0, value.openModerationCases - 1),
            }
          : value,
      )
      show({ type: 'success', text: 'Đã ghi nhận xử lý báo cáo.' })
    } catch {
      show({
        type: 'error',
        text: 'Chưa thể ghi nhận xử lý. Lựa chọn được giữ nguyên để bạn thử lại.',
      })
    } finally {
      setBusyId(null)
    }
  }

  const visible = cases.filter((item) =>
    filter === 'RESOLVED'
      ? item.state === 'RESOLVED'
      : item.state !== 'RESOLVED',
  )

  return (
    <section className={styles.container} aria-labelledby="moderation-title">
      <header className={styles.header}>
        <div>
          <h1 id="moderation-title" className={styles.title}>
            Kiểm duyệt cộng đồng
          </h1>
          <p className={styles.subtitle}>
            Xử lý các báo cáo bài viết và bình luận.
          </p>
        </div>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw
            size={15}
            aria-hidden="true"
            className={loading ? styles.spinning : undefined}
          />
          Làm mới
        </button>
      </header>

      {toast && (
        <div
          className={`${styles.toast} ${toast.type === 'error' ? styles.toastError : ''}`}
          role="status"
        >
          {toast.type === 'error' ? (
            <AlertTriangle size={18} aria-hidden="true" />
          ) : (
            <CheckCircle2 size={18} aria-hidden="true" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {summary && (
        <dl className={styles.stats} aria-label="Số liệu kiểm duyệt">
          <div>
            <dt>Báo cáo chờ xử lý</dt>
            <dd>{summary.openModerationCases}</dd>
          </div>
          <div>
            <dt>Tổng số báo cáo</dt>
            <dd>{summary.totalModerationCases}</dd>
          </div>
        </dl>
      )}

      <div className={styles.filters} role="group" aria-label="Lọc báo cáo">
        {(
          [
            ['ACTIVE', 'Cần xử lý'],
            ['RESOLVED', 'Đã xử lý'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={styles.filter}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && cases.length === 0 ? (
        <div role="status" aria-label="Đang tải báo cáo">
          <div className={styles.skeleton} aria-hidden="true" />
          <div className={styles.skeleton} aria-hidden="true" />
          <div className={styles.skeleton} aria-hidden="true" />
        </div>
      ) : error ? (
        <div className={styles.empty} role="alert">
          <p>Chưa thể tải báo cáo. Vui lòng thử lại.</p>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => void load()}
          >
            Thử lại
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className={styles.empty}>
          <p>
            {filter === 'ACTIVE'
              ? 'Không có báo cáo nào cần xử lý'
              : 'Chưa có báo cáo nào đã xử lý'}
          </p>
        </div>
      ) : (
        <ul className={styles.list}>
          {visible.map((item) => (
            <CaseRow
              key={item.caseId}
              item={item}
              busy={busyId === item.caseId}
              onApply={apply}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
