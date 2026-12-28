'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ApiError } from '@/lib/api/api-error'
import type {
  AdministrationAuditEvent,
  AuditDomain,
  AuditSourceService,
} from '@/features/auth/api/identity-contract'
import { browserAdminAudit, type AuditSearch } from '../api/browser-admin-audit'
import styles from './AdminAuditLog.module.css'

const actionLabels: Record<string, string> = {
  ACCOUNT_DISABLED: 'Tạm ngưng tài khoản',
  ACCOUNT_RESTORED: 'Khôi phục tài khoản',
  SPECIALIST_APPROVED: 'Duyệt chuyên gia',
  SPECIALIST_REJECTED: 'Từ chối chuyên gia',
  SPECIALIST_SUSPENDED: 'Đình chỉ chuyên gia',
  SPECIALIST_RESTORED: 'Khôi phục chuyên gia',
  RESOURCE_ARCHIVED: 'Lưu trữ tài nguyên',
  SAFETY_DIRECTORY_REVIEWED: 'Duyệt danh mục an toàn',
  SAFETY_DIRECTORY_DEACTIVATED: 'Ngừng kích hoạt danh mục an toàn',
  MODERATION_ACTION_APPLIED: 'Xử lý kiểm duyệt',
  MODERATION_CASE_RESOLVED: 'Hoàn tất vụ việc kiểm duyệt',
  COMMUNITY_POST_REMOVED: 'Gỡ bài viết cộng đồng',
  COMMUNITY_USER_SUSPENDED: 'Đình chỉ người dùng cộng đồng',
  UNKNOWN_EVENT: 'Sự kiện không xác định',
}

const serviceLabels: Record<string, string> = {
  IDENTITY: 'Định danh & tài khoản',
  CARE: 'Chăm sóc & đánh giá',
  CONSULTATION: 'Tư vấn chuyên gia',
  JOURNAL_AI: 'Nhật ký & AI',
  COMMUNITY: 'Cộng đồng',
  CONTENT: 'Nội dung & tài nguyên',
}

const domainLabels: Record<string, string> = {
  ACCOUNT_ADMINISTRATION: 'Quản trị tài khoản',
  SPECIALIST_REVIEW: 'Kiểm duyệt chuyên gia',
  COMMUNITY_MODERATION: 'Kiểm duyệt cộng đồng',
  RESOURCE_MANAGEMENT: 'Quản lý tài nguyên',
  DATA_RETENTION: 'Lưu giữ & xoá dữ liệu',
}

const resultLabels = {
  SUCCEEDED: 'Thành công',
  DENIED: 'Bị từ chối',
  FAILED: 'Thất bại',
} as const

function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Bạn không có quyền xem nhật ký kiểm toán.'
    if (error.status === 400) {
      return 'Bộ lọc không hợp lệ. Khoảng thời gian tối đa là 90 ngày và phải nằm trong 365 ngày gần nhất.'
    }
  }
  return 'Không thể tải nhật ký lúc này. Hãy thử lại.'
}

function inputToIso(value: string) {
  return value ? new Date(value).toISOString() : undefined
}

function technicalIdentifier(value?: string | null) {
  if (!value) return 'Không áp dụng'
  return value.startsWith('tombstone:')
    ? `Đối tượng không còn khả dụng · ${value.slice(-12)}`
    : value
}

function actorLabel(identifier: string) {
  if (identifier.startsWith('tombstone:')) {
    return `Tài khoản đã xóa · ${identifier.slice(-12)}`
  }
  return identifier
}

export default function AdminAuditLog() {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [sourceService, setSourceService] = useState('')
  const [domain, setDomain] = useState('')
  const [actorType, setActorType] = useState('')
  const [action, setAction] = useState('')
  const [result, setResult] = useState('')
  const [targetIdentifier, setTargetIdentifier] = useState('')
  const [appliedFilters, setAppliedFilters] = useState<AuditSearch>({})
  const [items, setItems] = useState<AdministrationAuditEvent[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [currentCursor, setCurrentCursor] = useState<string | undefined>()
  const [cursorHistory, setCursorHistory] = useState<string[]>([])
  const [effectiveRange, setEffectiveRange] = useState<{
    from: string
    to: string
    retention: string
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [hasLoadedSuccessfully, setHasLoadedSuccessfully] = useState(false)
  const [browseError, setBrowseError] = useState('')
  const [exportError, setExportError] = useState('')

  const isDraftDirty =
    (inputToIso(from) ?? '') !== (appliedFilters.from ?? '') ||
    (inputToIso(to) ?? '') !== (appliedFilters.to ?? '') ||
    sourceService !== (appliedFilters.sourceService ?? '') ||
    domain !== (appliedFilters.domain ?? '') ||
    actorType !== (appliedFilters.actorType ?? '') ||
    action !== (appliedFilters.action ?? '') ||
    result !== (appliedFilters.result ?? '') ||
    targetIdentifier.trim() !== (appliedFilters.targetIdentifier ?? '')

  const load = useCallback(
    async (filters: AuditSearch, cursor?: string, nextHistory?: string[]) => {
      setLoading(true)
      setBrowseError('')
      setExportError('')
      try {
        const page = await browserAdminAudit.browse({
          ...filters,
          ...(cursor ? { cursor } : {}),
          limit: 50,
        })
        setItems(page.items)
        setNextCursor(page.nextCursor ?? null)
        setCurrentCursor(cursor)
        setAppliedFilters(filters)
        setHasLoadedSuccessfully(true)
        if (nextHistory !== undefined) {
          setCursorHistory(nextHistory)
        }
        setEffectiveRange({
          from: page.effectiveFrom,
          to: page.effectiveTo,
          retention: page.retentionCutoff,
        })
      } catch (cause) {
        setBrowseError(errorMessage(cause))
      } finally {
        setLoading(false)
      }
    },
    [],
  )

  useEffect(() => {
    let active = true
    browserAdminAudit
      .browse({ limit: 50 })
      .then((page) => {
        if (!active) return
        setItems(page.items)
        setNextCursor(page.nextCursor ?? null)
        setCurrentCursor(undefined)
        setAppliedFilters({})
        setCursorHistory([])
        setHasLoadedSuccessfully(true)
        setEffectiveRange({
          from: page.effectiveFrom,
          to: page.effectiveTo,
          retention: page.retentionCutoff,
        })
      })
      .catch((cause: unknown) => {
        if (active) setBrowseError(errorMessage(cause))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  function submit(event: FormEvent) {
    event.preventDefault()
    const filters: AuditSearch = {
      ...(inputToIso(from) ? { from: inputToIso(from) } : {}),
      ...(inputToIso(to) ? { to: inputToIso(to) } : {}),
      ...(sourceService
        ? { sourceService: sourceService as AuditSourceService }
        : {}),
      ...(domain ? { domain: domain as AuditDomain } : {}),
      ...(actorType ? { actorType: actorType as 'ADMIN' | 'SYSTEM' } : {}),
      ...(action ? { action } : {}),
      ...(result
        ? { result: result as 'SUCCEEDED' | 'DENIED' | 'FAILED' }
        : {}),
      ...(targetIdentifier.trim()
        ? { targetIdentifier: targetIdentifier.trim() }
        : {}),
    }
    void load(filters, undefined, [])
  }

  function reset() {
    setFrom('')
    setTo('')
    setSourceService('')
    setDomain('')
    setActorType('')
    setAction('')
    setResult('')
    setTargetIdentifier('')
    void load({}, undefined, [])
  }

  function nextPage() {
    if (!nextCursor) return
    const updatedHistory = [...cursorHistory, currentCursor ?? '']
    void load(appliedFilters, nextCursor, updatedHistory)
  }

  function previousPage() {
    const previous = cursorHistory.at(-1)
    if (previous === undefined) return
    const updatedHistory = cursorHistory.slice(0, -1)
    void load(appliedFilters, previous || undefined, updatedHistory)
  }

  async function exportCsv() {
    if (!hasLoadedSuccessfully) return
    setExporting(true)
    setExportError('')
    try {
      const filters = { ...appliedFilters }
      delete filters.cursor
      delete filters.limit
      await browserAdminAudit.exportCsv(filters)
    } catch (cause) {
      setExportError(errorMessage(cause))
    } finally {
      setExporting(false)
    }
  }

  return (
    <section className={styles.workspace}>
      <header className={styles.header}>
        <div>
          <span>NHẬT KÝ KIỂM TOÁN</span>
          <h1>Theo dõi hoạt động quản trị</h1>
          <p>
            Tra cứu dấu vết vận hành đã được tối thiểu hóa. Nhật ký không chứa
            nội dung nhật ký cá nhân, câu trả lời sàng lọc, tin nhắn hay thông
            tin xác thực.
          </p>
        </div>
        <button
          onClick={() => void exportCsv()}
          disabled={loading || exporting || !hasLoadedSuccessfully}
        >
          {exporting ? 'Đang xuất…' : 'Xuất CSV theo bộ lọc'}
        </button>
      </header>

      <form className={styles.filters} onSubmit={submit}>
        <label>
          Từ thời điểm
          <input
            type="datetime-local"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label>
          Đến thời điểm
          <input
            type="datetime-local"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
        <label>
          Dịch vụ
          <select
            value={sourceService}
            onChange={(event) => setSourceService(event.target.value)}
          >
            <option value="">Tất cả</option>
            <option value="IDENTITY">Định danh &amp; tài khoản</option>
            <option value="CARE">Chăm sóc &amp; đánh giá</option>
            <option value="CONSULTATION">Tư vấn chuyên gia</option>
            <option value="JOURNAL_AI">Nhật ký &amp; AI</option>
            <option value="COMMUNITY">Cộng đồng</option>
            <option value="CONTENT">Nội dung &amp; tài nguyên</option>
          </select>
        </label>
        <label>
          Phạm vi
          <select
            value={domain}
            onChange={(event) => setDomain(event.target.value)}
          >
            <option value="">Tất cả</option>
            <option value="ACCOUNT_ADMINISTRATION">Quản trị tài khoản</option>
            <option value="SPECIALIST_REVIEW">Kiểm duyệt chuyên gia</option>
            <option value="COMMUNITY_MODERATION">Kiểm duyệt cộng đồng</option>
            <option value="RESOURCE_MANAGEMENT">Quản lý tài nguyên</option>
            <option value="DATA_RETENTION">Lưu giữ &amp; xoá dữ liệu</option>
          </select>
        </label>
        <label>
          Loại tác nhân
          <select
            value={actorType}
            onChange={(event) => setActorType(event.target.value)}
          >
            <option value="">Tất cả</option>
            <option value="ADMIN">Quản trị viên</option>
            <option value="SYSTEM">Hệ thống</option>
          </select>
        </label>
        <label>
          Hành động
          <select
            value={action}
            onChange={(event) => setAction(event.target.value)}
          >
            <option value="">Tất cả</option>
            <option value="ACCOUNT_DISABLED">Tạm ngưng tài khoản</option>
            <option value="ACCOUNT_RESTORED">Khôi phục tài khoản</option>
            <option value="SPECIALIST_APPROVED">Duyệt chuyên gia</option>
            <option value="SPECIALIST_REJECTED">Từ chối chuyên gia</option>
            <option value="SPECIALIST_SUSPENDED">Đình chỉ chuyên gia</option>
            <option value="SPECIALIST_RESTORED">Khôi phục chuyên gia</option>
            <option value="RESOURCE_ARCHIVED">Lưu trữ tài nguyên</option>
            <option value="SAFETY_DIRECTORY_REVIEWED">
              Duyệt danh mục an toàn
            </option>
            <option value="SAFETY_DIRECTORY_DEACTIVATED">
              Ngừng kích hoạt danh mục an toàn
            </option>
            <option value="MODERATION_ACTION_APPLIED">Xử lý kiểm duyệt</option>
            <option value="MODERATION_CASE_RESOLVED">
              Hoàn tất vụ việc kiểm duyệt
            </option>
            <option value="COMMUNITY_POST_REMOVED">
              Gỡ bài viết cộng đồng
            </option>
            <option value="COMMUNITY_USER_SUSPENDED">
              Đình chỉ người dùng cộng đồng
            </option>
          </select>
        </label>
        <label>
          Kết quả
          <select
            value={result}
            onChange={(event) => setResult(event.target.value)}
          >
            <option value="">Tất cả</option>
            <option value="SUCCEEDED">Thành công</option>
            <option value="DENIED">Bị từ chối</option>
            <option value="FAILED">Thất bại</option>
          </select>
        </label>
        <label className={styles.target}>
          Mã đối tượng an toàn
          <input
            value={targetIdentifier}
            onChange={(event) => setTargetIdentifier(event.target.value)}
            placeholder="account:… hoặc tombstone:…"
          />
        </label>
        <div className={styles.filterActions}>
          <button type="submit" disabled={loading}>
            Áp dụng bộ lọc
          </button>
          <button type="button" onClick={reset} disabled={loading}>
            Xóa bộ lọc
          </button>
        </div>
      </form>

      {browseError && (
        <p className={styles.error} role="alert" data-testid="browse-error">
          {browseError}
        </p>
      )}

      {exportError && (
        <p className={styles.error} role="alert" data-testid="export-error">
          {exportError}
        </p>
      )}

      <div className={styles.summary} role="status">
        <div>
          <strong>
            {loading ? 'Đang tải…' : `${items.length} sự kiện trên trang này`}
          </strong>
          {hasLoadedSuccessfully && (
            <span
              className={styles.queryBadge}
              data-testid="displayed-query-badge"
            >
              {isDraftDirty
                ? 'Đang hiển thị kết quả của bộ lọc trước đó (chưa áp dụng thay đổi)'
                : 'Đang hiển thị theo bộ lọc hiện tại'}
            </span>
          )}
        </div>
        {effectiveRange && (
          <span>
            {new Date(effectiveRange.from).toLocaleString('vi-VN')} –{' '}
            {new Date(effectiveRange.to).toLocaleString('vi-VN')}
          </span>
        )}
      </div>

      {!loading && items.length === 0 ? (
        <div className={styles.empty}>
          <h2>Không có sự kiện phù hợp</h2>
          <p>Thử đổi khoảng thời gian hoặc xóa bớt bộ lọc.</p>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table>
            <thead>
              <tr>
                <th>Thời điểm</th>
                <th>Hành động</th>
                <th>Kết quả</th>
                <th>Tác nhân</th>
                <th>Đối tượng</th>
                <th>Correlation ID</th>
              </tr>
            </thead>
            <tbody>
              {items.map((event) => (
                <tr key={event.eventId}>
                  <td>{new Date(event.occurredAt).toLocaleString('vi-VN')}</td>
                  <td>
                    <strong>
                      {actionLabels[event.action] ?? event.action}
                    </strong>
                    <small>
                      {serviceLabels[event.sourceService] ??
                        event.sourceService}
                      {' · '}
                      {domainLabels[event.domain] ?? event.domain}
                    </small>
                  </td>
                  <td>
                    <span data-result={event.result}>
                      {resultLabels[event.result]}
                    </span>
                  </td>
                  <td>
                    <div>
                      <strong>
                        {event.actorType === 'ADMIN'
                          ? 'Quản trị viên'
                          : 'Hệ thống'}
                      </strong>
                    </div>
                    <code>{actorLabel(event.actorIdentifier)}</code>
                  </td>
                  <td>
                    <code>{technicalIdentifier(event.targetIdentifier)}</code>
                  </td>
                  <td>
                    <code>{event.correlationId}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className={styles.pagination}>
        <button
          disabled={loading || cursorHistory.length === 0}
          onClick={previousPage}
        >
          Trang trước
        </button>
        <button disabled={loading || !nextCursor} onClick={nextPage}>
          Trang sau
        </button>
      </div>

      {effectiveRange && (
        <p className={styles.retention}>
          Dữ liệu trước{' '}
          {new Date(effectiveRange.retention).toLocaleDateString('vi-VN')} không
          nằm trong phạm vi tra cứu. Mỗi lần tìm kiếm tối đa 90 ngày; tệp xuất
          tối đa 5.000 dòng và 5 MiB.
        </p>
      )}
    </section>
  )
}
