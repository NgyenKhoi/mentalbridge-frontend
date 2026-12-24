import Link from 'next/link'
import { Check } from 'lucide-react'

import type { GuidedJourney } from '@/features/assessment/api/care-contract'
import { hasRunningPlan } from './guided-continuation'

export default function GuidedJourneySteps({
  journey,
  onRetry,
}: Readonly<{ journey: GuidedJourney; onRetry: () => void }>) {
  const planStarted = hasRunningPlan(journey)
  return (
    <nav className="support-guide-steps" aria-label="Các bước sau sàng lọc">
      <ol className={planStarted ? 'plan-started' : undefined}>
        <li className="completed">
          <Link
            className="support-guide-step"
            href={
              journey.presentationEvaluationId
                ? `/assessments/results/${journey.presentationEvaluationId}`
                : '/initial-check'
            }
          >
            <span className="support-guide-step-marker">
              <Check aria-hidden="true" />
            </span>
            <span className="support-guide-step-copy">
              <strong>Kết quả</strong>
              <small>Đã xong · xem lại</small>
            </span>
          </Link>
        </li>
        <li className="active" aria-current="step">
          <span className="support-guide-step">
            <span className="support-guide-step-marker">2</span>
            <span className="support-guide-step-copy">
              <strong>Gợi ý hỗ trợ</strong>
              <small>Bạn đang ở đây</small>
            </span>
          </span>
        </li>
        {planStarted ? (
          <li className="completed">
            <Link className="support-guide-step" href="/support-plan">
              <span className="support-guide-step-marker support-guide-step-done">
                <Check aria-hidden="true" />
              </span>
              <span className="support-guide-step-copy">
                <strong>Bước tiếp theo</strong>
                <small>Đã có kế hoạch · mở kế hoạch</small>
              </span>
            </Link>
          </li>
        ) : (
          <li>
            <span className="support-guide-step">
              <span className="support-guide-step-marker">3</span>
              <span className="support-guide-step-copy">
                <strong>Bước tiếp theo</strong>
                <small>Sau khi xem gợi ý</small>
              </span>
            </span>
          </li>
        )}
      </ol>
      {journey.entitlementStatus === 'UNAVAILABLE' && (
        <p className="support-guide-steps-note" role="status">
          Chưa kiểm tra được quyền lợi gói của bạn, nên MentalBridge gợi ý bắt
          đầu với các bài tập miễn phí.{' '}
          <button type="button" onClick={onRetry}>
            Kiểm tra lại
          </button>
        </p>
      )}
    </nav>
  )
}
