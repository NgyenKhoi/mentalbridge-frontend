'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { MessageSquare, RotateCw, Video } from 'lucide-react'
import { ApiError } from '@/lib/api/api-error'
import { useAccountLabels } from '@/features/auth/api/use-account-labels'
import type {
  AdminAppointmentItem,
  AppointmentCancellationCreditOutcome,
  AppointmentModality,
  AppointmentStatus,
  ChatSessionOutcome,
} from '@/lib/consultation/consultation-validation'
import {
  browserAdminAppointments,
  type AdminAppointmentSearch,
} from '../api/browser-admin-appointments'
import AdminAppointmentDisputes from './AdminAppointmentDisputes'
import styles from './AdminAppointmentMonitor.module.css'

type AppliedAppointmentFilters = Omit<AdminAppointmentSearch, 'cursor'>
type Tone = 'success' | 'warning' | 'danger' | 'info'
type View = 'appointments' | 'disputes'
type StatusGroup = 'ALL' | 'COMPLETED' | 'PENDING' | 'CLOSED'

const STATUS: Record<AppointmentStatus, { label: string; tone: Tone }> = {
  REQUESTED: { label: 'Chờ chuyên gia xác nhận', tone: 'warning' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'info' },
  IN_PROGRESS: { label: 'Đang diễn ra', tone: 'info' },
  SESSION_ENDED: { label: 'Vừa kết thúc', tone: 'warning' },
  COMPLETED: { label: 'Hoàn thành', tone: 'success' },
  REJECTED: { label: 'Chuyên gia từ chối', tone: 'danger' },
  EXPIRED: { label: 'Hết hạn', tone: 'danger' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
}

const GROUPS: Record<Exclude<StatusGroup, 'ALL'>, AppointmentStatus[]> = {
  COMPLETED: ['COMPLETED'],
  PENDING: ['REQUESTED', 'CONFIRMED', 'IN_PROGRESS', 'SESSION_ENDED'],
  CLOSED: ['EXPIRED', 'CANCELLED', 'REJECTED'],
}

const GROUP_LABELS: Record<StatusGroup, string> = {
  ALL: 'Tất cả',
  COMPLETED: 'Hoàn thành',
  PENDING: 'Đang chờ',
  CLOSED: 'Hết hạn hoặc đã hủy',
}

const SETTLEMENT: Record<AdminAppointmentItem['settlementState'], string> = {
  AVAILABLE: 'Chưa giữ lượt',
  HELD: 'Đang giữ lượt',
  CONSUMED: 'Đã trừ lượt',
  FORFEITED: 'Không hoàn lượt',
  REVOKED: 'Đã thu hồi lượt',
}

const OUTCOME: Record<ChatSessionOutcome, string> = {
  COMPLETED: 'Phiên diễn ra đủ thời lượng',
  USER_NO_SHOW: 'Người dùng vắng mặt',
  SPECIALIST_NO_SHOW: 'Chuyên gia vắng mặt',
  BOTH_NO_SHOW: 'Cả hai cùng vắng mặt',
  INSUFFICIENT_EVIDENCE: 'Chưa đủ căn cứ',
  EVIDENCE_REVIEW: 'Đang xem xét căn cứ',
}

const CANCEL_CREDIT: Record<AppointmentCancellationCreditOutcome, string> = {
  RELEASED: 'Đã hoàn lại lượt',
  FORFEITED: 'Không hoàn lượt',
  TRANSFERRED_TO_REPLACEMENT: 'Chuyển sang lịch thay thế',
  REVOKED: 'Đã thu hồi lượt',
}

const MODALITY: Record<AppointmentModality, string> = {
  IN_APP_CHAT: 'Chat trong ứng dụng',
  IN_APP_VIDEO: 'Video trong ứng dụng',
}

const statuses = Object.keys(STATUS) as AppointmentStatus[]

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
})
const timeOnly = new Intl.DateTimeFormat('vi-VN', { timeStyle: 'short' })
const dateOnly = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short' })

function localDateTime(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

function initialRange() {
  const now = Date.now()
  return {
    from: localDateTime(new Date(now - 30 * 24 * 60 * 60 * 1000)),
    to: localDateTime(new Date(now + 30 * 24 * 60 * 60 * 1000)),
  }
}

function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'Bạn không có quyền xem vận hành lịch hẹn.'
    if (error.status === 400)
      return 'Bộ lọc không hợp lệ. Khoảng thời gian tối đa là 180 ngày.'
  }
  return 'Chưa thể tải lịch hẹn. Vui lòng thử lại.'
}

function slot(item: AdminAppointmentItem) {
  const start = new Date(item.scheduledStartAt)
  const end = new Date(item.scheduledEndAt)
  return `${timeOnly.format(start)} - ${timeOnly.format(end)}, ${dateOnly.format(start)}`
}

function timeline(item: AdminAppointmentItem) {
  const steps = [
    { title: 'Người dùng đặt lịch', at: item.requestedAt },
    {
      title:
        item.status === 'REJECTED'
          ? 'Chuyên gia từ chối'
          : 'Chuyên gia xác nhận',
      at: item.decidedAt,
    },
    { title: 'Đã hủy', at: item.cancelledAt },
    { title: 'Phiên kết thúc', at: item.sessionEndedAt },
    { title: 'Quyết toán lượt tư vấn', at: item.sessionSettledAt },
  ]
  return steps.flatMap((step) =>
    step.at ? [{ title: step.title, at: step.at }] : [],
  )
}

function Pill({ tone, children }: Readonly<{ tone: Tone; children: string }>) {
  return <div className={`${styles.pill} ${styles[tone]}`}>{children}</div>
}

function Modality({ modality }: Readonly<{ modality: AppointmentModality }>) {
  return modality === 'IN_APP_CHAT' ? (
    <MessageSquare size={16} aria-hidden="true" />
  ) : (
    <Video size={16} aria-hidden="true" />
  )
}

export default function AdminAppointmentMonitor() {
  const initialized = useRef(false)
  const appliedFilters = useRef<AppliedAppointmentFilters | null>(null)
  const range = initialRange()
  const [view, setView] = useState<View>('appointments')
  const [from, setFrom] = useState(range.from)
  const [to, setTo] = useState(range.to)
  const [status, setStatus] = useState('')
  const [modality, setModality] = useState('')
  const [items, setItems] = useState<AdminAppointmentItem[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [cursorHistory, setCursorHistory] = useState<string[]>([])
  const [currentCursor, setCurrentCursor] = useState<string | undefined>()
  const [generatedAt, setGeneratedAt] = useState<string | null>(null)
  const [dataState, setDataState] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [group, setGroup] = useState<StatusGroup>('ALL')
  const [selectedId, setSelectedId] = useState('')
  const [live, setLive] = useState<AdminAppointmentItem[] | null>(null)
  const [liveError, setLiveError] = useState(false)

  const draftFilters = useCallback(
    (): AppliedAppointmentFilters => ({
      from: new Date(from).toISOString(),
      to: new Date(to).toISOString(),
      ...(status ? { status: status as AppointmentStatus } : {}),
      ...(modality ? { modality: modality as AppointmentModality } : {}),
      limit: 20,
    }),
    [from, modality, status, to],
  )

  const loadLive = useCallback(async () => {
    setLiveError(false)
    try {
      const page = await browserAdminAppointments.search({
        from: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        to: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        status: 'IN_PROGRESS',
        limit: 20,
      })
      setLive(page.items)
    } catch {
      setLive(null)
      setLiveError(true)
    }
  }, [])

  const load = useCallback(
    async (
      cursor?: string,
      filters = appliedFilters.current ?? draftFilters(),
      applyFilters = false,
    ) => {
      setLoading(true)
      setError('')
      try {
        const page = await browserAdminAppointments.search({
          ...filters,
          ...(cursor ? { cursor } : {}),
        })
        setItems(page.items)
        setNextCursor(page.nextCursor)
        setGeneratedAt(page.generatedAt)
        setDataState(page.dataState)
        setCurrentCursor(cursor)
        if (applyFilters || appliedFilters.current === null)
          appliedFilters.current = filters
      } catch (cause) {
        setItems([])
        setNextCursor(null)
        setGeneratedAt(null)
        setDataState(null)
        setError(errorMessage(cause))
      } finally {
        setLoading(false)
      }
    },
    [draftFilters],
  )

  useEffect(() => {
    if (initialized.current) return
    initialized.current = true
    void load()
    void loadLive()
  }, [load, loadLive])

  function submit(event: FormEvent) {
    event.preventDefault()
    setCursorHistory([])
    void load(undefined, draftFilters(), true)
  }

  function refresh() {
    setCursorHistory([])
    void load(undefined, appliedFilters.current ?? draftFilters(), true)
    void loadLive()
  }

  function nextPage() {
    if (!nextCursor) return
    setCursorHistory((history) => [...history, currentCursor ?? ''])
    void load(nextCursor)
  }

  function previousPage() {
    const previous = cursorHistory.at(-1)
    if (previous === undefined) return
    setCursorHistory((history) => history.slice(0, -1))
    void load(previous || undefined)
  }

  const visible =
    group === 'ALL'
      ? items
      : items.filter((item) => GROUPS[group].includes(item.status))
  const selected =
    visible.find((item) => item.appointmentId === selectedId) ?? visible[0]
  const shown = [...items, ...(live ?? [])]
  const userLabels = useAccountLabels(
    shown.map((item) => item.userAccountId),
    'USER',
  )
  const specialistLabels = useAccountLabels(
    shown.map((item) => item.specialistAccountId),
    'SPECIALIST',
  )
  const who = (item: AdminAppointmentItem) => ({
    user: userLabels[item.userAccountId] ?? 'Chưa rõ',
    specialist: specialistLabels[item.specialistAccountId] ?? 'Chưa rõ',
  })

  const dateFromId = useId()
  const dateToId = useId()
  const statusId = useId()
  const modalityId = useId()
  const tabsId = useId()

  return (
    <section className={styles.workspace}>
      <header className={styles.header}>
        <h1 className={styles.title}>Giám sát lịch hẹn</h1>
        <p className={styles.description}>
          Theo dõi lịch hẹn, phiên đang diễn ra và các báo lỗi buổi tư vấn.
        </p>
      </header>

      <div className={styles.viewTabs} role="group" aria-label="Khu vực">
        {(
          [
            ['appointments', 'Lịch hẹn'],
            ['disputes', 'Báo lỗi buổi tư vấn'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            className={styles.viewTab}
            onClick={() => setView(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className={styles.panel}>
        {view === 'disputes' ? (
          <AdminAppointmentDisputes />
        ) : (
          <>
            <section className={styles.live} aria-labelledby={`${tabsId}-live`}>
              <h2 id={`${tabsId}-live`} className={styles.sectionTitle}>
                Đang diễn ra
                {live ? (
                  <span className={styles.count}>{live.length}</span>
                ) : null}
              </h2>
              {liveError ? (
                <p className={styles.muted}>
                  Chưa thể tải các phiên đang diễn ra.
                </p>
              ) : live === null ? (
                <p className={styles.muted} role="status">
                  Đang tải…
                </p>
              ) : live.length === 0 ? (
                <p className={styles.muted}>
                  Hiện không có phiên nào đang diễn ra
                </p>
              ) : (
                <ul className={styles.liveList}>
                  {live.map((item) => (
                    <li key={item.appointmentId} className={styles.liveRow}>
                      <Modality modality={item.modality} />
                      <strong>{slot(item)}</strong>
                      <span>
                        {who(item).user} với {who(item).specialist}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <form className={styles.filters} onSubmit={submit}>
              <label htmlFor={dateFromId}>
                Từ
                <input
                  id={dateFromId}
                  type="datetime-local"
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                  required
                />
              </label>
              <label htmlFor={dateToId}>
                Đến
                <input
                  id={dateToId}
                  type="datetime-local"
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                  required
                />
              </label>
              <label htmlFor={modalityId}>
                Hình thức
                <select
                  id={modalityId}
                  value={modality}
                  onChange={(event) => setModality(event.target.value)}
                >
                  <option value="">Tất cả hình thức</option>
                  <option value="IN_APP_CHAT">{MODALITY.IN_APP_CHAT}</option>
                  <option value="IN_APP_VIDEO">{MODALITY.IN_APP_VIDEO}</option>
                </select>
              </label>
              <label htmlFor={statusId}>
                Trạng thái
                <select
                  id={statusId}
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                >
                  <option value="">Tất cả trạng thái</option>
                  {statuses.map((value) => (
                    <option key={value} value={value}>
                      {STATUS[value].label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                className={styles.primary}
                disabled={loading}
              >
                Áp dụng bộ lọc
              </button>
              <button
                type="button"
                className={styles.iconButton}
                onClick={refresh}
                disabled={loading}
                aria-label="Làm mới dữ liệu"
                title="Làm mới dữ liệu"
              >
                <RotateCw
                  size={16}
                  className={loading ? styles.spinning : undefined}
                />
              </button>
            </form>

            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            {dataState && dataState !== 'CURRENT' && (
              <p className={styles.notice} role="status">
                Dữ liệu có thể chưa mới nhất.
              </p>
            )}

            <div
              className={styles.groups}
              role="group"
              aria-label="Nhóm trạng thái"
            >
              {(Object.keys(GROUP_LABELS) as StatusGroup[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  className={styles.group}
                  aria-pressed={group === value}
                  onClick={() => setGroup(value)}
                >
                  {GROUP_LABELS[value]}
                  <span className={styles.count}>
                    {value === 'ALL'
                      ? items.length
                      : items.filter((item) =>
                          GROUPS[value].includes(item.status),
                        ).length}
                  </span>
                </button>
              ))}
            </div>

            <div className={styles.layout}>
              <section className={styles.queue} aria-label="Danh sách lịch hẹn">
                {loading && items.length === 0 ? (
                  <p className={styles.muted} role="status">
                    Đang tải lịch hẹn…
                  </p>
                ) : visible.length === 0 ? (
                  <p className={styles.muted}>
                    {error ? '' : 'Không có lịch hẹn nào trong bộ lọc này.'}
                  </p>
                ) : (
                  <ul className={styles.rows}>
                    {visible.map((item) => (
                      <li key={item.appointmentId}>
                        <button
                          type="button"
                          className={styles.row}
                          aria-pressed={
                            selected?.appointmentId === item.appointmentId
                          }
                          onClick={() => setSelectedId(item.appointmentId)}
                        >
                          <span className={styles.rowTop}>
                            <Modality modality={item.modality} />
                            <strong>{slot(item)}</strong>
                            <Pill tone={STATUS[item.status].tone}>
                              {STATUS[item.status].label}
                            </Pill>
                          </span>
                          <span className={styles.rowPeople}>
                            Người dùng: {who(item).user} · Chuyên gia:{' '}
                            {who(item).specialist}
                          </span>
                          <span className={styles.rowMeta}>
                            {SETTLEMENT[item.settlementState]}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className={styles.pagination}>
                  {generatedAt && (
                    <span className={styles.muted}>
                      Cập nhật {dateTime.format(new Date(generatedAt))}
                    </span>
                  )}
                  <button
                    type="button"
                    className={styles.secondary}
                    disabled={loading || cursorHistory.length === 0}
                    onClick={previousPage}
                  >
                    Trang trước
                  </button>
                  <button
                    type="button"
                    className={styles.secondary}
                    disabled={loading || !nextCursor}
                    onClick={nextPage}
                  >
                    Trang sau
                  </button>
                </div>
              </section>

              {selected && (
                <aside className={styles.detail} aria-label="Chi tiết lịch hẹn">
                  <h2 className={styles.sectionTitle}>{slot(selected)}</h2>
                  <dl className={styles.facts}>
                    <div>
                      <dt>Người dùng</dt>
                      <dd>{who(selected).user}</dd>
                    </div>
                    <div>
                      <dt>Chuyên gia</dt>
                      <dd>{who(selected).specialist}</dd>
                    </div>
                    <div>
                      <dt>Hình thức</dt>
                      <dd>{MODALITY[selected.modality]}</dd>
                    </div>
                    <div>
                      <dt>Lượt tư vấn</dt>
                      <dd>{SETTLEMENT[selected.settlementState]}</dd>
                    </div>
                    {selected.sessionOutcome && (
                      <div>
                        <dt>Kết quả phiên</dt>
                        <dd>{OUTCOME[selected.sessionOutcome]}</dd>
                      </div>
                    )}
                    {selected.cancellationCreditOutcome && (
                      <div>
                        <dt>Khi hủy</dt>
                        <dd>
                          {CANCEL_CREDIT[selected.cancellationCreditOutcome]}
                        </dd>
                      </div>
                    )}
                  </dl>
                  <ol className={styles.timeline}>
                    {timeline(selected).map((step) => (
                      <li key={step.title}>
                        <strong>{step.title}</strong>
                        <span>{dateTime.format(new Date(step.at))}</span>
                      </li>
                    ))}
                  </ol>
                </aside>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  )
}
