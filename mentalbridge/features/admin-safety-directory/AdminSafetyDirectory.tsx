'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CircleAlert,
  ExternalLink,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { Dialog } from '@/components/ui/Dialog'
import { ApiError } from '@/lib/api/api-error'
import {
  safetyDirectoryAdminApi,
  type SafetyDirectoryAdminEntry,
  type SafetyDirectoryEntryInput,
} from '@/lib/content/safety-directory-admin'
import SafetyDirectoryForm from './SafetyDirectoryForm'
import {
  STATE_LABEL,
  coverageLine,
  displayState,
  formatDate,
  mapUrl,
  matchesSearch,
  validUntil,
  type DisplayState,
} from './model'
import styles from './AdminSafetyDirectory.module.css'

type Tab = 'ALL' | DisplayState
const TABS: readonly (readonly [Tab, string])[] = [
  ['ALL', 'Tất cả'],
  ['PENDING', STATE_LABEL.PENDING],
  ['CURRENT', STATE_LABEL.CURRENT],
  ['EXPIRED', STATE_LABEL.EXPIRED],
  ['OFF', STATE_LABEL.OFF],
]

type Problem = { message: string; conflict: boolean }

function problemFrom(error: unknown): Problem {
  if (
    error instanceof ApiError &&
    (error.status === 409 || error.code === 'DIRECTORY_VERSION_CONFLICT')
  ) {
    return {
      message: 'Cơ sở vừa được người khác thay đổi. Tải lại để xem bản mới.',
      conflict: true,
    }
  }
  if (error instanceof ApiError && error.status === 403)
    return {
      message: 'Bạn không có quyền quản lý cơ sở hỗ trợ.',
      conflict: false,
    }
  if (error instanceof ApiError && error.status === 422)
    return {
      message: 'Thông tin chưa hợp lệ. Kiểm tra lại các trường rồi thử lại.',
      conflict: false,
    }
  return {
    message: 'Chưa xử lý được yêu cầu. Dữ liệu cũ vẫn giữ nguyên, hãy thử lại.',
    conflict: false,
  }
}

function Pill({ state }: { state: DisplayState }) {
  return (
    <span className={styles.pill} data-state={state}>
      <i aria-hidden="true" />
      {STATE_LABEL[state]}
    </span>
  )
}

export default function AdminSafetyDirectory() {
  const { confirm, showActionToast } = useFeedback()
  const [items, setItems] = useState<SafetyDirectoryAdminEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [tab, setTab] = useState<Tab>('ALL')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  // `key` remounts the form so every open starts from the entry's saved values.
  const [form, setForm] = useState<{
    key: number
    open: boolean
    entry: SafetyDirectoryAdminEntry | null
  } | null>(null)
  const [activating, setActivating] =
    useState<SafetyDirectoryAdminEntry | null>(null)
  const [acknowledged, setAcknowledged] = useState(false)
  const loadRequest = useRef(0)
  // One retry key per create attempt, so a repeated submit cannot add the entry twice.
  const idempotencyKey = useRef('')
  const detailRef = useRef<HTMLElement>(null)
  // The button that opened the dialog disappears with the state change, so focus goes to the detail.
  const focusDetail = useCallback(() => detailRef.current, [])

  async function load() {
    const request = ++loadRequest.current
    setLoading(true)
    setLoadError(false)
    try {
      const list = await safetyDirectoryAdminApi.list()
      if (request === loadRequest.current) setItems(list)
    } catch {
      if (request === loadRequest.current) setLoadError(true)
    } finally {
      if (request === loadRequest.current) setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load()
    return () => {
      loadRequest.current += 1
    }
  }, [])

  function reload() {
    setProblem(null)
    void load()
  }

  async function mutate(
    run: () => Promise<SafetyDirectoryAdminEntry>,
    done: string,
  ) {
    setBusy(true)
    setProblem(null)
    try {
      const saved = await run()
      setItems((current) =>
        current.some((item) => item.directoryEntryId === saved.directoryEntryId)
          ? current.map((item) =>
              item.directoryEntryId === saved.directoryEntryId ? saved : item,
            )
          : [saved, ...current],
      )
      setSelectedId(saved.directoryEntryId)
      showActionToast({ title: done, tone: 'success' })
      return true
    } catch (cause) {
      const next = problemFrom(cause)
      setProblem(next)
      if (next.conflict) {
        closeForm()
        setActivating(null)
      }
      return false
    } finally {
      setBusy(false)
    }
  }

  function openForm(entry: SafetyDirectoryAdminEntry | null) {
    setProblem(null)
    idempotencyKey.current = crypto.randomUUID()
    setForm({ key: Date.now(), open: true, entry })
  }

  // The form stays mounted while it closes, so the dialog can animate out and return focus.
  function closeForm() {
    setForm((current) => current && { ...current, open: false })
  }

  async function submitForm(input: SafetyDirectoryEntryInput) {
    const target = form?.entry
    const ok = await mutate(
      () =>
        target
          ? safetyDirectoryAdminApi.update(
              target.directoryEntryId,
              target.recordVersion,
              input,
            )
          : safetyDirectoryAdminApi.create(input, idempotencyKey.current),
      target ? 'Đã lưu. Cơ sở cần được kích hoạt lại.' : 'Đã thêm cơ sở.',
    )
    if (ok) closeForm()
  }

  async function activate() {
    if (!activating || !acknowledged) return
    const ok = await mutate(
      () =>
        safetyDirectoryAdminApi.review(
          activating.directoryEntryId,
          activating.recordVersion,
        ),
      'Đã kích hoạt cơ sở.',
    )
    if (ok) setActivating(null)
  }

  async function deactivate(entry: SafetyDirectoryAdminEntry) {
    const approved = await confirm({
      title: 'Tắt cơ sở này?',
      description: 'Người dùng sẽ không thấy cơ sở này nữa.',
      confirmLabel: 'Tắt cơ sở',
      cancelLabel: 'Huỷ',
      tone: 'danger',
    })
    if (!approved) return
    const ok = await mutate(
      () =>
        safetyDirectoryAdminApi.deactivate(
          entry.directoryEntryId,
          entry.recordVersion,
        ),
      'Đã tắt cơ sở.',
    )
    if (ok) detailRef.current?.focus()
  }

  function select(id: string) {
    setSelectedId(id)
    // Below the two-column width the detail sits under the list: bring it into view.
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
  }

  const counts = items.reduce<Record<Tab, number>>(
    (total, item) => {
      total[displayState(item)] += 1
      return total
    },
    { ALL: items.length, PENDING: 0, CURRENT: 0, EXPIRED: 0, OFF: 0 },
  )
  const shown = items.filter(
    (item) =>
      (tab === 'ALL' || displayState(item) === tab) &&
      matchesSearch(item, query),
  )
  const selected =
    items.find((item) => item.directoryEntryId === selectedId) ?? null
  const filtered = tab !== 'ALL' || query.trim() !== ''
  const pageProblem =
    problem && (problem.conflict || (!form?.open && !activating))
      ? problem
      : null

  return (
    <section className={styles.workspace}>
      <header className={styles.header}>
        <div>
          <h1>Cơ sở hỗ trợ</h1>
          <p>Chỉ cơ sở đã kích hoạt mới hiện cho người dùng.</p>
        </div>
        <button
          type="button"
          className={styles.primary}
          onClick={() => openForm(null)}
        >
          <Plus size={16} aria-hidden="true" />
          Thêm cơ sở
        </button>
      </header>

      <div className={styles.toolbar} role="search" aria-label="Bộ lọc cơ sở">
        <div
          className={styles.tabs}
          role="group"
          aria-label="Lọc theo trạng thái"
        >
          {TABS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={tab === value}
              onClick={() => setTab(value)}
            >
              {label}
              <span className={styles.tabCount}>{counts[value]}</span>
            </button>
          ))}
        </div>
        <div className={styles.search}>
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Tìm theo tên hoặc địa chỉ"
            placeholder="Tìm theo tên hoặc địa chỉ"
            autoComplete="off"
            spellCheck={false}
          />
          {query && (
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => setQuery('')}
              aria-label="Xoá tìm kiếm"
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {pageProblem && (
        <div className={styles.alert} role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          <div>{pageProblem.message}</div>
          {pageProblem.conflict && (
            <button type="button" onClick={reload}>
              Tải lại
            </button>
          )}
        </div>
      )}

      <div className={styles.layout}>
        <section className={styles.list} aria-labelledby="sd-admin-list-title">
          <div className={styles.listHead}>
            <h2 id="sd-admin-list-title">Danh sách cơ sở</h2>
            <div className={styles.count} aria-live="polite">
              {loading ? 'Đang tải…' : `${shown.length} cơ sở`}
            </div>
          </div>

          {loading && items.length === 0 ? (
            <ul className={styles.skeleton} aria-hidden="true">
              {[0, 1, 2, 3, 4].map((row) => (
                <li key={row}>
                  <span />
                </li>
              ))}
            </ul>
          ) : loadError ? (
            <div className={styles.empty} role="alert">
              <strong>Chưa tải được danh sách cơ sở</strong>
              <div>Dữ liệu hiện có không bị thay đổi.</div>
              <button type="button" onClick={reload}>
                <RotateCcw size={14} aria-hidden="true" />
                Thử lại
              </button>
            </div>
          ) : shown.length === 0 ? (
            <div className={styles.empty} role="status">
              <strong>
                {filtered ? 'Không có cơ sở phù hợp' : 'Chưa có cơ sở nào'}
              </strong>
              {filtered ? (
                <button
                  type="button"
                  onClick={() => {
                    setTab('ALL')
                    setQuery('')
                  }}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  Đặt lại bộ lọc
                </button>
              ) : (
                <button type="button" onClick={() => openForm(null)}>
                  <Plus size={14} aria-hidden="true" />
                  Thêm cơ sở
                </button>
              )}
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th scope="col">Cơ sở</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col" className={styles.dateCol}>
                    Hiệu lực đến
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((entry) => {
                  const current = entry.directoryEntryId === selectedId
                  const until = validUntil(entry)
                  return (
                    <tr
                      key={entry.directoryEntryId}
                      data-current={current || undefined}
                    >
                      <td>
                        <button
                          type="button"
                          className={styles.rowButton}
                          aria-pressed={current}
                          onClick={() => select(entry.directoryEntryId)}
                        >
                          <strong>{entry.name}</strong>
                          <span>
                            {entry.type === 'FACILITY' ? 'Cơ sở' : 'Đường dây'}{' '}
                            · {coverageLine(entry)}
                          </span>
                          {!entry.location && (
                            <span className={styles.muted}>Chưa có toạ độ</span>
                          )}
                        </button>
                      </td>
                      <td>
                        <Pill state={displayState(entry)} />
                      </td>
                      <td className={styles.dateCol}>{until ?? '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </section>

        <aside
          ref={detailRef}
          tabIndex={-1}
          className={styles.inspector}
          aria-label="Chi tiết cơ sở đã chọn"
        >
          {!selected ? (
            <div className={styles.inspectorEmpty}>
              <MapPin size={22} aria-hidden="true" />
              <strong>Chọn một cơ sở</strong>
              <div>Thông tin và thao tác phù hợp sẽ hiện ở đây.</div>
            </div>
          ) : (
            <Detail
              key={selected.directoryEntryId}
              entry={selected}
              busy={busy}
              onActivate={() => {
                setAcknowledged(false)
                setProblem(null)
                setActivating(selected)
              }}
              onEdit={() => openForm(selected)}
              onDeactivate={() => void deactivate(selected)}
            />
          )}
        </aside>
      </div>

      {form && (
        <SafetyDirectoryForm
          key={form.key}
          open={form.open}
          entry={form.entry}
          busy={busy}
          error={problem && !problem.conflict ? problem.message : ''}
          onSubmit={(input) => void submitForm(input)}
          onClose={() => {
            closeForm()
            setProblem(null)
          }}
        />
      )}

      <Dialog
        open={activating !== null}
        onOpenChange={(open) => !open && !busy && setActivating(null)}
        labelledBy="sd-activate-title"
        describedBy="sd-activate-description"
        restoreFocusTo={focusDetail}
        className={styles.confirmDialog}
      >
        {activating && (
          <div className={styles.dialogBody}>
            <h2 id="sd-activate-title">Kích hoạt {activating.name}?</h2>
            <p id="sd-activate-description">
              Kích hoạt nghĩa là bạn xác nhận đã đối chiếu tên, số điện thoại,
              địa chỉ và khu vực với nguồn. Cơ sở sẽ hiện cho người dùng trong
              90 ngày.
            </p>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(event) => setAcknowledged(event.target.checked)}
              />
              Tôi đã đối chiếu với nguồn
            </label>
            {problem && !problem.conflict && (
              <p className={styles.formError} role="alert">
                {problem.message}
              </p>
            )}
            <div className={styles.dialogActions}>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => setActivating(null)}
                disabled={busy}
              >
                Huỷ
              </button>
              <button
                type="button"
                className={styles.primary}
                onClick={() => void activate()}
                disabled={!acknowledged || busy}
              >
                {busy ? 'Đang kích hoạt…' : 'Kích hoạt'}
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </section>
  )
}

function Detail({
  entry,
  busy,
  onActivate,
  onEdit,
  onDeactivate,
}: Readonly<{
  entry: SafetyDirectoryAdminEntry
  busy: boolean
  onActivate: () => void
  onEdit: () => void
  onDeactivate: () => void
}>) {
  const state = displayState(entry)
  const until = validUntil(entry)
  const location = entry.location ?? null
  return (
    <div className={styles.detail}>
      <div className={styles.detailHead}>
        <h2>{entry.name}</h2>
        <Pill state={state} />
      </div>

      <div className={styles.actions}>
        {state !== 'CURRENT' && (
          <button
            type="button"
            className={styles.primary}
            disabled={busy}
            onClick={onActivate}
          >
            Kích hoạt
          </button>
        )}
        <button
          type="button"
          className={styles.secondary}
          disabled={busy}
          onClick={onEdit}
        >
          Sửa
        </button>
        {entry.active && (
          <button
            type="button"
            className={styles.danger}
            disabled={busy}
            onClick={onDeactivate}
          >
            Tắt
          </button>
        )}
      </div>

      <dl className={styles.facts}>
        <div>
          <dt>Số điện thoại</dt>
          <dd>
            <a href={`tel:${entry.phone.replace(/\s+/g, '')}`}>{entry.phone}</a>
          </dd>
        </div>
        {entry.address && (
          <div>
            <dt>Địa chỉ</dt>
            <dd>{entry.address}</dd>
          </div>
        )}
        <div>
          <dt>Khu vực</dt>
          <dd>{coverageLine(entry)}</dd>
        </div>
        <div>
          <dt>Toạ độ</dt>
          <dd>
            {location ? (
              <>
                <span>
                  {location.latitude}, {location.longitude}
                </span>
                <a
                  className={styles.inlineLink}
                  href={mapUrl(location)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Mở bản đồ
                  <ExternalLink size={13} aria-hidden="true" />
                </a>
              </>
            ) : (
              <span className={styles.muted}>Chưa có toạ độ</span>
            )}
          </dd>
        </div>
        <div>
          <dt>Nguồn</dt>
          <dd>
            <a
              className={styles.inlineLink}
              href={entry.sourceReference}
              target="_blank"
              rel="noopener noreferrer"
            >
              {entry.sourceName}
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          </dd>
        </div>
        <div>
          <dt>Ngày lấy nguồn</dt>
          <dd>{formatDate(entry.sourceRetrievedAt)}</dd>
        </div>
        {entry.reviewedAt && (
          <div>
            <dt>Đã rà soát</dt>
            <dd>{formatDate(entry.reviewedAt)}</dd>
          </div>
        )}
        {until && (
          <div>
            <dt>Hiệu lực đến</dt>
            <dd>{until}</dd>
          </div>
        )}
      </dl>
    </div>
  )
}
