'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Bell,
  BookOpen,
  CalendarClock,
  CheckCheck,
  ClipboardCheck,
  CloudSun,
  Flag,
  Flower2,
  Heart,
  Lightbulb,
  ListChecks,
  Mail,
  MessageCircle,
  MessagesSquare,
  PenLine,
  Reply,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sun,
  UserPlus,
  type LucideIcon,
} from 'lucide-react'

import { useFeedback } from '@/components/ui/FeedbackProvider'
import { ApiError } from '@/lib/api/api-error'
import { NOTIFICATIONS_RELOAD_EVENT } from '@/lib/api/achievement-evaluation'
import {
  getNotificationPreferences,
  getWellbeingDigestPreview,
  saveNotificationPreferences,
  type NotificationPreferencePatch,
  type NotificationPreferences,
  type WellbeingDigestPreview,
} from '@/features/notifications/api/browser-notification-preferences'
import {
  deleteNotification,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type Notification,
} from '@/features/notifications/api/browser-notifications'

import './notifications.css'

// The header bell keeps its own count; tell it the inbox changed.
const reloadBell = () =>
  window.dispatchEvent(new Event(NOTIFICATIONS_RELOAD_EVENT))

type View = 'inbox' | 'settings'

const typeMeta: Readonly<
  Record<
    Notification['kind'],
    { label: string; icon: LucideIcon; tone: string }
  >
> = {
  REMINDER: { label: 'Nhắc nhở', icon: Bell, tone: 'amber' },
  MESSAGE: { label: 'Tin nhắn', icon: MessageCircle, tone: 'teal' },
  APPOINTMENT: { label: 'Lịch hẹn', icon: CalendarClock, tone: 'lavender' },
  SYSTEM_RESOURCE: { label: 'Tài nguyên', icon: BookOpen, tone: 'sage' },
  ASSESSMENT_REASSESSMENT: {
    label: 'Sàng lọc',
    icon: ClipboardCheck,
    tone: 'amber',
  },
  STREAK_MILESTONE: { label: 'Cột mốc', icon: Flag, tone: 'terra' },
  JOURNAL_REMINDER: { label: 'Nhật ký', icon: PenLine, tone: 'amber' },
  EMOTION_CHECKIN_REMINDER: {
    label: 'Cảm xúc',
    icon: CloudSun,
    tone: 'sage',
  },
  JOURNAL_STREAK_MILESTONE: {
    label: 'Cột mốc nhật ký',
    icon: Flag,
    tone: 'terra',
  },
  EMOTION_STREAK_MILESTONE: {
    label: 'Cột mốc cảm xúc',
    icon: Flag,
    tone: 'terra',
  },
  COMMUNITY_COMMENT: { label: 'Cộng đồng', icon: MessageCircle, tone: 'teal' },
  COMMUNITY_REPLY: { label: 'Cộng đồng', icon: Reply, tone: 'sage' },
  COMMUNITY_REACTION: { label: 'Cộng đồng', icon: Heart, tone: 'terra' },
  COMMUNITY_MESSAGE: { label: 'Cộng đồng', icon: MessagesSquare, tone: 'teal' },
  COMMUNITY_REQUEST: { label: 'Cộng đồng', icon: UserPlus, tone: 'teal' },
  COMMUNITY_INVITATION: { label: 'Cộng đồng', icon: UserPlus, tone: 'teal' },
  ASSESSMENT_RESULT_AVAILABLE: {
    label: 'Sàng lọc',
    icon: ClipboardCheck,
    tone: 'amber',
  },
  SUPPORT_GUIDE_AVAILABLE: {
    label: 'Hướng dẫn hỗ trợ',
    icon: Lightbulb,
    tone: 'sage',
  },
  ACCOUNT_STATUS: { label: 'Hệ thống', icon: ShieldCheck, tone: 'teal' },
  SUPPORT_PLAN_DAILY_REMINDER: {
    label: 'Kế hoạch hỗ trợ',
    icon: ListChecks,
    tone: 'sage',
  },
  COMMUNITY_POST_REMOVED: {
    label: 'Cộng đồng',
    icon: ShieldAlert,
    tone: 'terra',
  },
  COMMUNITY_REPORT: { label: 'Cộng đồng', icon: Flag, tone: 'teal' },
  ACHIEVEMENT_EARNED: { label: 'Thành tựu', icon: Flower2, tone: 'sage' },
}

function notificationTime(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

const materializedWellbeingKinds = new Set<Notification['kind']>([
  'JOURNAL_REMINDER',
  'EMOTION_CHECKIN_REMINDER',
  'JOURNAL_STREAK_MILESTONE',
  'EMOTION_STREAK_MILESTONE',
])

function notificationDisplayTime(item: Notification) {
  return materializedWellbeingKinds.has(item.kind)
    ? item.createdAt
    : item.occurredAt
}

const groups = [
  [
    'journalReminder',
    PenLine,
    'Nhật ký và lời nhắc',
    'Nhắc nhẹ theo thói quen viết nhật ký bạn đã chọn.',
  ],
  [
    'emotionCheckIn',
    CloudSun,
    'Kiểm tra cảm xúc',
    'Nhắc bạn dừng lại và ghi nhận cảm xúc của mình.',
  ],
  [
    'streakMilestone',
    Flag,
    'Chuỗi hoạt động và cột mốc',
    'Cập nhật về những cột mốc sử dụng có ý nghĩa.',
  ],
  [
    'screeningReassessment',
    ClipboardCheck,
    'Sàng lọc và đánh giá lại',
    'Nhắc thời điểm phù hợp để xem lại tiến trình.',
  ],
  [
    'appointmentMessage',
    CalendarClock,
    'Lịch hẹn và tin nhắn',
    'Xác nhận, thay đổi lịch và tin nhắn từ chuyên gia.',
  ],
  [
    'resourceSystem',
    BookOpen,
    'Tài nguyên và hệ thống',
    'Nội dung mới và cập nhật quan trọng của tài khoản.',
  ],
  [
    'communityInteraction',
    Heart,
    'Tương tác cộng đồng',
    'Phản hồi và sự đồng cảm mới dành cho chia sẻ của bạn.',
  ],
  [
    'supportPlanReminder',
    ListChecks,
    'Kế hoạch hỗ trợ hôm nay',
    'Một lời nhắc khi kế hoạch có hoạt động trong ngày.',
  ],
] as const

const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const reminderMotion = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0 },
}

function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
  describedBy,
}: {
  checked: boolean
  onChange: () => void
  label: string
  disabled?: boolean
  describedBy?: string
}) {
  return (
    <button
      type="button"
      className={`notification-switch ${checked ? 'is-on' : ''}`}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={onChange}
    >
      <span />
    </button>
  )
}

function patchOf(value: NotificationPreferences): NotificationPreferencePatch {
  const emailPatch: NotificationPreferencePatch['email'] = {
    cadence: value.email.cadence,
    wellbeingDigestEnabled: value.email.wellbeingDigestEnabled,
    resourceRemindersEnabled: value.email.resourceRemindersEnabled,
    dailyDigestTime: value.email.dailyDigestTime,
    resourceReminderTime: value.email.resourceReminderTime,
    // Only include when the new backend has already provided this capability.
    // Omitting prevents PATCH rejection on old backends (MB-517 rollout safety).
    ...(value.email.appointmentRemindersEnabled !== undefined
      ? { appointmentRemindersEnabled: value.email.appointmentRemindersEnabled }
      : {}),
  }
  return {
    notificationsEnabled: value.notificationsEnabled,
    channels: value.channels,
    contentGroups: value.contentGroups,
    quietHours: value.quietHours,
    dailyReminderTime: value.dailyReminderTime,
    email: emailPatch,
  }
}

export default function NotificationsPage() {
  const router = useRouter()
  const [view, setView] = useState<View>('inbox')
  const [items, setItems] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [inboxLoading, setInboxLoading] = useState(true)
  const [inboxLoadingMore, setInboxLoadingMore] = useState(false)
  const [inboxError, setInboxError] = useState('')
  const [inboxActionId, setInboxActionId] = useState('')
  const [preferences, setPreferences] = useState<NotificationPreferences>()
  const [saved, setSaved] = useState<NotificationPreferences>()
  const [etag, setEtag] = useState<string>()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [timeNote, setTimeNote] = useState('')
  const [toast, setToast] = useState('')
  const { confirm } = useFeedback()
  // One confirm at a time: a second Xóa tap while the dialog is open does nothing.
  const confirming = useRef(false)
  const [digestPreview, setDigestPreview] = useState<WellbeingDigestPreview>()
  const [digestPreviewError, setDigestPreviewError] = useState('')

  // A reload (e.g. after Đọc tất cả) outdates any older page still in flight.
  const inboxRequest = useRef(0)
  const loadInbox = useCallback(async (cursor?: string, append = false) => {
    const request = append ? inboxRequest.current : ++inboxRequest.current
    if (append) setInboxLoadingMore(true)
    else setInboxLoading(true)
    setInboxError('')
    try {
      const page = await getNotifications(cursor)
      if (request !== inboxRequest.current) return
      setItems((current) => {
        if (!append) return page.items
        const known = new Set(current.map((item) => item.id))
        return [...current, ...page.items.filter((item) => !known.has(item.id))]
      })
      setUnreadCount(page.unreadCount)
      setNextCursor(page.nextCursor)
    } catch {
      if (request === inboxRequest.current)
        setInboxError('Hộp thư thông báo tạm thời chưa tải được.')
    } finally {
      if (request === inboxRequest.current) {
        setInboxLoading(false)
        setInboxLoadingMore(false)
      }
    }
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await getNotificationPreferences()
      setPreferences(result.preferences)
      setSaved(result.preferences)
      setEtag(result.etag)
    } catch {
      setError('Cài đặt thông báo tạm thời chưa tải được.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void getNotificationPreferences()
      .then((result) => {
        if (!active) return
        setPreferences(result.preferences)
        setSaved(result.preferences)
        setEtag(result.etag)
      })
      .catch(() => {
        if (active) setError('Cài đặt thông báo tạm thời chưa tải được.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  // Every toast (save, delete, mark-all) clears itself; a newer toast restarts the timer.
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    let active = true
    void getNotifications()
      .then((page) => {
        if (!active) return
        setItems(page.items)
        setUnreadCount(page.unreadCount)
        setNextCursor(page.nextCursor)
      })
      .catch(() => {
        if (active) setInboxError('Hộp thư thông báo tạm thời chưa tải được.')
      })
      .finally(() => {
        if (active) setInboxLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const loadDigestPreview = useCallback(async () => {
    try {
      const preview = await getWellbeingDigestPreview()
      setDigestPreviewError('')
      setDigestPreview(preview)
    } catch {
      setDigestPreviewError('Chưa thể tải bản xem trước email lúc này.')
    }
  }, [])

  const dirty = Boolean(
    preferences &&
    saved &&
    JSON.stringify(preferences) !== JSON.stringify(saved),
  )
  const summary = useMemo(
    () =>
      preferences
        ? {
            channels: [
              preferences.channels.inApp && 'Trong ứng dụng',
              preferences.channels.email && 'Email',
              preferences.channels.push && 'Push (tương lai)',
            ].filter(Boolean) as string[],
            groups: Object.values(preferences.contentGroups).filter(Boolean)
              .length,
          }
        : { channels: [] as string[], groups: 0 },
    [preferences],
  )

  function change(next: NotificationPreferences) {
    setPreferences(next)
    setError('')
    setTimeNote('')
  }

  async function openNotification(item: Notification) {
    if (inboxActionId) return
    setInboxActionId(item.id)
    setInboxError('')
    try {
      const current = item.read ? item : await markNotificationRead(item.id)
      if (!item.read) {
        reloadBell()
        setItems((values) =>
          values.map((value) => (value.id === current.id ? current : value)),
        )
        setUnreadCount((count) => Math.max(0, count - 1))
      }
      if (current.action) router.push(current.action.href)
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        cause.status !== undefined &&
        [404, 410].includes(cause.status)
      ) {
        reloadBell()
        setItems((values) => values.filter((value) => value.id !== item.id))
        if (!item.read) setUnreadCount((count) => Math.max(0, count - 1))
        setToast('Thông báo này không còn trong hộp thư.')
      } else {
        setInboxError('Chưa thể cập nhật thông báo. Vui lòng thử lại.')
      }
    } finally {
      setInboxActionId('')
    }
  }

  async function removeNotification(item: Notification) {
    if (inboxActionId || confirming.current) return
    confirming.current = true
    const accepted = await confirm({
      title: 'Xóa thông báo này?',
      description: 'Thông báo sẽ bị xóa khỏi hộp thư và không khôi phục được.',
      confirmLabel: 'Xóa',
      cancelLabel: 'Giữ lại',
      tone: 'warning',
    }).finally(() => {
      confirming.current = false
    })
    if (!accepted) return
    setInboxActionId(item.id)
    setInboxError('')
    try {
      await deleteNotification(item.id)
      reloadBell()
      setItems((values) => values.filter((value) => value.id !== item.id))
      if (!item.read) setUnreadCount((count) => Math.max(0, count - 1))
      setToast('Đã xóa thông báo khỏi hộp thư.')
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        cause.status !== undefined &&
        [404, 410].includes(cause.status)
      ) {
        reloadBell()
        setItems((values) => values.filter((value) => value.id !== item.id))
        if (!item.read) setUnreadCount((count) => Math.max(0, count - 1))
        setToast('Thông báo này không còn trong hộp thư.')
      } else {
        setInboxError('Chưa thể xóa thông báo. Vui lòng thử lại.')
      }
    } finally {
      setInboxActionId('')
    }
  }

  async function markAllRead() {
    if (inboxActionId) return
    setInboxActionId('all')
    setInboxError('')
    try {
      await markAllNotificationsRead()
      reloadBell()
      await loadInbox()
      setToast('Đã đánh dấu tất cả là đã đọc.')
    } catch {
      setInboxError('Chưa thể đánh dấu tất cả là đã đọc. Vui lòng thử lại.')
    } finally {
      setInboxActionId('')
    }
  }

  async function savePreferences() {
    if (!preferences || !etag) return
    if (!CLOCK_TIME.test(preferences.dailyReminderTime)) return
    if (
      preferences.quietHours.enabled &&
      preferences.quietHours.start === preferences.quietHours.end
    ) {
      setError('Giờ bắt đầu và kết thúc phải khác nhau.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const result = await saveNotificationPreferences(
        patchOf(preferences),
        etag,
      )
      setPreferences(result.preferences)
      setSaved(result.preferences)
      setEtag(result.etag)
      if (result.preferences.dailyReminderTime !== saved?.dailyReminderTime)
        setTimeNote(`Đã lưu giờ nhắc ${result.preferences.dailyReminderTime}.`)
      setToast('Đã lưu cài đặt thông báo.')
      void loadDigestPreview()
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.status === 412
          ? 'Cài đặt đã thay đổi trên thiết bị khác. Hãy tải lại trước khi lưu.'
          : 'Không thể lưu cài đặt lúc này. Vui lòng thử lại.',
      )
    } finally {
      setSaving(false)
    }
  }

  function settingsView() {
    if (loading)
      return (
        <section
          className="notification-settings-state"
          role="status"
          aria-busy="true"
        >
          <h2>Đang tải cài đặt…</h2>
          <p>Các lựa chọn đã lưu của bạn đang được đồng bộ.</p>
        </section>
      )
    if (!preferences || !saved || !etag)
      return (
        <section className="notification-settings-state" role="alert">
          <h2>{error || 'Cài đặt thông báo tạm thời chưa tải được.'}</h2>
          <button type="button" onClick={() => void load()}>
            Thử lại
          </button>
        </section>
      )

    const disabled = !preferences.notificationsEnabled
    const timeInvalid = !CLOCK_TIME.test(preferences.dailyReminderTime)
    return (
      <div className="notification-settings-layout">
        <div
          className={`notification-settings-main ${disabled ? 'is-paused' : ''}`}
        >
          <section className="notification-master">
            <div className="notification-master-icon" aria-hidden="true">
              <Bell />
            </div>
            <div>
              <span>Cài đặt chung</span>
              <h2>Cho phép nhận thông báo</h2>
              <p>Tạm dừng tất cả thông báo tùy chọn từ MentalBridge.</p>
            </div>
            <Toggle
              checked={preferences.notificationsEnabled}
              onChange={() =>
                change({
                  ...preferences,
                  notificationsEnabled: !preferences.notificationsEnabled,
                })
              }
              label="Cho phép nhận thông báo"
            />
          </section>

          <section className="notification-settings-section">
            <header>
              <div>
                <span>01</span>
                <h2>Kênh nhận thông báo</h2>
              </div>
              <p>Chọn nơi bạn muốn nhận cập nhật.</p>
            </header>
            <div className="notification-channel-grid">
              {(
                [
                  [
                    'inApp',
                    'Trong ứng dụng',
                    'Hiển thị tại trung tâm thông báo',
                  ],
                  ['email', 'Email', 'Chỉ gửi cho nội dung bạn đồng ý'],
                  [
                    'push',
                    'Thông báo đẩy',
                    'Gửi tới ứng dụng MentalBridge trên điện thoại',
                  ],
                ] as const
              ).map(([key, title, description]) => (
                <article key={key}>
                  <span
                    className="notification-channel-icon"
                    aria-hidden="true"
                  >
                    {key === 'email' ? (
                      <Mail />
                    ) : key === 'push' ? (
                      <Smartphone />
                    ) : (
                      <Bell />
                    )}
                  </span>
                  <div>
                    <strong>{title}</strong>
                    <small>{description}</small>
                  </div>
                  <em>
                    {key === 'push'
                      ? 'Cần cho phép thông báo trên điện thoại'
                      : 'Áp dụng cho tài khoản của bạn'}
                  </em>
                  <Toggle
                    checked={preferences.channels[key]}
                    onChange={() =>
                      change({
                        ...preferences,
                        channels: {
                          ...preferences.channels,
                          [key]: !preferences.channels[key],
                        },
                      })
                    }
                    label={title}
                    disabled={disabled}
                  />
                </article>
              ))}
            </div>
          </section>

          <section className="notification-settings-section">
            <header>
              <div>
                <span>02</span>
                <h2>Nội dung bạn muốn nhận</h2>
              </div>
              <p>Mỗi nhóm được lưu độc lập.</p>
            </header>
            <div className="notification-category-list">
              {groups.map(([key, Icon, title, description]) => (
                <article key={key}>
                  <span aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <div>
                    <strong>{title}</strong>
                    <small>{description}</small>
                  </div>
                  <Toggle
                    checked={preferences.contentGroups[key]}
                    onChange={() =>
                      change({
                        ...preferences,
                        contentGroups: {
                          ...preferences.contentGroups,
                          [key]: !preferences.contentGroups[key],
                        },
                      })
                    }
                    label={title}
                    disabled={disabled}
                  />
                </article>
              ))}
            </div>
          </section>

          <section className="notification-settings-section notification-schedule">
            <header>
              <div>
                <span>03</span>
                <h2>Giờ nhắc và giờ yên tĩnh</h2>
              </div>
              <p>Khoảng giờ có thể đi qua nửa đêm.</p>
            </header>
            <div className="notification-time-grid notification-reminder-time">
              <label>
                <span>Giờ nhắc</span>
                <input
                  aria-label="Giờ nhắc mỗi ngày"
                  aria-invalid={timeInvalid}
                  aria-describedby={`notification-reminder-help${timeInvalid ? ' notification-reminder-error' : ''}`}
                  type="time"
                  value={preferences.dailyReminderTime}
                  onChange={(event) =>
                    change({
                      ...preferences,
                      dailyReminderTime: event.target.value,
                    })
                  }
                  disabled={disabled}
                  readOnly={saving}
                />
              </label>
            </div>
            <small
              id="notification-reminder-help"
              className="notification-reminder-help"
            >
              Nhắc viết nhật ký, ghi cảm xúc và kế hoạch hỗ trợ vào giờ này.
            </small>
            <div className="notification-reminder-feedback">
              <AnimatePresence initial={false}>
                {timeInvalid ? (
                  <motion.div
                    key="invalid"
                    id="notification-reminder-error"
                    role="alert"
                    className="notification-reminder-error"
                    {...reminderMotion}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  >
                    Nhập giờ dạng HH:mm, ví dụ 20:00.
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
            <div className="notification-quiet-row">
              <div>
                <strong>Bật giờ yên tĩnh</strong>
                <small>
                  Các dịch vụ gửi áp dụng chính sách đã được phê duyệt.
                </small>
              </div>
              <Toggle
                checked={preferences.quietHours.enabled}
                onChange={() =>
                  change({
                    ...preferences,
                    quietHours: {
                      ...preferences.quietHours,
                      enabled: !preferences.quietHours.enabled,
                    },
                  })
                }
                label="Giờ yên tĩnh"
                disabled={disabled}
              />
            </div>
            <div className="notification-time-grid">
              <label>
                <span>Bắt đầu</span>
                <input
                  aria-label="Bắt đầu"
                  type="time"
                  value={preferences.quietHours.start}
                  onChange={(event) =>
                    change({
                      ...preferences,
                      quietHours: {
                        ...preferences.quietHours,
                        start: event.target.value,
                      },
                    })
                  }
                  disabled={disabled || !preferences.quietHours.enabled}
                />
              </label>
              <label>
                <span>Kết thúc</span>
                <input
                  aria-label="Kết thúc"
                  type="time"
                  value={preferences.quietHours.end}
                  onChange={(event) =>
                    change({
                      ...preferences,
                      quietHours: {
                        ...preferences.quietHours,
                        end: event.target.value,
                      },
                    })
                  }
                  disabled={disabled || !preferences.quietHours.enabled}
                />
              </label>
            </div>
          </section>

          <section className="notification-settings-section">
            <header>
              <div>
                <span>04</span>
                <h2>Tùy chọn email</h2>
              </div>
              <p>Chỉ gửi khi kênh email và lựa chọn tương ứng đều bật.</p>
            </header>
            <div className="notification-time-grid">
              <label>
                <span>Tần suất email</span>
                <select
                  aria-label="Tần suất email"
                  value={preferences.email.cadence}
                  onChange={(event) =>
                    change({
                      ...preferences,
                      email: {
                        ...preferences.email,
                        cadence: event.target
                          .value as NotificationPreferences['email']['cadence'],
                      },
                    })
                  }
                  disabled={disabled || !preferences.channels.email}
                >
                  <option value="IMMEDIATE">Gửi ngay</option>
                  <option value="DAILY_DIGEST">Tổng hợp mỗi ngày</option>
                  <option value="WEEKLY_DIGEST">Tổng hợp mỗi tuần</option>
                </select>
              </label>
              <label>
                <span>Giờ gửi tổng hợp ngày</span>
                <input
                  aria-label="Giờ gửi tổng hợp ngày"
                  type="time"
                  value={preferences.email.dailyDigestTime}
                  onChange={(event) =>
                    change({
                      ...preferences,
                      email: {
                        ...preferences.email,
                        dailyDigestTime: event.target.value,
                      },
                    })
                  }
                  disabled={disabled || !preferences.channels.email}
                />
              </label>
              <label>
                <span>Giờ nhắc tài nguyên</span>
                <input
                  aria-label="Giờ nhắc tài nguyên"
                  type="time"
                  value={preferences.email.resourceReminderTime}
                  onChange={(event) =>
                    change({
                      ...preferences,
                      email: {
                        ...preferences.email,
                        resourceReminderTime: event.target.value,
                      },
                    })
                  }
                  disabled={disabled || !preferences.channels.email}
                />
              </label>
            </div>
            <div className="notification-category-list">
              {/* Appointment reminder toggle is only shown when the backend
                  has returned the appointmentRemindersEnabled capability.
                  Old backends omit the field; deploying this frontend before
                  the MB-517 backend is therefore safe (MB-517 rollout). */}
              {preferences.email.appointmentRemindersEnabled !== undefined && (
                <article>
                  <span aria-hidden="true">
                    <Mail size={18} />
                  </span>
                  <div>
                    <strong>Nhắc lịch hẹn qua email</strong>
                    <small>
                      Một email khoảng 1 giờ trước lịch chat hoặc video đã xác
                      nhận. Nếu giờ yên tĩnh kéo dài đến lúc bắt đầu, email sẽ
                      không được gửi. Đổi hoặc hủy lịch sẽ hủy nhắc lịch cũ.
                      Không gộp vào bản tổng hợp hằng ngày.
                    </small>
                    {!preferences.channels.email && (
                      <small id="appointment-reminder-email-hint">
                        Bật kênh Email ở trên để nhận nhắc lịch qua email.
                      </small>
                    )}
                  </div>
                  <Toggle
                    checked={preferences.email.appointmentRemindersEnabled}
                    onChange={() =>
                      change({
                        ...preferences,
                        email: {
                          ...preferences.email,
                          appointmentRemindersEnabled:
                            !preferences.email.appointmentRemindersEnabled,
                        },
                      })
                    }
                    label="Nhắc lịch hẹn qua email"
                    disabled={disabled || !preferences.channels.email}
                    describedBy={
                      preferences.channels.email
                        ? undefined
                        : 'appointment-reminder-email-hint'
                    }
                  />
                </article>
              )}
              {(
                [
                  [
                    'wellbeingDigestEnabled',
                    'Tổng hợp sức khỏe tinh thần',
                    'Nhận bản tổng hợp định kỳ khi hành vi này được hỗ trợ.',
                  ],
                  [
                    'resourceRemindersEnabled',
                    'Nhắc tài nguyên',
                    'Nhận email nhắc về tài nguyên bạn đã chủ động chọn.',
                  ],
                ] as const
              ).map(([key, title, description]) => (
                <article key={key}>
                  <span aria-hidden="true">
                    <Mail size={18} />
                  </span>
                  <div>
                    <strong>{title}</strong>
                    <small>{description}</small>
                  </div>
                  <Toggle
                    checked={preferences.email[key]}
                    onChange={() =>
                      change({
                        ...preferences,
                        email: {
                          ...preferences.email,
                          [key]: !preferences.email[key],
                          ...(key === 'wellbeingDigestEnabled' &&
                          !preferences.email.wellbeingDigestEnabled
                            ? { cadence: 'DAILY_DIGEST' as const }
                            : {}),
                        },
                      })
                    }
                    label={title}
                    disabled={disabled || !preferences.channels.email}
                  />
                </article>
              ))}
            </div>
            <section className="notification-digest-preview" aria-live="polite">
              <header>
                <div>
                  <span aria-hidden="true">
                    <Sun size={20} />
                  </span>
                  <div>
                    <strong>Bản xem trước tổng hợp hôm nay</strong>
                    <small>
                      Chỉ hiển thị tiêu đề tài nguyên và lời nhắc chung; không
                      dùng nội dung nhật ký.
                    </small>
                  </div>
                </div>
                <button type="button" onClick={() => void loadDigestPreview()}>
                  Làm mới
                </button>
              </header>
              {digestPreviewError ? (
                <p role="alert">{digestPreviewError}</p>
              ) : !digestPreview ? (
                <p>Đang chuẩn bị bản xem trước…</p>
              ) : digestPreview.empty ? (
                <p>
                  Hôm nay bạn không còn mục nào đang chờ — hệ thống sẽ không gửi
                  email rỗng.
                </p>
              ) : (
                <ul>
                  {digestPreview.resourceItems.map((resource) => (
                    <li key={resource.id}>Tài nguyên: {resource.title}</li>
                  ))}
                  {digestPreview.includeJournalPrompt && (
                    <li>Nhắc dành vài phút cho nhật ký</li>
                  )}
                  {digestPreview.includeEmotionPrompt && (
                    <li>Nhắc ghi nhận cảm xúc hôm nay</li>
                  )}
                </ul>
              )}
              {digestPreview && (
                <small>Lịch gửi {digestPreview.scheduledTime}</small>
              )}
            </section>
          </section>
        </div>

        <aside className="notification-settings-summary">
          <span className="notification-summary-kicker">Tóm tắt cài đặt</span>
          <div
            className={`notification-summary-orb ${disabled ? '' : 'is-on'}`}
          >
            <i />
            <strong>{disabled ? 'Đã tạm dừng' : 'Đang hoạt động'}</strong>
          </div>
          <h2>{summary.channels.length} kênh đang bật</h2>
          <div className="notification-summary-channels">
            {summary.channels.map((channel) => (
              <span key={channel}>✓ {channel}</span>
            ))}
          </div>
          <dl>
            <div>
              <dt>Nhóm nội dung</dt>
              <dd>
                {summary.groups}/{groups.length}
              </dd>
            </div>
            <div>
              <dt>Giờ yên tĩnh</dt>
              <dd>
                {preferences.quietHours.enabled
                  ? `${preferences.quietHours.start}–${preferences.quietHours.end}`
                  : 'Không dùng'}
              </dd>
            </div>
          </dl>
          <div className="notification-safety-note">
            <span>i</span>
            <p>
              <strong>Quyền riêng tư được giữ ở mức tối thiểu</strong>Nội dung
              nhạy cảm từ nhật ký, sàng lọc hoặc tin nhắn không được lưu trong
              cài đặt này. Hệ thống không tự động gửi email an toàn.
            </p>
          </div>
        </aside>

        {/* Shown only with something to save or report: it floats over the settings. */}
        {(dirty || saving || error || timeNote) && (
          <footer
            className={`notification-savebar ${dirty ? 'has-changes' : ''}`}
          >
            <div>
              <strong>
                {dirty
                  ? '● Có thay đổi chưa lưu'
                  : error
                    ? 'Chưa cập nhật được cài đặt'
                    : '✓ Cài đặt đã được lưu'}
              </strong>
              <AnimatePresence initial={false} mode="wait">
                {timeNote ? (
                  <motion.small
                    key="saved-time"
                    role="status"
                    {...reminderMotion}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {timeNote}
                  </motion.small>
                ) : (
                  <motion.small
                    key="scope"
                    {...reminderMotion}
                    transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
                  >
                    Áp dụng cho tài khoản trên mọi thiết bị đã đăng nhập.
                  </motion.small>
                )}
              </AnimatePresence>
              {error && <small role="alert">{error}</small>}
            </div>
            <div>
              {error.includes('thiết bị khác') && (
                <button type="button" onClick={() => void load()}>
                  Tải lại
                </button>
              )}
              <button
                type="button"
                disabled={!dirty || saving}
                onClick={() => {
                  setPreferences(saved)
                  setError('')
                }}
              >
                Hủy thay đổi
              </button>
              <button
                type="button"
                disabled={!dirty || saving || timeInvalid}
                onClick={() => void savePreferences()}
              >
                {saving ? 'Đang lưu…' : 'Lưu cài đặt'}
              </button>
            </div>
          </footer>
        )}
      </div>
    )
  }

  return (
    <div className="notifications-page">
      <header className="notifications-hero" data-user-page-header>
        <div data-user-page-heading>
          <span data-user-page-kicker>Trung tâm thông báo</span>
          <h1>Thông báo của bạn</h1>
          <p>
            Theo dõi những cập nhật quan trọng và chọn cách MentalBridge liên hệ
            với bạn.
          </p>
        </div>
        <div className="notifications-hero-mark" aria-hidden="true">
          <span>{unreadCount}</span>
          <small>chưa đọc</small>
        </div>
      </header>
      <nav className="notifications-tabs" aria-label="Trung tâm thông báo">
        <button
          type="button"
          className={view === 'inbox' ? 'is-active' : ''}
          onClick={() => setView('inbox')}
        >
          <span>Hộp thư</span>
          {unreadCount > 0 && <b>{unreadCount}</b>}
          <small>Cập nhật gần đây</small>
        </button>
        <button
          type="button"
          className={view === 'settings' ? 'is-active' : ''}
          onClick={() => {
            setView('settings')
            if (view !== 'settings') void loadDigestPreview()
          }}
        >
          <span>Cài đặt</span>
          <small>Kênh nhận và tần suất</small>
        </button>
      </nav>
      {view === 'inbox' ? (
        <section className="notifications-inbox">
          <div className="notifications-list-head">
            <div>
              <h2>Cập nhật gần đây</h2>
              <p>
                {unreadCount > 0
                  ? `Bạn còn ${unreadCount} thông báo chưa đọc.`
                  : 'Bạn đã xem tất cả thông báo.'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={inboxActionId !== ''}
                onClick={() => void markAllRead()}
                title="Đánh dấu tất cả thông báo là đã đọc"
              >
                <CheckCheck size={18} aria-hidden="true" />
                Đọc tất cả
              </button>
            )}
          </div>
          {inboxLoading ? (
            <section
              className="notification-settings-state"
              role="status"
              aria-busy="true"
            >
              <h2>Đang tải thông báo…</h2>
              <p>Hộp thư đã lưu của bạn đang được đồng bộ.</p>
            </section>
          ) : inboxError && items.length === 0 ? (
            <section className="notification-settings-state" role="alert">
              <h2>{inboxError}</h2>
              <button type="button" onClick={() => void loadInbox()}>
                Thử lại
              </button>
            </section>
          ) : items.length === 0 ? (
            <section className="notification-settings-state" role="status">
              <h2>Chưa có thông báo</h2>
              <p>Các cập nhật đã xác minh sẽ xuất hiện tại đây.</p>
            </section>
          ) : (
            <>
              {inboxError && (
                <div className="notifications-inline-error" role="alert">
                  <span>{inboxError}</span>
                  <button type="button" onClick={() => void loadInbox()}>
                    Tải lại
                  </button>
                </div>
              )}
              <div className="notifications-list">
                {items.map((item) => {
                  const meta = typeMeta[item.kind]
                  const displayTime = notificationDisplayTime(item)
                  return (
                    <article
                      key={item.id}
                      className={`notification-item ${item.read ? '' : 'is-unread'}`}
                    >
                      <button
                        type="button"
                        className="notification-item-open"
                        disabled={inboxActionId !== ''}
                        onClick={() => void openNotification(item)}
                      >
                        <span
                          className={`notification-item-icon ${meta.tone}`}
                          aria-hidden="true"
                        >
                          <meta.icon size={20} />
                        </span>
                        <span className="notification-item-copy">
                          <span>
                            <b>{meta.label}</b>
                            <time dateTime={displayTime}>
                              {notificationTime(displayTime)}
                            </time>
                          </span>
                          <strong>{item.title}</strong>
                          <p>{item.body}</p>
                        </span>
                        {!item.read && (
                          <i
                            className="notification-unread"
                            aria-label="Chưa đọc"
                          />
                        )}
                        {item.action && (
                          <span
                            className="notification-arrow"
                            aria-hidden="true"
                          >
                            →
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        className="notification-item-delete"
                        disabled={inboxActionId !== ''}
                        aria-label={`Xóa thông báo: ${item.title}`}
                        onClick={() => void removeNotification(item)}
                      >
                        Xóa
                      </button>
                    </article>
                  )
                })}
              </div>
              {nextCursor && (
                <button
                  type="button"
                  className="notifications-load-more"
                  disabled={inboxLoadingMore}
                  onClick={() => void loadInbox(nextCursor, true)}
                >
                  {inboxLoadingMore ? 'Đang tải…' : 'Xem thêm thông báo'}
                </button>
              )}
              <p className="notifications-history-note">
                Thông báo cũ hơn 90 ngày sẽ được tự động xóa khỏi hộp thư.
              </p>
            </>
          )}
        </section>
      ) : (
        settingsView()
      )}
      {/* The live region stays mounted so screen readers announce each new toast. */}
      <div role="status" aria-live="polite">
        {toast && (
          <div className="notifications-toast">
            <span aria-hidden="true">✓</span>
            {toast}
          </div>
        )}
      </div>
    </div>
  )
}
