'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight, CalendarClock, MessageSquare, Search } from 'lucide-react'

import { Skeleton } from '@/components/ui/Skeleton'
import { appointmentStatusLabel } from '@/features/appointments/model/appointment-view'
import {
  sessionFullDate,
  sessionShortDate,
  sessionTimeRange,
} from './messages-format'
import {
  filterExperts,
  isUpcoming,
  nextUpcoming,
  type ExpertFilter,
  type ExpertGroup,
} from './messages-model'
import styles from './messages.module.css'

export const expertHref = (group: ExpertGroup, appointmentId?: string) =>
  `/messages?specialist=${encodeURIComponent(group.id)}${
    appointmentId ? `&appointmentId=${encodeURIComponent(appointmentId)}` : ''
  }`

const rise = (index: number) => ({ '--i': Math.min(index, 8) }) as CSSProperties

export function MessagesDirectorySkeleton() {
  return (
    <div
      className={styles.directory}
      role="status"
      aria-label="Đang tải cuộc trò chuyện"
    >
      <Skeleton width={280} height={32} />
      <div className={styles.cardGrid}>
        {[0, 1, 2, 3].map((n) => (
          <Skeleton key={n} height={150} className={styles.skeletonCard} />
        ))}
      </div>
    </div>
  )
}

export default function MessagesDirectory({
  groups,
  now,
}: Readonly<{ groups: readonly ExpertGroup[]; now: number }>) {
  const [filter, setFilter] = useState<ExpertFilter>('all')
  const [query, setQuery] = useState('')

  const upcomingExperts = useMemo(
    () => groups.filter((g) => g.upcomingCount > 0).length,
    [groups],
  )
  const spotlight = useMemo(() => nextUpcoming(groups, now), [groups, now])
  const visible = useMemo(
    () => filterExperts(groups, filter, query),
    [groups, filter, query],
  )

  const tabs: { id: ExpertFilter; label: string }[] = [
    { id: 'all', label: `Tất cả (${groups.length})` },
    { id: 'upcoming', label: `Sắp diễn ra (${upcomingExperts})` },
  ]

  return (
    <div className={styles.directory} data-testid="messages-directory">
      <header className={`${styles.directoryHeader} ${styles.rise}`}>
        <h1>Tin nhắn với chuyên gia</h1>
        <p>Xem lại tin nhắn, tóm tắt và bước tiếp theo sau mỗi buổi tư vấn.</p>
      </header>

      {groups.length === 0 ? (
        <div className={`${styles.emptyBlock} ${styles.rise}`} role="status">
          <MessageSquare size={28} aria-hidden="true" />
          <strong>Chưa có cuộc trò chuyện nào</strong>
          <p>Cuộc trò chuyện mở khi bạn có lịch hẹn với chuyên gia.</p>
          <Link href="/specialists" className={styles.btnPrimary}>
            Tìm chuyên gia
          </Link>
        </div>
      ) : (
        <>
          {spotlight && (
            <section
              className={`${styles.spotlight} ${styles.rise}`}
              style={rise(1)}
              aria-label="Lịch trò chuyện sắp tới"
            >
              <div className={styles.avatarLg} aria-hidden="true">
                {spotlight.group.initials}
              </div>
              <div className={styles.spotlightText}>
                <div className={styles.spotlightWhen}>
                  Sắp tới · {sessionFullDate(spotlight.appointment)},{' '}
                  {sessionTimeRange(spotlight.appointment)}
                </div>
                <div className={styles.spotlightName}>
                  {spotlight.group.name}
                </div>
              </div>
              <Link
                href={expertHref(spotlight.group, spotlight.appointment.id)}
                className={styles.btnPrimary}
              >
                Vào khung trò chuyện
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </section>
          )}

          <div className={`${styles.toolbar} ${styles.rise}`} style={rise(2)}>
            <div
              role="group"
              aria-label="Lọc danh sách chuyên gia"
              className={styles.segmented}
            >
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={filter === tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={styles.segment}
                  data-active={filter === tab.id || undefined}
                >
                  {filter === tab.id && (
                    <motion.span
                      layoutId="messages-filter-pill"
                      className={styles.segmentPill}
                      transition={{ duration: 0.22 }}
                    />
                  )}
                  <span className={styles.segmentLabel}>{tab.label}</span>
                </button>
              ))}
            </div>
            <label className={styles.search}>
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm chuyên gia..."
                aria-label="Tìm chuyên gia"
              />
            </label>
          </div>

          {visible.length === 0 ? (
            <div className={styles.emptyBlock} role="status">
              <strong>Không có chuyên gia phù hợp</strong>
              <p>Thử đổi từ khóa hoặc xem tất cả chuyên gia.</p>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => {
                  setFilter('all')
                  setQuery('')
                }}
              >
                Xóa bộ lọc
              </button>
            </div>
          ) : (
            <ul className={styles.cardGrid}>
              {visible.map((group, index) => (
                <li
                  key={group.id}
                  className={`${styles.expertItem} ${styles.rise}`}
                  style={rise(index + 3)}
                  data-testid={`expert-${group.id}`}
                >
                  <div className={styles.expertHead}>
                    <div className={styles.avatarLg} aria-hidden="true">
                      {group.initials}
                    </div>
                    <h2>{group.name}</h2>
                    <div className={styles.sessionCount}>
                      {group.sessions.length} buổi
                    </div>
                  </div>
                  <div className={styles.lastSession}>
                    <CalendarClock size={14} aria-hidden="true" />
                    <div>
                      Buổi gần nhất: {sessionShortDate(group.latest)} ·{' '}
                      {sessionTimeRange(group.latest)}
                    </div>
                    <div
                      className={styles.lastStatus}
                      data-tone={
                        isUpcoming(group.latest, now) ? 'upcoming' : 'done'
                      }
                    >
                      {appointmentStatusLabel(group.latest, 'USER')}
                    </div>
                  </div>
                  <Link
                    href={expertHref(group)}
                    className={styles.openLink}
                    aria-label={`Mở trò chuyện với ${group.name}`}
                  >
                    Mở trò chuyện
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
