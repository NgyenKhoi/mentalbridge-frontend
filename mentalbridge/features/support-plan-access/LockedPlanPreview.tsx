'use client'

import Link from 'next/link'
import {
  ArrowRight,
  Check,
  Compass,
  Eye,
  Feather,
  RotateCcw,
  Sparkles,
  Star,
} from 'lucide-react'
import { useId, useState, type CSSProperties } from 'react'
import { rememberUpgradeIntent } from './plan-access'
import {
  PREVIEW_TASKS,
  buildPreviewJourneyDays,
  computePlanPreviewMetrics,
  togglePreviewTask,
  type PreviewDay,
  type PreviewMetrics,
} from './plan-preview-sample'
import './locked-plan-preview.css'

/** Reading-order position for the staggered entrance. */
const at = (index: number) => ({ '--lpp-i': index }) as CSSProperties

const VALUES = [
  {
    Icon: Compass,
    title: 'Lập từ kết quả của riêng bạn',
    text: 'Gợi ý bám sát kết quả PHQ-9, GAD-7 và điều bạn đang ưu tiên lúc này.',
  },
  {
    Icon: Feather,
    title: 'Nhẹ nhàng 2–5 phút/ngày',
    text: 'Từng bước nhỏ vừa sức, tự động giảm nhịp khi bạn có những ngày bận rộn.',
  },
  {
    Icon: Sparkles,
    title: 'Nhìn lại rõ sau 14 ngày',
    text: 'Gom mọi dấu mốc lên bản đồ chòm sao để thấy thói quen nào thực sự hợp với bạn.',
  },
] as const

const LOOP = [
  ['Ngày 1', 'Nhận lộ trình từ kết quả sàng lọc'],
  ['Ngày 3–13', 'Ghi cảm xúc và làm 2–5 phút mỗi ngày'],
  ['Ngày 14', 'Nhìn lại trên bản đồ chòm sao'],
] as const

function MamAvatar({ mood }: Readonly<{ mood: PreviewMetrics['mamMood'] }>) {
  const proud = mood === 'proud'
  return (
    <svg
      width="48"
      height="48"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <path d="M32 18C32 12 24 8 20 11C18 15 24 20 32 18Z" fill="#40916C" />
      <path
        d="M32 18C33 11 41 7 45 10C47 14 40 20 32 18Z"
        fill={proud ? '#D97706' : '#52B788'}
      />
      <path
        d="M32 23V17"
        stroke="#1B4332"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <ellipse cx="32" cy="39" rx="19" ry="18" fill="#5D8B74" />
      <ellipse cx="32" cy="40" rx="14.5" ry="13.5" fill="#F8F5EE" />
      <ellipse
        cx="23.5"
        cy="43"
        rx="3"
        ry="1.8"
        fill="#F0B5A1"
        opacity="0.72"
      />
      <ellipse
        cx="40.5"
        cy="43"
        rx="3"
        ry="1.8"
        fill="#F0B5A1"
        opacity="0.72"
      />
      {proud ? (
        <>
          <path
            d="M24 38.5C25.2 36.2 28.2 36.2 29.4 38.5"
            stroke="#1B4332"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M34.6 38.5C35.8 36.2 38.8 36.2 40 38.5"
            stroke="#1B4332"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <circle cx="26.5" cy="38.5" r="2.2" fill="#1B4332" />
          <circle cx="37.5" cy="38.5" r="2.2" fill="#1B4332" />
          <circle cx="27.3" cy="37.7" r="0.7" fill="#FFFFFF" />
          <circle cx="38.3" cy="37.7" r="0.7" fill="#FFFFFF" />
        </>
      )}
      <path
        d={
          mood === 'idle'
            ? 'M28.5 43.8C30 45.4 34 45.4 35.5 43.8'
            : 'M27.5 43.2C29.2 46 34.8 46 36.5 43.2'
        }
        stroke="#1B4332"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Static art. Its one slow glow is an HTML span laid over the star, not an SVG child. */
function Constellation() {
  return (
    <div className="lpp-sky" aria-hidden="true">
      <svg viewBox="0 0 240 76" fill="none">
        <path
          d="M18 52 C 56 48, 72 28, 108 32 S 164 46, 206 20"
          stroke="#F6C453"
          strokeOpacity="0.52"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeDasharray="4 5"
        />
        <circle cx="38" cy="18" r="1.2" fill="#DCE8E0" opacity="0.55" />
        <circle cx="144" cy="16" r="1.1" fill="#F6C453" opacity="0.5" />
        <circle cx="192" cy="56" r="1.3" fill="#DCE8E0" opacity="0.45" />
        <circle cx="78" cy="60" r="1" fill="#DCE8E0" opacity="0.4" />
        <circle cx="18" cy="52" r="5" fill="#9BB8A9" opacity="0.9" />
        <circle cx="18" cy="52" r="2.1" fill="#FFFFFF" />
        <circle cx="62" cy="39" r="5.5" fill="#6AA88D" />
        <circle cx="62" cy="39" r="2.3" fill="#F1FAF5" />
        <path
          d="M108 24 L111 29.5 L116.5 32 L111 34.5 L108 40 L105 34.5 L99.5 32 L105 29.5 Z"
          fill="#CFE8D9"
        />
        <circle cx="158" cy="39" r="6" fill="#52B788" opacity="0.9" />
        <circle cx="158" cy="39" r="2.4" fill="#FFFFFF" />
        <path
          d="M206 8 L209.2 16.8 L218 20 L209.2 23.2 L206 32 L202.8 23.2 L194 20 L202.8 16.8 Z"
          fill="#F6C453"
        />
        <circle cx="206" cy="20" r="2.8" fill="#FFFDF5" />
      </svg>
      <span className="lpp-sky-glow" />
    </div>
  )
}

function WeekRow({
  label,
  days,
}: Readonly<{ label: string; days: readonly PreviewDay[] }>) {
  return (
    <div className="lpp-week">
      <span className="lpp-week-label">{label}</span>
      <ol className="lpp-days">
        {days.map((day) => (
          <li key={day.dayNumber} className="lpp-day" data-status={day.status}>
            {day.status === 'milestone' ? (
              <Star size={14} fill="currentColor" aria-hidden="true" />
            ) : (
              <span aria-hidden="true">{day.dayNumber}</span>
            )}
            <span className="sr-only">{day.label}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/**
 * A fixed, generic example of what a paid plan looks like. It never receives
 * the user's plan, screening or IDs, so nothing private can reach the DOM.
 */
export default function LockedPlanPreview({
  expired = false,
  pendingPayment = false,
  next,
}: Readonly<{
  expired?: boolean
  pendingPayment?: boolean
  /** One quiet free continuation, chosen by the workspace from Care's facts. */
  next?: Readonly<{ label: string; href: string }>
}>) {
  const titleId = useId()
  const sampleId = useId()
  // Local only: lets the user feel a day of the plan; nothing is saved.
  const [completedIds, setCompletedIds] = useState<string[]>([])
  const metrics = computePlanPreviewMetrics(completedIds)
  const days = buildPreviewJourneyDays(metrics.isDayComplete)
  const { doneToday, totalToday, isDayComplete } = metrics
  const firstInvite = doneToday === 0

  return (
    <section className="lpp" aria-labelledby={titleId}>
      <div className="lpp-intro lpp-rise" style={at(0)}>
        <h2 id={titleId}>
          {expired
            ? 'Gói của bạn đã hết hạn'
            : 'Kế hoạch 14 ngày có trong gói Plus'}
        </h2>
        <p>
          {expired
            ? 'Gia hạn Plus để tiếp tục có kế hoạch lập từ kết quả kiểm tra của bạn.'
            : 'Với Plus, kế hoạch được lập từ kết quả kiểm tra của chính bạn và được xem lại sau 14 ngày.'}
        </p>
      </div>

      {/* The stage rises as one piece so child opacity never compounds. */}
      <div className="lpp-stage lpp-rise" style={at(1)}>
        <figure className="lpp-sample" aria-labelledby={sampleId}>
          <figcaption id={sampleId} className="lpp-label">
            <Eye size={16} aria-hidden="true" />
            Ví dụ minh hoạ, không phải kế hoạch của bạn
          </figcaption>

          <div className="lpp-topbar">
            <p className="lpp-meta">
              <span className="lpp-dot" aria-hidden="true" />
              Bản thử tương tác · Ngày 3 trong hành trình mẫu 14 ngày
            </p>
            {doneToday > 0 ? (
              <button
                type="button"
                className="lpp-reset"
                onClick={() => setCompletedIds([])}
              >
                <RotateCcw size={16} aria-hidden="true" />
                Đặt lại bản thử
              </button>
            ) : (
              <p className="lpp-hint">
                Chạm thử một việc để xem tiến triển tự cập nhật
              </p>
            )}
          </div>

          <div className="lpp-bento">
            <div className="lpp-pane lpp-pane-today">
              <div className="lpp-pane-head">
                <h3>Hôm nay</h3>
                <span className="lpp-badge">Ngày 3 · 10 phút</span>
              </div>
              <ul className="lpp-tasks">
                {PREVIEW_TASKS.map((task, index) => {
                  const done = completedIds.includes(task.id)
                  const invite = firstInvite && index === 0
                  return (
                    <li key={task.id}>
                      <button
                        type="button"
                        className="lpp-task"
                        aria-pressed={done}
                        onClick={() =>
                          setCompletedIds((ids) =>
                            togglePreviewTask(ids, task.id),
                          )
                        }
                      >
                        <span
                          className="lpp-check"
                          data-invite={invite || undefined}
                          aria-hidden="true"
                        >
                          <Check size={14} strokeWidth={3} />
                        </span>
                        <span className="lpp-task-body">
                          <span className="lpp-task-row">
                            <span className="lpp-task-text">{task.title}</span>
                            <span className="lpp-task-meta">
                              {task.durationMinutes} phút
                            </span>
                          </span>
                          <span className="lpp-task-sub">
                            <span>{task.category}</span>
                            {(done || invite) && (
                              <span className="lpp-tag">
                                {done ? 'Xong rồi' : 'Chạm để thử đánh dấu'}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              <p className="lpp-footnote" aria-live="polite">
                {isDayComplete
                  ? 'Bạn đã hoàn thành đủ 3 việc mẫu của ngày hôm nay.'
                  : doneToday > 0
                    ? `Đã thử đánh dấu ${doneToday}/${totalToday} việc mẫu hôm nay.`
                    : 'Mỗi ngày chỉ gợi ý 2–3 việc nhỏ, dễ làm kể cả khi bận.'}
              </p>
            </div>

            <div className="lpp-pane lpp-pane-progress">
              <div className="lpp-pane-head">
                <h3>Tiến triển</h3>
                <span className="lpp-pane-meta">
                  Ngày {metrics.dayNumber} / {metrics.totalDays}
                </span>
              </div>
              <p className="lpp-metric" aria-live="polite">
                <span key={metrics.totalDoneActions} className="lpp-count">
                  {metrics.totalDoneActions}
                </span>{' '}
                <span className="lpp-metric-label">việc đã làm</span>
                {doneToday > 0 && (
                  <span className="lpp-delta">+{doneToday} hôm nay</span>
                )}
              </p>
              <div
                className="lpp-bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={metrics.dayProgressPct}
                aria-label="Tiến độ việc mẫu hôm nay"
              >
                <div
                  className="lpp-bar-fill"
                  style={{
                    transform: `scaleX(${metrics.dayProgressPct / 100})`,
                  }}
                />
              </div>
              <p className="lpp-bar-note">
                Nhịp hôm nay: {doneToday}/{totalToday} việc (
                {metrics.dayProgressPct}%)
              </p>
              <div className="lpp-stats">
                <p>
                  <strong>
                    {isDayComplete ? metrics.dayNumber : metrics.dayNumber - 1}{' '}
                    ngày
                  </strong>
                  <span>Đã giữ nhịp</span>
                </p>
                <p>
                  <strong>{metrics.totalDays - metrics.dayNumber} ngày</strong>
                  <span>Tới mốc xem lại</span>
                </p>
              </div>
              <div className="lpp-rhythm">
                <div className="lpp-rhythm-head">
                  <h4>Nhịp 14 ngày</h4>
                  <span>{metrics.journeyProgressPct}% chặng</span>
                </div>
                <WeekRow
                  label="Tuần 1"
                  days={days.filter((day) => day.week === 1)}
                />
                <WeekRow
                  label="Tuần 2"
                  days={days.filter((day) => day.week === 2)}
                />
                <p className="lpp-legend" aria-hidden="true">
                  <span data-swatch="done">Đã qua</span>
                  <span data-swatch="today">Hôm nay</span>
                  <span data-swatch="milestone">Mốc ngày 14</span>
                </p>
              </div>
            </div>

            <div className="lpp-milestone">
              <div className="lpp-pane-head">
                <h3>Xem lại</h3>
                <span className="lpp-badge">Mốc ngày 14</span>
              </div>
              <Constellation />
              <p className="lpp-milestone-copy">
                Ngày 14: xem điều gì giúp ích cho bạn, đối chiếu nhịp cảm xúc
                rồi chọn bước tiếp theo nhẹ nhàng.
              </p>
              <ul className="lpp-loop">
                {LOOP.map(([step, text]) => (
                  <li key={step}>
                    <span className="lpp-loop-step">{step}</span>
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </figure>

        <div className="lpp-actions">
          <div className="lpp-mam">
            <div
              key={`${metrics.mamMood}-${doneToday}`}
              className="lpp-mam-face"
              data-mood={metrics.mamMood}
              aria-hidden="true"
            >
              <MamAvatar mood={metrics.mamMood} />
            </div>
            <div className="lpp-bubble" aria-live="polite">
              <span key={`${metrics.mamMood}-${doneToday}`}>
                {metrics.mamMessage}
              </span>
            </div>
          </div>
          <div className="lpp-cta-group">
            {pendingPayment && (
              <p className="lpp-status">
                Giao dịch đang chờ xác nhận. Kế hoạch mở khi thanh toán thành
                công.
              </p>
            )}
            <div className="mbw-actions">
              <Link
                className="mbw-primary lpp-cta"
                href="/subscription"
                onClick={() => rememberUpgradeIntent()}
              >
                {pendingPayment
                  ? 'Xem trạng thái thanh toán'
                  : expired
                    ? 'Gia hạn Plus'
                    : 'Nâng cấp Plus'}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
              {next && (
                <Link className="mbw-secondary" href={next.href}>
                  {next.label}
                </Link>
              )}
            </div>
            {!pendingPayment && (
              <p className="lpp-note">Giá và quyền lợi có ở trang tiếp theo.</p>
            )}
          </div>
        </div>
      </div>

      <ul className="lpp-values">
        {VALUES.map(({ Icon, title, text }, index) => (
          <li key={title} className="lpp-value lpp-rise" style={at(2 + index)}>
            <span className="lpp-value-icon" aria-hidden="true">
              <Icon size={20} />
            </span>
            <div>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
