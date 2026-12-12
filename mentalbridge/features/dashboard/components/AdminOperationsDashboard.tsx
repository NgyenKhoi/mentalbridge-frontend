'use client'

import Link from 'next/link'
import React, { useEffect, useState } from 'react'
import {
  Activity,
  UserCheck,
  ShieldCheck,
  Users,
  RefreshCw,
  ArrowRight,
  Server,
  AlertTriangle,
  XCircle,
} from 'lucide-react'

import type { AdminOperationsDashboardResponse } from '@/features/dashboard/types/admin-operations'
import styles from './AdminOperationsDashboard.module.css'

function formatDate(isoString: string): string {
  try {
    const d = new Date(isoString)
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
  } catch {
    return isoString
  }
}

function formatTime(isoString: string): string | null {
  const d = new Date(isoString)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

// Missing figures render a muted dash that screen readers announce as text.
function Figure({
  value,
  suffix = '',
}: {
  value: number | null
  suffix?: string
}) {
  // Non-breaking spaces inside a word suffix (" chuyên gia"): a narrow card breaks between
  // the number and the unit, never inside the unit.
  if (value !== null)
    return <>{`${value}${suffix.replace(/(?<=\S) /g, ' ')}`}</>
  return (
    <>
      <span className={styles.noData} aria-hidden="true">
        —
      </span>
      <span className={styles.srOnly}>Không có dữ liệu</span>
    </>
  )
}

// Track only when the percent is unknown, so an empty bar never reads as 0%.
function CapacityBar({
  percent,
  label,
}: {
  percent: number | null
  label: string
}) {
  if (percent === null)
    return <div className={styles.capacityTrack} aria-hidden="true" />
  return (
    <div
      className={styles.capacityTrack}
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={styles.capacityFill} style={{ width: `${percent}%` }} />
    </div>
  )
}

const UnavailableNote = ({ status }: { status: string | undefined }) =>
  status === 'UNAVAILABLE' ? (
    <p className={styles.unavailableNote}>Chưa tải được dữ liệu</p>
  ) : null

const hasAvailableSection = (r: AdminOperationsDashboardResponse): boolean =>
  [r.identity, r.consultation, r.notifications, r.community].some(
    (section) => section.status === 'AVAILABLE',
  )

const percentOf = (part: number | null, whole: number | null): number | null =>
  part === null || whole === null || whole === 0
    ? null
    : Math.round((part / whole) * 100)

export interface AdminOperationsDashboardProps {
  onNotice?: (message: string) => void
  children?: React.ReactNode
}

export function AdminOperationsDashboard({
  onNotice,
  children,
}: AdminOperationsDashboardProps = {}) {
  const [data, setData] = useState<AdminOperationsDashboardResponse | null>(
    null,
  )
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [isStale, setIsStale] = useState<boolean>(false)

  useEffect(() => {
    let ignore = false

    fetch('/api/admin/operations/dashboard', {
      headers: {
        Accept: 'application/json',
      },
      cache: 'no-store',
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(
            `Yêu cầu thất bại với mã trạng thái ${response.status}`,
          )
        }
        return response.json() as Promise<AdminOperationsDashboardResponse>
      })
      .then((result) => {
        if (!ignore) {
          setData(result)
          setIsStale(false)
          setError(null)
          setLoading(false)
          if (hasAvailableSection(result)) {
            onNotice?.('Đã đồng bộ dữ liệu vận hành thành công.')
          }
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          const msg =
            err instanceof Error ? err.message : 'Lỗi kết nối tới máy chủ'
          setError(msg)
          setLoading(false)
          onNotice?.(`Lỗi: Không thể tải bảng điều khiển vận hành (${msg}).`)
        }
      })

    return () => {
      ignore = true
    }
  }, [onNotice])

  const handleRefresh = () => {
    setLoading(true)
    fetch('/api/admin/operations/dashboard', {
      headers: {
        Accept: 'application/json',
      },
      cache: 'no-store',
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(
            `Yêu cầu thất bại với mã trạng thái ${response.status}`,
          )
        }
        return response.json() as Promise<AdminOperationsDashboardResponse>
      })
      .then((result) => {
        setData(result)
        setIsStale(false)
        setError(null)
        setLoading(false)
        if (hasAvailableSection(result)) {
          onNotice?.('Đã đồng bộ dữ liệu vận hành thành công.')
        }
      })
      .catch((err: unknown) => {
        const msg =
          err instanceof Error ? err.message : 'Lỗi kết nối tới máy chủ'
        if (data) {
          setIsStale(true)
          onNotice?.(
            `Cảnh báo: Không thể làm mới dữ liệu (${msg}). Đang hiển thị dữ liệu cũ.`,
          )
        } else {
          setError(msg)
          onNotice?.(`Lỗi: Không thể tải bảng điều khiển vận hành (${msg}).`)
        }
        setLoading(false)
      })
  }

  // Figures stay null (rendered as "—") when their service section is absent.
  const appointments = data?.consultation.data?.appointments
  const specialists = data?.consultation.data?.specialists
  const identity = data?.identity.data

  const asOfTime = data?.asOf ? formatTime(data.asOf) : null

  const totalAppointments = appointments?.total ?? null
  const completedAppointments = appointments?.completed ?? null
  const inProgressAppointments = appointments?.inProgress ?? null
  const expiredAppointments = appointments?.expired ?? null
  const processedPercent = percentOf(
    completedAppointments === null || inProgressAppointments === null
      ? null
      : completedAppointments + inProgressAppointments,
    totalAppointments,
  )

  const totalSpecialists = specialists?.total ?? null
  const activeSpecialists = specialists?.active ?? null
  const pendingSpecialists = specialists?.pendingReview ?? null
  const approvedPercent = percentOf(activeSpecialists, totalSpecialists)

  const inAppNotifications = data?.notifications.data?.inApp.total ?? null
  const totalUsers = identity?.total ?? null
  const activeUsers = identity?.active ?? null
  const pendingActivationUsers = identity?.pendingActivation ?? null
  const userRoleCount = identity?.roles.users ?? null
  const specialistRoleCount = identity?.roles.specialists ?? null
  const adminRoleCount = identity?.roles.administrators ?? null
  const userActivePercent = percentOf(activeUsers, totalUsers)

  return (
    <div className={styles.container}>
      {/* 1) Subheader / Top Actions Bar */}
      <div className={styles.header}>
        <div className={styles.titleArea}>
          {asOfTime && (
            <div className={styles.telemetryTag}>
              <span className={styles.telemetryDot} aria-hidden="true" />
              <span className={styles.telemetryTime}>
                Cập nhật lúc {asOfTime}
              </span>
            </div>
          )}
          <h1 className={styles.title}>Bảng điều khiển vận hành hệ thống</h1>
          <p className={styles.subtitle}>
            Số liệu tổng hợp từ các dịch vụ MentalBridge: tài khoản, chuyên gia,
            lịch hẹn và thông báo.
          </p>
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.refreshBtn}
            onClick={handleRefresh}
            disabled={loading}
          >
            <RefreshCw
              size={14}
              aria-hidden="true"
              className={loading ? styles.spinIcon : undefined}
            />
            <span>{loading ? 'Đang làm mới...' : 'Làm mới dữ liệu'}</span>
          </button>
        </div>
      </div>

      {/* 2) Pending specialist profiles */}
      {pendingSpecialists !== null && pendingSpecialists > 0 && (
        <section
          className={`${styles.banner} ${styles.bannerAdmin}`}
          aria-label="Hồ sơ chuyên gia chờ duyệt"
        >
          <div className={styles.bannerLeft}>
            <div className={styles.bannerShieldIcon} aria-hidden="true">
              <UserCheck size={20} strokeWidth={2.2} />
            </div>
            <h2 className={styles.bannerHeading}>
              Có {pendingSpecialists} hồ sơ chuyên gia đang chờ phê duyệt
            </h2>
          </div>

          <Link href="/admin/specialists" className={styles.bannerActionBtn}>
            <span>Xem hồ sơ chờ duyệt</span>
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </section>
      )}

      {/* Warning/Error Banners */}
      {isStale && (
        <div className={`${styles.banner} ${styles.bannerStale}`} role="status">
          <AlertTriangle size={14} aria-hidden="true" /> Cảnh báo: Kết nối máy
          chủ bị gián đoạn. Dữ liệu đang hiển thị có thể đã cũ so với trạng thái
          mới nhất.
        </div>
      )}

      {error && !data && (
        <div className={`${styles.banner} ${styles.bannerError}`} role="alert">
          <XCircle size={14} aria-hidden="true" /> Không thể tải dữ liệu:{' '}
          {error}
        </div>
      )}

      {loading && !data && (
        <div className={styles.loadingWrapper}>
          Đang tải dữ liệu vận hành từ các dịch vụ thẩm quyền...
        </div>
      )}

      {data && (
        <>
          {/* 3) Top 4 KPI Cards Grid */}
          <div className={styles.topKpiGrid}>
            {/* Card 1: PHIÊN TƯ VẤN */}
            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHeader}>
                <span className={styles.kpiCardEyebrow}>PHIÊN TƯ VẤN</span>
                <div className={styles.kpiCardIcon} aria-hidden="true">
                  <Activity size={16} />
                </div>
              </div>

              <div className={styles.kpiMainRow}>
                <div className={styles.kpiBigNumber}>
                  <span className={styles.kpiBigText}>
                    <Figure value={totalAppointments} suffix=" phiên" />
                  </span>
                  <span className={styles.kpiUnit}>Tổng lịch hẹn</span>
                </div>
              </div>
              <UnavailableNote status={data?.consultation.status} />

              {/* Gauge Circle & Mini Stats */}
              <div className={styles.gaugeContainer}>
                <div
                  className={styles.gaugeSvgWrapper}
                  {...(processedPercent === null
                    ? {}
                    : {
                        role: 'progressbar',
                        'aria-label': 'Tỷ lệ lịch hẹn đã xử lý',
                        'aria-valuenow': processedPercent,
                        'aria-valuemin': 0,
                        'aria-valuemax': 100,
                      })}
                >
                  <svg
                    viewBox="0 0 100 100"
                    className={styles.gaugeSvg}
                    aria-hidden="true"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      className={styles.gaugeTrack}
                    />
                    {processedPercent !== null && (
                      <circle
                        cx="50"
                        cy="50"
                        r="40"
                        className={styles.gaugeProgress}
                        style={{
                          strokeDasharray: '251.2',
                          strokeDashoffset: `${251.2 * (1 - processedPercent / 100)}`,
                        }}
                      />
                    )}
                  </svg>
                  <div className={styles.gaugeCenterLabel}>
                    <span className={styles.gaugePercent}>
                      <Figure value={processedPercent} suffix="%" />
                    </span>
                    <span className={styles.gaugeSub}>Đã xử lý</span>
                  </div>
                </div>

                <div className={styles.gaugeMiniStats}>
                  <div className={styles.gaugeMiniRow}>
                    <span className={styles.gaugeMiniValue}>
                      <Figure value={completedAppointments} />
                    </span>
                    <span className={styles.gaugeMiniLabel}>Hoàn thành</span>
                    <span className={styles.gaugeMiniRatio}>
                      <Figure
                        value={percentOf(
                          completedAppointments,
                          totalAppointments,
                        )}
                        suffix="%"
                      />
                    </span>
                  </div>
                  <div className={styles.gaugeMiniRow}>
                    <span className={styles.gaugeMiniValue}>
                      <Figure value={inProgressAppointments} />
                    </span>
                    <span className={styles.gaugeMiniLabel}>
                      Đang thực hiện
                    </span>
                    <span className={styles.gaugeMiniRatio}>
                      <Figure
                        value={percentOf(
                          inProgressAppointments,
                          totalAppointments,
                        )}
                        suffix="%"
                      />
                    </span>
                  </div>
                  <div className={styles.gaugeMiniRow}>
                    <span className={styles.gaugeMiniValue}>
                      <Figure value={expiredAppointments} />
                    </span>
                    <span className={styles.gaugeMiniLabel}>Hết hạn</span>
                    <span className={styles.gaugeMiniRatio}>
                      <Figure
                        value={percentOf(
                          expiredAppointments,
                          totalAppointments,
                        )}
                        suffix="%"
                      />
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2: MẠNG LƯỚI CHUYÊN GIA */}
            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHeader}>
                <span className={styles.kpiCardEyebrow}>
                  MẠNG LƯỚI CHUYÊN GIA
                </span>
                <div className={styles.kpiCardIcon} aria-hidden="true">
                  <UserCheck size={16} />
                </div>
              </div>

              <div className={styles.kpiMainRow}>
                <div className={styles.kpiBigNumber}>
                  <span className={styles.kpiBigText}>
                    <Figure value={totalSpecialists} suffix=" chuyên gia" />
                  </span>
                  <span className={styles.kpiUnit}>Tổng hồ sơ chuyên gia</span>
                </div>
              </div>
              <UnavailableNote status={data?.consultation.status} />

              {/* Capacity Progress Bar */}
              <div className={styles.capacityWrapper}>
                <div className={styles.capacityHeader}>
                  <span className={styles.capacityLabel}>Hồ sơ đã duyệt</span>
                  <span className={styles.capacityValue}>
                    <Figure value={approvedPercent} suffix="%" />
                  </span>
                </div>
                <CapacityBar
                  percent={approvedPercent}
                  label="Tỷ lệ hồ sơ chuyên gia đã duyệt"
                />
              </div>
            </div>

            {/* Card 3: AN TOÀN & THÔNG BÁO */}
            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHeader}>
                <span className={styles.kpiCardEyebrow}>
                  THÔNG BÁO VẬN HÀNH
                </span>
                <div className={styles.kpiCardIcon} aria-hidden="true">
                  <ShieldCheck size={16} />
                </div>
              </div>

              <div className={styles.kpiMainRow}>
                <div className={styles.kpiBigNumber}>
                  <span className={styles.kpiBigText}>
                    <Figure value={inAppNotifications} />
                  </span>
                  <span className={styles.kpiUnit}>
                    Thông báo trong ứng dụng
                  </span>
                </div>
              </div>
              <UnavailableNote status={data?.notifications.status} />

              <div className={styles.notifyStatsRow}>
                <div className={styles.notifyStatCol}>
                  <span className={styles.notifyLabel}>Nguồn ghi nhận:</span>
                  <span className={styles.notifyValue}>
                    Thông báo trong ứng dụng
                  </span>
                </div>
              </div>
            </div>

            {/* Card 4: ĐỊNH DANH NGƯỜI DÙNG */}
            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHeader}>
                <span className={styles.kpiCardEyebrow}>
                  ĐỊNH DANH NGƯỜI DÙNG
                </span>
                <div className={styles.kpiCardIcon} aria-hidden="true">
                  <Users size={16} />
                </div>
              </div>

              <div className={styles.kpiMainRow}>
                <div className={styles.kpiBigNumber}>
                  <span className={styles.kpiBigText}>
                    <Figure value={totalUsers} suffix=" người dùng" />
                  </span>
                  <span className={styles.kpiUnit}>Tài khoản định danh</span>
                </div>
              </div>
              <UnavailableNote status={data?.identity.status} />

              {/* Role Pills */}
              <div className={styles.rolePillsRow}>
                <span className={styles.rolePill}>
                  Người dùng: <Figure value={userRoleCount} />
                </span>
                <span className={styles.rolePill}>
                  Chuyên gia: <Figure value={specialistRoleCount} />
                </span>
                <span className={styles.rolePill}>
                  Quản trị viên: <Figure value={adminRoleCount} />
                </span>
              </div>

              {/* Active Meter */}
              <div className={styles.capacityWrapper}>
                <div className={styles.capacityHeader}>
                  <span className={styles.capacityLabel}>Tỷ lệ kích hoạt:</span>
                  <span className={styles.capacityValue}>
                    <Figure value={userActivePercent} suffix="%" />
                  </span>
                </div>
                <CapacityBar
                  percent={userActivePercent}
                  label="Tỷ lệ tài khoản đã kích hoạt"
                />
              </div>

              {/* Status footer highlight */}
              <div className={styles.userStatusHighlight}>
                <div>
                  <strong className={styles.userActiveCount}>
                    <Figure value={activeUsers} /> đang hoạt động
                  </strong>
                  <div className={styles.userPendingText}>
                    <Figure value={pendingActivationUsers} /> chờ xác thực email
                  </div>
                </div>
                <span className={styles.userActiveBadge}>
                  <Figure value={userActivePercent} suffix="%" /> kích hoạt
                </span>
              </div>
            </div>
          </div>

          {/* Children Slot (Renders Middle Funnel & Task Sidebar when composed) */}
          {children}

          {/* 5) Authoritative Provenance & Unintegrated Audit Details */}
          <details className={styles.auditDetailsWrapper}>
            <summary className={styles.auditSummary}>
              <Server size={14} aria-hidden="true" />
              <span>Nguồn và trạng thái của từng nhóm số liệu</span>
            </summary>

            <div className={styles.section}>
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>
                  Nguồn và trạng thái số liệu
                </h2>
                {data.asOf && (
                  <span className={styles.asOf}>
                    Quan sát tổng thể lúc: {formatDate(data.asOf)}
                  </span>
                )}
              </div>

              <div className={styles.grid}>
                {/* Identity Block */}
                {(data.identity.status === 'AVAILABLE' ||
                  data.identity.status === 'STALE') &&
                data.identity.data ? (
                  <div className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h3 className={styles.cardTitle}>Tài khoản người dùng</h3>
                      <div className={styles.cardMeta}>
                        <span className={styles.sourceBadge}>
                          {data.identity.source}
                        </span>
                        <span
                          className={
                            isStale || data.identity.status === 'STALE'
                              ? styles.badgeStale
                              : styles.badgeAvailable
                          }
                        >
                          {isStale || data.identity.status === 'STALE'
                            ? 'Dữ liệu cũ'
                            : 'Khả dụng'}
                        </span>
                      </div>
                    </div>
                    <div className={styles.asOf}>
                      Ghi nhận: {formatDate(data.identity.asOf)}
                    </div>
                    <div className={styles.statRow}>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.identity.data.total}
                        </span>
                        <span className={styles.statLabel}>Tổng tài khoản</span>
                      </div>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.identity.data.active}
                        </span>
                        <span className={styles.statLabel}>Đang hoạt động</span>
                      </div>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.identity.data.pendingActivation}
                        </span>
                        <span className={styles.statLabel}>Chờ kích hoạt</span>
                      </div>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.identity.data.disabled}
                        </span>
                        <span className={styles.statLabel}>Đã vô hiệu hóa</span>
                      </div>
                    </div>
                    <div className={styles.metricList}>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>Người dùng:</span>
                        <span className={styles.metricValue}>
                          {data.identity.data.roles.users}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>Chuyên gia:</span>
                        <span className={styles.metricValue}>
                          {data.identity.data.roles.specialists}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>
                          Quản trị viên:
                        </span>
                        <span className={styles.metricValue}>
                          {data.identity.data.roles.administrators}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={styles.unavailableCard}>
                    <div className={styles.cardHeader}>
                      <h3 className={styles.cardTitle}>Tài khoản người dùng</h3>
                      <span className={styles.badgeUnavailable}>
                        Không khả dụng
                      </span>
                    </div>
                    <p className={styles.unintegratedRationale}>
                      {data.identity.error ||
                        'Nguồn dữ liệu Dịch vụ định danh hiện không khả dụng.'}
                    </p>
                  </div>
                )}

                {/* Consultation - Specialists Block */}
                {(data.consultation.status === 'AVAILABLE' ||
                  data.consultation.status === 'STALE') &&
                data.consultation.data ? (
                  <div className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h3 className={styles.cardTitle}>Hồ sơ chuyên gia</h3>
                      <div className={styles.cardMeta}>
                        <span className={styles.sourceBadge}>
                          {data.consultation.source}
                        </span>
                        <span
                          className={
                            isStale || data.consultation.status === 'STALE'
                              ? styles.badgeStale
                              : styles.badgeAvailable
                          }
                        >
                          {isStale || data.consultation.status === 'STALE'
                            ? 'Dữ liệu cũ'
                            : 'Khả dụng'}
                        </span>
                      </div>
                    </div>
                    <div className={styles.asOf}>
                      Ghi nhận: {formatDate(data.consultation.asOf)}
                    </div>
                    <div className={styles.statRow}>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.consultation.data.specialists.total}
                        </span>
                        <span className={styles.statLabel}>Tổng hồ sơ</span>
                      </div>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.consultation.data.specialists.pendingReview}
                        </span>
                        <span className={styles.statLabel}>Chờ duyệt</span>
                      </div>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.consultation.data.specialists.active}
                        </span>
                        <span className={styles.statLabel}>Đã duyệt</span>
                      </div>
                    </div>
                    <div className={styles.metricList}>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>Bị từ chối:</span>
                        <span className={styles.metricValue}>
                          {data.consultation.data.specialists.rejected}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>
                          Đang bị tạm đình chỉ:
                        </span>
                        <span className={styles.metricValue}>
                          {data.consultation.data.specialists.suspended}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={styles.unavailableCard}>
                    <div className={styles.cardHeader}>
                      <h3 className={styles.cardTitle}>Hồ sơ chuyên gia</h3>
                      <span className={styles.badgeUnavailable}>
                        Không khả dụng
                      </span>
                    </div>
                    <p className={styles.unintegratedRationale}>
                      {data.consultation.error ||
                        'Nguồn dữ liệu Dịch vụ tư vấn hiện không khả dụng.'}
                    </p>
                  </div>
                )}

                {/* Consultation - Appointments Block */}
                {(data.consultation.status === 'AVAILABLE' ||
                  data.consultation.status === 'STALE') &&
                data.consultation.data ? (
                  <div className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h3 className={styles.cardTitle}>Lịch hẹn tư vấn</h3>
                      <div className={styles.cardMeta}>
                        <span className={styles.sourceBadge}>
                          {data.consultation.source}
                        </span>
                        <span
                          className={
                            isStale || data.consultation.status === 'STALE'
                              ? styles.badgeStale
                              : styles.badgeAvailable
                          }
                        >
                          {isStale || data.consultation.status === 'STALE'
                            ? 'Dữ liệu cũ'
                            : 'Khả dụng'}
                        </span>
                      </div>
                    </div>
                    <div className={styles.asOf}>
                      Ghi nhận: {formatDate(data.consultation.asOf)}
                    </div>
                    <div className={styles.statRow}>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.consultation.data.appointments.total}
                        </span>
                        <span className={styles.statLabel}>Tổng lịch hẹn</span>
                      </div>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.consultation.data.appointments.confirmed}
                        </span>
                        <span className={styles.statLabel}>Đã xác nhận</span>
                      </div>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.consultation.data.appointments.completed}
                        </span>
                        <span className={styles.statLabel}>Đã hoàn thành</span>
                      </div>
                    </div>
                    <div className={styles.metricList}>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>Chờ phản hồi:</span>
                        <span className={styles.metricValue}>
                          {data.consultation.data.appointments.requested}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>Đang diễn ra:</span>
                        <span className={styles.metricValue}>
                          {data.consultation.data.appointments.inProgress}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>Đã kết thúc:</span>
                        <span className={styles.metricValue}>
                          {data.consultation.data.appointments.sessionEnded}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>Đã hủy:</span>
                        <span className={styles.metricValue}>
                          {data.consultation.data.appointments.cancelled}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>Bị từ chối:</span>
                        <span className={styles.metricValue}>
                          {data.consultation.data.appointments.rejected}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>Hết hạn:</span>
                        <span className={styles.metricValue}>
                          {data.consultation.data.appointments.expired}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>
                          Người dùng vắng mặt:
                        </span>
                        <span className={styles.metricValue}>
                          {data.consultation.data.appointments.userNoShow}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>
                          Chuyên gia vắng mặt:
                        </span>
                        <span className={styles.metricValue}>
                          {data.consultation.data.appointments.specialistNoShow}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>
                          Cả hai vắng mặt:
                        </span>
                        <span className={styles.metricValue}>
                          {data.consultation.data.appointments.bothNoShow}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={styles.unavailableCard}>
                    <div className={styles.cardHeader}>
                      <h3 className={styles.cardTitle}>Lịch hẹn tư vấn</h3>
                      <span className={styles.badgeUnavailable}>
                        Không khả dụng
                      </span>
                    </div>
                    <p className={styles.unintegratedRationale}>
                      {data.consultation.error ||
                        'Nguồn dữ liệu Dịch vụ tư vấn hiện không khả dụng.'}
                    </p>
                  </div>
                )}

                {/* Notification Delivery Health Block */}
                {(data.notifications.status === 'AVAILABLE' ||
                  data.notifications.status === 'STALE') &&
                data.notifications.data ? (
                  <div className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h3 className={styles.cardTitle}>
                        Giao nhận thông báo &amp; Nhắc hẹn
                      </h3>
                      <div className={styles.cardMeta}>
                        <span className={styles.sourceBadge}>
                          {data.notifications.source}
                        </span>
                        <span
                          className={
                            isStale || data.notifications.status === 'STALE'
                              ? styles.badgeStale
                              : styles.badgeAvailable
                          }
                        >
                          {isStale || data.notifications.status === 'STALE'
                            ? 'Dữ liệu cũ'
                            : 'Khả dụng'}
                        </span>
                      </div>
                    </div>
                    <div className={styles.asOf}>
                      Ghi nhận: {formatDate(data.notifications.asOf)}
                    </div>
                    <div className={styles.statRow}>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.notifications.data.inApp.total}
                        </span>
                        <span className={styles.statLabel}>
                          Thông báo trong ứng dụng
                        </span>
                      </div>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.notifications.data.inApp.delivered}
                        </span>
                        <span className={styles.statLabel}>
                          Đã gửi trong ứng dụng
                        </span>
                      </div>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.notifications.data.emailReminders.delivered}
                        </span>
                        <span className={styles.statLabel}>
                          Email nhắc gửi thành công
                        </span>
                      </div>
                    </div>
                    <div className={styles.metricList}>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>
                          Chưa đọc trong ứng dụng:
                        </span>
                        <span className={styles.metricValue}>
                          {data.notifications.data.inApp.unread}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>
                          Gửi thất bại trong ứng dụng:
                        </span>
                        <span className={styles.metricValue}>
                          {data.notifications.data.inApp.failed}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>
                          Email nhắc đang xử lý/chờ:
                        </span>
                        <span className={styles.metricValue}>
                          {data.notifications.data.emailReminders.pending +
                            data.notifications.data.emailReminders.processing}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>
                          Email nhắc thất bại:
                        </span>
                        <span className={styles.metricValue}>
                          {data.notifications.data.emailReminders.failed}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={styles.unavailableCard}>
                    <div className={styles.cardHeader}>
                      <h3 className={styles.cardTitle}>
                        Giao nhận thông báo &amp; Nhắc hẹn
                      </h3>
                      <span className={styles.badgeUnavailable}>
                        Không khả dụng
                      </span>
                    </div>
                    <p className={styles.unintegratedRationale}>
                      {data.notifications.error ||
                        'Nguồn dữ liệu Dịch vụ thông báo hiện không khả dụng.'}
                    </p>
                  </div>
                )}

                {/* Community Reports Block */}
                {(data.community.status === 'AVAILABLE' ||
                  data.community.status === 'STALE') &&
                data.community.data ? (
                  <div className={styles.card}>
                    <div className={styles.cardHeader}>
                      <h3 className={styles.cardTitle}>Kiểm duyệt cộng đồng</h3>
                      <div className={styles.cardMeta}>
                        <span className={styles.sourceBadge}>
                          {data.community.source}
                        </span>
                        <span
                          className={
                            isStale || data.community.status === 'STALE'
                              ? styles.badgeStale
                              : styles.badgeAvailable
                          }
                        >
                          {isStale || data.community.status === 'STALE'
                            ? 'Dữ liệu cũ'
                            : 'Khả dụng'}
                        </span>
                      </div>
                    </div>
                    <div className={styles.asOf}>
                      Ghi nhận: {formatDate(data.community.asOf)}
                    </div>
                    <div className={styles.statRow}>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.community.data.openModerationCases}
                        </span>
                        <span className={styles.statLabel}>
                          Vụ việc kiểm duyệt đang mở
                        </span>
                      </div>
                      <div className={styles.statBox}>
                        <span className={styles.statValue}>
                          {data.community.data.totalModerationCases}
                        </span>
                        <span className={styles.statLabel}>
                          Tổng vụ việc kiểm duyệt
                        </span>
                      </div>
                    </div>
                    <div className={styles.metricList}>
                      <div className={styles.metricItem}>
                        <span className={styles.metricName}>
                          Trạng thái hàng đợi kiểm duyệt:
                        </span>
                        <span className={styles.metricValue}>
                          {data.community.data.openModerationCases > 0
                            ? 'Cần xử lý'
                            : 'Đang ổn định'}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={styles.unavailableCard}>
                    <div className={styles.cardHeader}>
                      <h3 className={styles.cardTitle}>Kiểm duyệt cộng đồng</h3>
                      <span className={styles.badgeUnavailable}>
                        Không khả dụng
                      </span>
                    </div>
                    <p className={styles.unintegratedRationale}>
                      {data.community.error ||
                        'Nguồn dữ liệu Dịch vụ cộng đồng hiện không khả dụng.'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Unintegrated Metrics Section */}
            <div className={styles.section}>
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>
                  Chỉ số chưa tích hợp / Chưa có nguồn xác thực
                </h2>
              </div>
              <div className={styles.grid}>
                {data.unintegrated.map((metric) => (
                  <div key={metric.id} className={styles.unintegratedCard}>
                    <div className={styles.unintegratedHeader}>
                      <h3 className={styles.unintegratedTitle}>
                        {metric.title}
                      </h3>
                      <span className={styles.badgeUnavailable}>
                        Không khả dụng
                      </span>
                    </div>
                    <p className={styles.unintegratedRationale}>
                      {metric.rationale}
                    </p>
                    <p className={styles.unintegratedOwner}>
                      Yêu cầu nguồn xác thực: {metric.authoritativeOwnerNeeded}{' '}
                      ({metric.targetDomain})
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </details>
        </>
      )}
    </div>
  )
}

export default AdminOperationsDashboard
