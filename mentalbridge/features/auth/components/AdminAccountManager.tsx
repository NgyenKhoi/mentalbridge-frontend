'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  BadgeCheck,
  Check,
  CircleAlert,
  Copy,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react'
import { ApiError } from '@/lib/api/api-error'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import type {
  AccountDetail,
  AccountStatus,
  IdentityRole,
} from '../api/identity-contract'
import {
  browserAdminAccounts,
  type AccountSearch,
} from '../api/browser-admin-accounts'
import { browserConsultation } from '@/features/specialist-profile/api/browser-client'
import styles from './AdminAccountManager.module.css'

const statusLabels: Record<AccountStatus, string> = {
  PENDING_EMAIL_VERIFICATION: 'Chờ xác minh email',
  ACTIVE: 'Đang hoạt động',
  DISABLED: 'Đã tạm ngưng',
  DELETION_PENDING: 'Chờ xóa',
  DELETED: 'Đã xóa',
}

const statusTabs: { value: AccountStatus | ''; label: string }[] = [
  { value: '', label: 'Tất cả' },
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'PENDING_EMAIL_VERIFICATION', label: 'Chờ xác minh' },
  { value: 'DISABLED', label: 'Đã tạm ngưng' },
  { value: 'DELETION_PENDING', label: 'Chờ xóa' },
]

const roleLabels: Record<IdentityRole, string> = {
  USER: 'Người dùng',
  SPECIALIST: 'Chuyên gia',
  ADMIN: 'Quản trị viên',
}

const roleTabs: { value: IdentityRole | ''; label: string }[] = [
  { value: '', label: 'Tất cả vai trò' },
  { value: 'USER', label: 'Người dùng' },
  { value: 'SPECIALIST', label: 'Chuyên gia' },
]

const suspensionReasons = {
  SAFETY_CONCERN: 'Quan ngại an toàn',
  POLICY_VIOLATION: 'Vi phạm chính sách',
  ACCOUNT_REVIEW_REQUIRED: 'Cần rà soát tài khoản',
} as const

type SuspensionReason = keyof typeof suspensionReasons
type Filters = {
  status: AccountStatus | ''
  role: IdentityRole | ''
  email: string
}

const PAGE_LIMIT = 20

// Identity keeps no names; only specialists have one, in their consultation profile.
async function specialistNames(accounts: readonly AccountDetail[]) {
  const ids = accounts
    .filter((account) => account.roles.includes('SPECIALIST'))
    .map((account) => account.accountId)
  const results = await Promise.allSettled(
    ids.map((id) => browserConsultation.detail(id)),
  )
  return Object.fromEntries(
    results.flatMap((result, index) =>
      result.status === 'fulfilled' && result.value.data.displayName
        ? [[ids[index], result.value.data.displayName] as const]
        : [],
    ),
  )
}

function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Bạn không có quyền quản trị tài khoản.'
    if (error.status === 412 || error.code === 'VERSION_CONFLICT') {
      return 'Tài khoản đã thay đổi. Hãy tải trạng thái mới nhất trước khi thử lại.'
    }
    if (error.status === 404) return 'Không tìm thấy tài khoản.'
  }
  return error instanceof Error ? error.message : 'Không thể xử lý yêu cầu.'
}

function initials(label: string) {
  const words = label
    .split('@')[0]
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words.at(-2)![0] + words.at(-1)![0]).toUpperCase()
}

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
})
const timeFormat = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Ho_Chi_Minh',
})
const shortDate = (value: string) => dateFormat.format(new Date(value))
const fullMoment = (value: string) =>
  `${dateFormat.format(new Date(value))} · ${timeFormat.format(new Date(value))}`

function StatusDot({ status }: { status: AccountStatus }) {
  return (
    <div className={styles.status} data-status={status}>
      <i aria-hidden="true" />
      {statusLabels[status]}
    </div>
  )
}

export default function AdminAccountManager() {
  const { confirm, showActionToast } = useFeedback()
  const [filters, setFilters] = useState<Filters>({
    status: '',
    role: '',
    email: '',
  })
  const [emailDraft, setEmailDraft] = useState('')
  const [items, setItems] = useState<AccountDetail[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [cursorHistory, setCursorHistory] = useState<string[]>([])
  const [currentCursor, setCurrentCursor] = useState<string | undefined>()
  const [selected, setSelected] = useState<AccountDetail | null>(null)
  // While another account's detail loads, the panel still shows the previous one: no actions on it.
  const [inspecting, setInspecting] = useState(false)
  const [etag, setEtag] = useState<string | null>(null)
  const [reason, setReason] = useState<SuspensionReason>('SAFETY_CONCERN')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(false)
  const [copied, setCopied] = useState(false)
  // Only the latest detail read may fill the panel: a late answer for an earlier row must not
  // replace the account the admin opened last (its "Tạm ngưng" would act on the wrong account).
  const inspectRequest = useRef(0)
  // Only the latest search may fill the table.
  const searchRequest = useRef(0)
  const detailRef = useRef<HTMLElement>(null)

  async function search(next: Filters, cursor?: string) {
    const request = ++searchRequest.current
    setLoading(true)
    setError('')
    setConflict(false)
    try {
      const query: AccountSearch = {
        ...(next.status ? { status: next.status } : {}),
        ...(next.role ? { role: next.role } : {}),
        ...(next.email.trim() ? { email: next.email.trim() } : {}),
        ...(cursor ? { cursor } : {}),
        limit: PAGE_LIMIT,
      }
      const page = await browserAdminAccounts.search(query)
      if (request !== searchRequest.current) return
      setItems(page.items)
      setNextCursor(page.nextCursor ?? null)
      setCurrentCursor(cursor)
      void specialistNames(page.items).then((found) => {
        if (request === searchRequest.current)
          setNames((known) => ({ ...known, ...found }))
      })
    } catch (cause) {
      if (request === searchRequest.current) setError(errorMessage(cause))
    } finally {
      if (request === searchRequest.current) setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void search({ status: '', role: '', email: '' })
    return () => {
      searchRequest.current += 1
    }
  }, [])

  function resetSelection() {
    inspectRequest.current += 1
    setInspecting(false)
    setSelected(null)
    setEtag(null)
  }

  function applyFilters(next: Filters) {
    setFilters(next)
    setCursorHistory([])
    resetSelection()
    void search(next)
  }

  function submitEmail(event: FormEvent) {
    event.preventDefault()
    applyFilters({ ...filters, email: emailDraft })
  }

  function clearEmail() {
    setEmailDraft('')
    if (filters.email) applyFilters({ ...filters, email: '' })
  }

  function resetFilters() {
    setEmailDraft('')
    applyFilters({ status: '', role: '', email: '' })
  }

  // The new page is announced by moving focus to the list heading.
  async function turnPage(cursor: string | undefined) {
    resetSelection()
    await search(filters, cursor)
    document.getElementById('accounts-title')?.focus()
  }

  function nextPage() {
    if (!nextCursor || loading) return
    setCursorHistory((history) => [...history, currentCursor ?? ''])
    void turnPage(nextCursor)
  }

  function previousPage() {
    const previous = cursorHistory.at(-1)
    if (previous === undefined || loading) return
    setCursorHistory((history) => history.slice(0, -1))
    void turnPage(previous || undefined)
  }

  async function inspect(accountId: string) {
    const request = ++inspectRequest.current
    setError('')
    setConflict(false)
    setInspecting(true)
    try {
      const result = await browserAdminAccounts.detail(accountId)
      if (request !== inspectRequest.current) return
      setSelected(result.data)
      setEtag(result.etag)
      setCopied(false)
      // Below the two-column width the detail sits under the table: bring it into view.
      if (window.matchMedia?.('(max-width: 1199px)').matches) {
        requestAnimationFrame(() =>
          detailRef.current?.scrollIntoView({
            block: 'start',
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)')
              .matches
              ? 'auto'
              : 'smooth',
          }),
        )
      }
    } catch (cause) {
      if (request === inspectRequest.current) setError(errorMessage(cause))
    } finally {
      if (request === inspectRequest.current) setInspecting(false)
    }
  }

  async function refreshSelected() {
    if (selected) await inspect(selected.accountId)
  }

  async function copyEmail(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard can be blocked; the email stays selectable.
    }
  }

  async function changeState() {
    if (!selected || !etag || selected.roles.includes('ADMIN')) return
    const restoring = selected.status === 'DISABLED'
    const impact = selected.roles.includes('SPECIALIST')
      ? 'Các phiên đăng nhập hiện tại sẽ bị thu hồi. Hồ sơ và lịch hẹn chuyên gia sẽ tự động tạm ngưng trên hệ thống tư vấn.'
      : 'Các phiên đăng nhập hiện tại sẽ bị thu hồi và đăng nhập mới bị chặn cho đến khi tài khoản được khôi phục.'
    const approved = await confirm({
      title: restoring ? 'Khôi phục tài khoản?' : 'Tạm ngưng tài khoản?',
      description: restoring
        ? 'Tài khoản có thể đăng nhập lại theo trạng thái xác minh email hiện tại. Các tác động đã xảy ra ở dịch vụ khác không được tự động hoàn tác.'
        : impact,
      confirmLabel: restoring ? 'Khôi phục' : 'Tạm ngưng',
      tone: restoring ? 'warning' : 'danger',
    })
    if (!approved) return

    setBusy(true)
    setError('')
    setConflict(false)
    try {
      const result = await browserAdminAccounts.changeState(
        selected.accountId,
        restoring
          ? { status: 'ACTIVE', reasonCode: 'REVIEW_COMPLETED' }
          : { status: 'DISABLED', reasonCode: reason },
        etag,
      )
      setSelected(result.data)
      setEtag(result.etag)
      setItems((current) =>
        current.map((item) =>
          item.accountId === result.data.accountId ? result.data : item,
        ),
      )
      showActionToast({
        title: restoring
          ? 'Đã khôi phục tài khoản.'
          : 'Đã tạm ngưng tài khoản.',
        tone: 'success',
      })
    } catch (cause) {
      const stale =
        cause instanceof ApiError &&
        (cause.status === 412 || cause.code === 'VERSION_CONFLICT')
      setConflict(stale)
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const actionable =
    !inspecting &&
    selected &&
    !selected.roles.includes('ADMIN') &&
    ['ACTIVE', 'PENDING_EMAIL_VERIFICATION', 'DISABLED'].includes(
      selected.status,
    )
  const filtered = Boolean(filters.status || filters.role || filters.email)
  const label = (account: AccountDetail) =>
    names[account.accountId] ?? account.email
  const roles = (account: AccountDetail) =>
    account.roles.map((item) => roleLabels[item]).join(', ')

  return (
    <section className={styles.workspace}>
      <header className={styles.header}>
        <div>
          <h1>Quản trị trạng thái tài khoản</h1>
          <p>
            Tra cứu trạng thái, tạm ngưng hoặc khôi phục tài khoản. Không hiển
            thị dữ liệu sức khỏe hay nội dung hỗ trợ riêng tư.
          </p>
        </div>
      </header>

      <div
        className={styles.toolbar}
        role="search"
        aria-label="Bộ lọc tài khoản"
      >
        <div
          className={styles.statusTabs}
          role="group"
          aria-label="Lọc theo trạng thái tài khoản"
        >
          {statusTabs.map((tab) => (
            <button
              key={tab.value || 'all'}
              type="button"
              aria-pressed={filters.status === tab.value}
              onClick={() =>
                filters.status !== tab.value &&
                applyFilters({ ...filters, status: tab.value })
              }
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className={styles.toolbarEnd}>
          <div
            className={styles.roleTabs}
            role="group"
            aria-label="Lọc theo vai trò"
          >
            {roleTabs.map((tab) => (
              <button
                key={tab.value || 'all'}
                type="button"
                aria-pressed={filters.role === tab.value}
                onClick={() =>
                  filters.role !== tab.value &&
                  applyFilters({ ...filters, role: tab.value })
                }
              >
                {tab.label}
              </button>
            ))}
          </div>
          <form className={styles.search} onSubmit={submitEmail} noValidate>
            <Search size={15} aria-hidden="true" />
            <input
              type="email"
              name="email"
              autoComplete="off"
              spellCheck={false}
              value={emailDraft}
              onChange={(event) => setEmailDraft(event.target.value)}
              aria-label="Email chính xác"
              placeholder="Tìm theo email chính xác"
              enterKeyHint="search"
            />
            {emailDraft && (
              <button
                type="button"
                className={styles.clear}
                onClick={clearEmail}
                aria-label="Xóa email tìm kiếm"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
            <button type="submit" className={styles.searchSubmit}>
              Tìm tài khoản
            </button>
          </form>
        </div>
      </div>

      {(error || (conflict && selected)) && (
        <div className={styles.alert} role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          <div>{error}</div>
          {conflict && selected && (
            <button type="button" onClick={() => void refreshSelected()}>
              Tải trạng thái mới nhất
            </button>
          )}
        </div>
      )}

      <div className={styles.layout}>
        <section className={styles.table} aria-labelledby="accounts-title">
          <div className={styles.tableHead}>
            <h2 id="accounts-title" tabIndex={-1}>
              Danh sách tài khoản
            </h2>
            <div className={styles.count} aria-live="polite">
              {loading
                ? 'Đang tải…'
                : `${items.length} tài khoản trên trang này`}
            </div>
          </div>

          {loading && items.length === 0 ? (
            <ul className={styles.skeleton} aria-hidden="true">
              {[0, 1, 2, 3, 4].map((row) => (
                <li key={row}>
                  <i />
                  <span />
                </li>
              ))}
            </ul>
          ) : items.length === 0 ? (
            <div className={styles.empty} role="status">
              <strong>Không tìm thấy tài khoản phù hợp</strong>
              <div>
                {filtered
                  ? 'Thử email khác hoặc xem tất cả trạng thái.'
                  : 'Chưa có tài khoản nào.'}
              </div>
              {filtered && (
                <button type="button" onClick={resetFilters}>
                  <RotateCcw size={14} aria-hidden="true" />
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          ) : (
            <table data-loading={loading || undefined}>
              <thead>
                <tr>
                  <th scope="col">Tài khoản</th>
                  <th scope="col" className={styles.roleCol}>
                    Vai trò
                  </th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col" className={styles.dateCol}>
                    Cập nhật
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((account) => {
                  const current = selected?.accountId === account.accountId
                  return (
                    <tr
                      key={account.accountId}
                      data-current={current || undefined}
                    >
                      <td>
                        <button
                          type="button"
                          className={styles.rowButton}
                          onClick={() => void inspect(account.accountId)}
                          aria-pressed={current}
                        >
                          <span
                            className={styles.avatar}
                            data-role={account.roles[0]}
                            aria-hidden="true"
                          >
                            {initials(label(account))}
                          </span>
                          <span className={styles.who}>
                            <strong>{label(account)}</strong>
                            {names[account.accountId] && (
                              <span className={styles.mail}>
                                {account.email}
                              </span>
                            )}
                            <span className={styles.roleInline}>
                              {roles(account)}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className={styles.roleCol}>{roles(account)}</td>
                      <td>
                        <StatusDot status={account.status} />
                      </td>
                      <td className={styles.dateCol}>
                        {shortDate(account.updatedAt)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}

          {(cursorHistory.length > 0 || nextCursor) && (
            <nav className={styles.pager} aria-label="Phân trang tài khoản">
              <button
                type="button"
                disabled={cursorHistory.length === 0 || loading}
                onClick={previousPage}
              >
                Trang trước
              </button>
              <div>Trang {cursorHistory.length + 1}</div>
              <button
                type="button"
                disabled={!nextCursor || loading}
                onClick={nextPage}
              >
                Trang sau
              </button>
            </nav>
          )}
        </section>

        <aside
          ref={detailRef}
          className={styles.inspector}
          aria-label="Chi tiết tài khoản đã chọn"
          data-loading={inspecting || undefined}
        >
          {inspecting && (
            <div className={styles.loadingLine} role="status">
              Đang tải chi tiết tài khoản…
            </div>
          )}
          {!selected ? (
            !inspecting && (
              <div className={styles.inspectorEmpty}>
                <ShieldCheck size={22} aria-hidden="true" />
                <strong>Chọn một tài khoản</strong>
                <div>Trạng thái và thao tác phù hợp sẽ hiện ở đây.</div>
              </div>
            )
          ) : (
            <div className={styles.inspectorBody} key={selected.accountId}>
              <div className={styles.identity}>
                <span
                  className={styles.avatarLg}
                  data-role={selected.roles[0]}
                  aria-hidden="true"
                >
                  {initials(label(selected))}
                </span>
                <div>
                  <h2>{label(selected)}</h2>
                  <StatusDot status={selected.status} />
                </div>
              </div>

              <dl className={styles.facts}>
                <div>
                  <dt>Email</dt>
                  <dd className={styles.email}>
                    <span>{selected.email}</span>
                    <button
                      type="button"
                      onClick={() => void copyEmail(selected.email)}
                      aria-label={
                        copied ? 'Đã sao chép email' : 'Sao chép email'
                      }
                    >
                      {copied ? (
                        <Check size={14} aria-hidden="true" />
                      ) : (
                        <Copy size={14} aria-hidden="true" />
                      )}
                    </button>
                    <span className={styles.srOnly} role="status">
                      {copied ? 'Đã sao chép email' : ''}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>Vai trò</dt>
                  <dd>{roles(selected)}</dd>
                </div>
                <div>
                  <dt>Xác minh email</dt>
                  <dd className={styles.verify}>
                    {selected.emailVerified ? (
                      <BadgeCheck
                        size={16}
                        className={styles.verified}
                        aria-label="Đã xác minh"
                        role="img"
                      >
                        <title>Đã xác minh</title>
                      </BadgeCheck>
                    ) : (
                      <CircleAlert
                        size={16}
                        className={styles.unverified}
                        aria-label="Chưa xác minh"
                        role="img"
                      >
                        <title>Chưa xác minh</title>
                      </CircleAlert>
                    )}
                    <div aria-hidden="true">
                      {selected.emailVerified ? 'Đã xác minh' : 'Chưa xác minh'}
                    </div>
                  </dd>
                </div>
                <div>
                  <dt>Cập nhật</dt>
                  <dd>{fullMoment(selected.updatedAt)}</dd>
                </div>
              </dl>

              <div className={styles.actions}>
                {selected.roles.includes('ADMIN') ? (
                  <div className={styles.note}>
                    Tài khoản ADMIN chuyên dụng được bảo vệ và không thể thay
                    đổi tại đây.
                  </div>
                ) : actionable ? (
                  selected.status === 'DISABLED' ? (
                    <button
                      type="button"
                      className={styles.restore}
                      disabled={busy}
                      onClick={() => void changeState()}
                    >
                      <UserCheck size={16} aria-hidden="true" />
                      {busy ? 'Đang cập nhật…' : 'Khôi phục tài khoản'}
                    </button>
                  ) : (
                    <>
                      <label>
                        Lý do tạm ngưng
                        <select
                          value={reason}
                          onChange={(event) =>
                            setReason(event.target.value as SuspensionReason)
                          }
                        >
                          {Object.entries(suspensionReasons).map(
                            ([value, text]) => (
                              <option key={value} value={value}>
                                {text}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                      <button
                        type="button"
                        className={styles.danger}
                        disabled={busy}
                        onClick={() => void changeState()}
                      >
                        <ShieldAlert size={16} aria-hidden="true" />
                        {busy ? 'Đang cập nhật…' : 'Tạm ngưng tài khoản'}
                      </button>
                    </>
                  )
                ) : inspecting ? null : (
                  <div className={styles.note}>
                    {selected.status === 'DELETION_PENDING'
                      ? 'Tài khoản đang chờ xóa nên không thể tạm ngưng hay khôi phục tại đây.'
                      : 'Không thể tạm ngưng hoặc khôi phục tài khoản ở trạng thái này.'}
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  )
}
