'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { useFeedback } from '@/components/ui/FeedbackProvider'
import { Skeleton } from '@/components/ui/Skeleton'
import { rememberUpgradeIntent } from '@/features/support-plan-access/plan-access'
import { ApiError } from '@/lib/api/api-error'
import {
  applySupportPlanPreferenceRefresh,
  reviewSupportPlanPreferenceRefresh,
} from '../api/browser-support-plan-actions'
import type {
  SupportPlanPreferenceRefreshReview,
  SupportPlanV3,
} from '../api/support-plan-contract'
import { REASSESSMENT_HREF } from '../workspace/workspace-links'
import SupportPlanIcon from './SupportPlanIcon'
type Remedy = 'retry' | 'reload' | 'reassess' | 'upgrade' | 'none'
type Problem = Readonly<{ message: string; remedy: Remedy; blocking: boolean }>
type Phase = 'loading' | 'ready' | 'unchanged' | 'applied' | 'failed'

const ACTION_NOUN = [
  ['addedActions', 'thêm'],
  ['endedActions', 'dừng'],
  ['rescheduledActions', 'đổi lịch'],
] as const

function problemOf(error: unknown, applying: boolean): Problem {
  const code = error instanceof ApiError ? (error.code ?? '') : ''
  const status = error instanceof ApiError ? (error.status ?? 0) : 0
  const stop = (message: string, remedy: Remedy = 'none'): Problem => ({
    message,
    remedy,
    blocking: true,
  })
  if (code === 'SUPPORT_PLAN_REASSESSMENT_REQUIRED')
    return stop(
      'Đã đến lúc xem lại kế hoạch. Hãy làm bài đánh giá lại trước, rồi áp dụng lựa chọn mới.',
      'reassess',
    )
  if (code === 'SUPPORT_PLAN_NOT_ACTIVE')
    return stop(
      'Kế hoạch đang tạm dừng. Hãy tiếp tục kế hoạch trước rồi áp dụng lựa chọn mới.',
    )
  if (code === 'SUPPORT_PLAN_MODEL_VERSION_UNSUPPORTED')
    return stop(
      'Kế hoạch này chưa đổi hoạt động giữa chu kỳ được. Lựa chọn mới áp dụng từ chu kỳ kế tiếp.',
    )
  if (
    code === 'SUPPORT_PLAN_PREFERENCES_STALE' ||
    code === 'RESOURCE_VERSION_STALE' ||
    status === 412
  )
    return stop(
      'Lựa chọn hoặc kế hoạch vừa thay đổi ở nơi khác. Hãy tải lại để xem bản mới nhất.',
      'reload',
    )
  if (status === 401)
    return stop('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục.')
  if (status === 402 || status === 403)
    return stop('Gói hiện tại chưa có kế hoạch theo ngày.', 'upgrade')
  return {
    message: applying
      ? 'Chưa áp dụng được. Hãy thử lại sau giây lát.'
      : 'Chưa xem được điều sẽ đổi từ ngày mai. Hãy thử lại sau giây lát.',
    remedy: 'retry',
    blocking: !applying,
  }
}

function diffLine(review: SupportPlanPreferenceRefreshReview) {
  const parts = ACTION_NOUN.flatMap(([key, noun]) =>
    review[key].length > 0
      ? [`${noun} ${review[key].map((action) => action.title).join(', ')}`]
      : [],
  )
  return `${parts.join('; ')}.`
}

/**
 * Saved preferences change a live plan only on request: this shows what would change from tomorrow
 * and applies it on one explicit action.
 */
export default function PlanPreferenceRefresh({
  plan,
  revision,
  onApplied,
  onReload,
}: Readonly<{
  plan: SupportPlanV3
  revision: number
  onApplied: (plan: SupportPlanV3) => void
  onReload: () => Promise<void> | void
}>) {
  const { showActionToast } = useFeedback()
  const [phase, setPhase] = useState<Phase>('loading')
  const [review, setReview] = useState<SupportPlanPreferenceRefreshReview>()
  const [problem, setProblem] = useState<Problem>()
  const [applying, setApplying] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [reloading, setReloading] = useState(false)
  const key = useRef<string | undefined>(undefined)
  const done = useRef(false)
  const status = useRef<HTMLDivElement>(null)
  const { supportPlanId, version } = plan

  useEffect(() => {
    // The applied plan has a new version; reading it again would only say "nothing to change".
    if (done.current) return
    let active = true
    reviewSupportPlanPreferenceRefresh(supportPlanId, version, revision)
      .then((next) => {
        if (!active) return
        setReview(next)
        setPhase(next.outcome === 'UNCHANGED' ? 'unchanged' : 'ready')
      })
      .catch((error: unknown) => {
        if (!active) return
        setProblem(problemOf(error, false))
        setPhase('failed')
      })
    return () => {
      active = false
    }
  }, [supportPlanId, version, revision, attempt])

  useEffect(() => {
    if (phase === 'applied') status.current?.focus()
  }, [phase])

  async function apply() {
    if (applying) return
    setApplying(true)
    setProblem(undefined)
    key.current ??= crypto.randomUUID()
    try {
      const next = await applySupportPlanPreferenceRefresh(
        supportPlanId,
        version,
        revision,
        key.current,
      )
      key.current = undefined
      done.current = true
      setPhase('applied')
      onApplied(next)
      showActionToast({ title: 'Đã cập nhật hoạt động từ ngày mai' })
    } catch (error) {
      // A lost reply may still have been applied: only a definite answer frees the retry key.
      if (error instanceof ApiError && error.status && error.status < 500)
        key.current = undefined
      if (
        error instanceof ApiError &&
        error.code === 'SUPPORT_PLAN_REFRESH_UNCHANGED'
      )
        setPhase('unchanged')
      else {
        const next = problemOf(error, true)
        setProblem(next)
        if (next.blocking) setPhase('failed')
      }
    } finally {
      setApplying(false)
    }
  }

  const from = review
    ? `${review.effectiveFrom.slice(8, 10)}/${review.effectiveFrom.slice(5, 7)}`
    : ''
  let body
  if (phase === 'loading')
    body = (
      <>
        <span className="sr-only">Đang xem điều sẽ đổi từ ngày mai…</span>
        <Skeleton width="72%" height={18} />
      </>
    )
  else if (phase === 'applied')
    body = (
      <>
        <strong>Đã áp dụng lựa chọn mới</strong>
        <p>Hoạt động mới bắt đầu từ ngày mai ({from}).</p>
      </>
    )
  else if (phase === 'unchanged')
    body = <p>Hoạt động hiện tại đã phù hợp với lựa chọn mới của bạn.</p>
  else if (phase === 'ready' && review)
    body = (
      <>
        <p>
          <strong>Từ ngày mai ({from}):</strong> {diffLine(review)}
        </p>
        <p>Việc đã làm hôm nay vẫn được giữ.</p>
      </>
    )
  const remedy = problem?.remedy
  return (
    <div
      className="mb-personalization-review"
      role="group"
      aria-label="Áp dụng lựa chọn mới cho hoạt động"
      aria-busy={phase === 'loading'}
    >
      <SupportPlanIcon
        name={phase === 'applied' ? 'check_circle' : 'info'}
        size={20}
      />
      <div>
        <div role="status" ref={status} tabIndex={-1}>
          {body}
        </div>
        {/* A sibling of the status region, so an error is announced once. */}
        {problem && <p role="alert">{problem.message}</p>}
      </div>
      {phase === 'ready' && (
        <button
          type="button"
          className="btn btn-primary"
          disabled={applying}
          onClick={() => void apply()}
        >
          {applying ? 'Đang áp dụng…' : 'Áp dụng từ ngày mai'}
        </button>
      )}
      {remedy === 'retry' && phase === 'failed' && (
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => {
            setProblem(undefined)
            setPhase('loading')
            setAttempt((value) => value + 1)
          }}
        >
          Thử lại
        </button>
      )}
      {remedy === 'reload' && (
        <button
          type="button"
          className="btn btn-outline"
          disabled={reloading}
          onClick={async () => {
            setReloading(true)
            try {
              await onReload()
            } finally {
              setReloading(false)
            }
          }}
        >
          {reloading ? 'Đang tải lại…' : 'Tải lại'}
        </button>
      )}
      {remedy === 'reassess' && (
        <Link className="btn btn-outline" href={REASSESSMENT_HREF}>
          Làm bài đánh giá lại
        </Link>
      )}
      {remedy === 'upgrade' && (
        <Link
          className="btn btn-outline"
          href="/subscription"
          onClick={() => rememberUpgradeIntent()}
        >
          Nâng cấp Plus
        </Link>
      )}
    </div>
  )
}
