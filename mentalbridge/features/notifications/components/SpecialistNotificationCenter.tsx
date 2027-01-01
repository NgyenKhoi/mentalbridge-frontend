'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import {
  deleteNotification,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type Notification,
} from '../api/browser-notifications'
import {
  getNotificationPreferences,
  saveNotificationPreferences,
  type NotificationPreferences,
} from '../api/browser-notification-preferences'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { NOTIFICATIONS_RELOAD_EVENT } from '@/lib/api/achievement-evaluation'
import styles from './SpecialistNotificationCenter.module.css'

// The header bell keeps its own count; tell it the inbox changed.
const reloadBell = () =>
  window.dispatchEvent(new Event(NOTIFICATIONS_RELOAD_EVENT))

type View = 'inbox' | 'settings'

function timestamp(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export default function SpecialistNotificationCenter() {
  const [view, setView] = useState<View>('inbox')
  const [items, setItems] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [preferences, setPreferences] = useState<NotificationPreferences>()
  const [etag, setEtag] = useState('')
  const [saved, setSaved] = useState(false)
  // Load failures are kept apart from action errors: each gets its own retry in its own panel.
  const [inboxFailed, setInboxFailed] = useState(false)
  const [preferencesFailed, setPreferencesFailed] = useState(false)
  const [preferencesLoading, setPreferencesLoading] = useState(true)
  const { confirm } = useFeedback()
  // One confirm at a time: a second Xóa tap while the dialog is open does nothing.
  const confirming = useRef(false)
  // After a retry succeeds the retry button unmounts, so focus moves to the panel heading.
  const focusAfterRetry = useRef<HTMLHeadingElement | null>(null)
  const inboxHeading = useRef<HTMLHeadingElement>(null)
  const settingsHeading = useRef<HTMLHeadingElement>(null)

  function restoreFocus(heading: HTMLHeadingElement | null) {
    if (!focusAfterRetry.current || focusAfterRetry.current !== heading) return
    focusAfterRetry.current = null
    window.requestAnimationFrame(() => heading?.focus())
  }

  function loadInbox(cursor?: string, append = false) {
    return getNotifications(cursor)
      .then((page) => {
        setError('')
        setInboxFailed(false)
        setItems((current) =>
          append ? [...current, ...page.items] : [...page.items],
        )
        setUnreadCount(page.unreadCount)
        setNextCursor(page.nextCursor)
        restoreFocus(inboxHeading.current)
      })
      .catch(() => {
        // A failed first page has its own retry below; a failed next page keeps the list and says so here.
        if (append) setError('Hộp thư thông báo tạm thời chưa tải được.')
        else setInboxFailed(true)
      })
      .finally(() => setLoading(false))
  }

  function loadPreferences() {
    return getNotificationPreferences()
      .then((result) => {
        setPreferences(result.preferences)
        setEtag(result.etag)
        setPreferencesFailed(false)
        restoreFocus(settingsHeading.current)
      })
      .catch(() => setPreferencesFailed(true))
      .finally(() => setPreferencesLoading(false))
  }

  useEffect(() => {
    void loadInbox()
    void loadPreferences()
    // Mount-only load; the retry buttons call the same functions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function markRead(item: Notification) {
    if (item.read) return
    setBusy(item.id)
    setError('')
    try {
      const updated = await markNotificationRead(item.id)
      reloadBell()
      setItems((current) =>
        current.map((entry) => (entry.id === item.id ? updated : entry)),
      )
      setUnreadCount((count) => Math.max(0, count - 1))
    } catch {
      setError('Không thể đánh dấu thông báo đã đọc. Vui lòng thử lại.')
    } finally {
      setBusy('')
    }
  }

  async function remove(item: Notification) {
    if (confirming.current) return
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
    setBusy(item.id)
    setError('')
    try {
      await deleteNotification(item.id)
      reloadBell()
      setItems((current) => current.filter((entry) => entry.id !== item.id))
      if (!item.read) setUnreadCount((count) => Math.max(0, count - 1))
    } catch {
      setError('Không thể xóa thông báo. Vui lòng thử lại.')
    } finally {
      setBusy('')
    }
  }

  async function markAll() {
    setBusy('all')
    setError('')
    try {
      await markAllNotificationsRead()
      reloadBell()
      setItems((current) => current.map((item) => ({ ...item, read: true })))
      setUnreadCount(0)
    } catch {
      setError('Không thể đánh dấu tất cả đã đọc. Vui lòng thử lại.')
    } finally {
      setBusy('')
    }
  }

  function toggle(
    field: 'notificationsEnabled' | 'appointmentMessage' | 'resourceSystem',
  ) {
    setSaved(false)
    setPreferences((current) => {
      if (!current) return current
      if (field === 'notificationsEnabled') {
        return {
          ...current,
          notificationsEnabled: !current.notificationsEnabled,
        }
      }
      return {
        ...current,
        contentGroups: {
          ...current.contentGroups,
          [field]: !current.contentGroups[field],
        },
      }
    })
  }

  async function save() {
    if (!preferences || !etag) return
    setBusy('save')
    setError('')
    try {
      const result = await saveNotificationPreferences(
        {
          notificationsEnabled: preferences.notificationsEnabled,
          channels: { inApp: preferences.channels.inApp },
          contentGroups: {
            appointmentMessage: preferences.contentGroups.appointmentMessage,
            resourceSystem: preferences.contentGroups.resourceSystem,
          },
        },
        etag,
      )
      setPreferences(result.preferences)
      setEtag(result.etag)
      setSaved(true)
    } catch {
      setError('Không thể lưu cài đặt. Hãy tải lại và thử lại.')
    } finally {
      setBusy('')
    }
  }

  return (
    <section
      className={styles.center}
      aria-labelledby="specialist-notification-title"
    >
      <header className={styles.header}>
        <div>
          <span>THÔNG BÁO CHUYÊN GIA</span>
          <h1 id="specialist-notification-title">Trung tâm thông báo</h1>
          <p>Cập nhật vận hành về lịch hẹn và tài khoản chuyên gia.</p>
        </div>
        {unreadCount > 0 && <strong>{unreadCount} chưa đọc</strong>}
      </header>
      <nav className={styles.tabs} aria-label="Trung tâm thông báo">
        <button
          aria-current={view === 'inbox'}
          onClick={() => setView('inbox')}
        >
          Hộp thư
        </button>
        <button
          aria-current={view === 'settings'}
          onClick={() => setView('settings')}
        >
          Cài đặt
        </button>
      </nav>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {view === 'inbox' ? (
        <div className={styles.panel}>
          <div className={styles.toolbar}>
            <h2 ref={inboxHeading} tabIndex={-1}>
              Thông báo gần đây
            </h2>
            <button
              disabled={!unreadCount || busy === 'all'}
              onClick={() => void markAll()}
            >
              Đánh dấu tất cả đã đọc
            </button>
          </div>
          {loading && !items.length && !inboxFailed && (
            <p role="status">Đang tải thông báo…</p>
          )}
          {inboxFailed && !items.length && (
            <div className={styles.loadFailed}>
              <p role="alert">Chưa tải được thông báo.</p>
              <button
                type="button"
                aria-disabled={loading}
                aria-busy={loading}
                onClick={() => {
                  if (loading) return
                  focusAfterRetry.current = inboxHeading.current
                  setLoading(true)
                  void loadInbox()
                }}
              >
                {loading ? 'Đang tải lại…' : 'Thử lại'}
              </button>
            </div>
          )}
          {!loading && !items.length && !error && !inboxFailed && (
            <div className={styles.empty}>
              <strong>Chưa có thông báo</strong>
              <p>Các cập nhật vận hành mới sẽ xuất hiện tại đây.</p>
            </div>
          )}
          <ul className={styles.list}>
            {items.map((item) => (
              <li
                key={item.id}
                className={item.read ? styles.read : styles.unread}
              >
                <button
                  className={styles.body}
                  disabled={busy === item.id}
                  onClick={() => void markRead(item)}
                >
                  <span>
                    {item.kind === 'APPOINTMENT' ? 'LỊCH HẸN' : 'HỆ THỐNG'}
                  </span>
                  <strong>{item.title}</strong>
                  <p>{item.body}</p>
                  <time>{timestamp(item.occurredAt)}</time>
                </button>
                <div className={styles.actions}>
                  {item.action && (
                    <Link
                      href={item.action.href}
                      onClick={() => void markRead(item)}
                    >
                      Mở
                    </Link>
                  )}
                  <button
                    type="button"
                    aria-label={`Xóa ${item.title}`}
                    disabled={busy === item.id}
                    onClick={() => void remove(item)}
                  >
                    Xóa
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {nextCursor && (
            <button
              className={styles.more}
              disabled={loading}
              onClick={() => {
                setLoading(true)
                void loadInbox(nextCursor, true)
              }}
            >
              Tải thêm
            </button>
          )}
        </div>
      ) : (
        <div className={styles.panel}>
          <h2 ref={settingsHeading} tabIndex={-1}>
            Cài đặt thông báo chuyên gia
          </h2>
          <p className={styles.note}>
            Các lựa chọn này tách biệt với lời nhắc Journal, cảm xúc và hoạt
            động wellbeing của người dùng.
          </p>
          {!preferences && preferencesFailed && (
            <div className={styles.loadFailed}>
              <p role="alert">Chưa tải được cài đặt thông báo.</p>
              <button
                type="button"
                aria-disabled={preferencesLoading}
                aria-busy={preferencesLoading}
                onClick={() => {
                  if (preferencesLoading) return
                  focusAfterRetry.current = settingsHeading.current
                  setPreferencesLoading(true)
                  void loadPreferences()
                }}
              >
                {preferencesLoading ? 'Đang tải lại…' : 'Thử lại'}
              </button>
            </div>
          )}
          {!preferences && !preferencesFailed && preferencesLoading && (
            <p role="status">Đang tải cài đặt…</p>
          )}
          {preferences && (
            <div className={styles.settings}>
              <label>
                <span>
                  <strong>Bật thông báo</strong>
                  <small>
                    Cho phép nhận cập nhật trong không gian chuyên gia.
                  </small>
                </span>
                <input
                  type="checkbox"
                  checked={preferences.notificationsEnabled}
                  onChange={() => toggle('notificationsEnabled')}
                />
              </label>
              <label>
                <span>
                  <strong>Lịch hẹn và tin nhắn</strong>
                  <small>
                    Yêu cầu mới, thay đổi trạng thái và cập nhật phiên tư vấn.
                  </small>
                </span>
                <input
                  type="checkbox"
                  checked={preferences.contentGroups.appointmentMessage}
                  onChange={() => toggle('appointmentMessage')}
                />
              </label>
              <label>
                <span>
                  <strong>Tài khoản và hệ thống</strong>
                  <small>
                    Cập nhật vận hành quan trọng dành cho chuyên gia.
                  </small>
                </span>
                <input
                  type="checkbox"
                  checked={preferences.contentGroups.resourceSystem}
                  onChange={() => toggle('resourceSystem')}
                />
              </label>
              <button
                className={styles.save}
                disabled={busy === 'save'}
                onClick={() => void save()}
              >
                {busy === 'save' ? 'Đang lưu…' : 'Lưu cài đặt'}
              </button>
              {saved && (
                <span className={styles.success} role="status">
                  Đã lưu cài đặt.
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
