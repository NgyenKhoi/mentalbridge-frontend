'use client'

import { ChevronRight } from 'lucide-react'
import Link from 'next/link'
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { Disclosure } from '@/components/ui/Disclosure'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import type {
  AdaptiveReviewConfirmation,
  NativeSupportPlanReplacementReview,
  SupportPlanV3,
} from '../api/support-plan-contract'
import SupportPlanMamReview from '../components/SupportPlanMamReview'
import AdaptiveReview from './AdaptiveReview'
import { SettingDialog } from './ProposalPreview'
import { dayLabel } from './TodayPanel'
import { REASSESSMENT_HREF, type ReviewPreference } from './workspace-links'
import { planActions, replacementDiff } from './workspace-model'

type Props = Readonly<{
  plan: SupportPlanV3
  replacement?: SupportPlanV3
  review?: NativeSupportPlanReplacementReview
  busy: boolean
  dirty: boolean
  reviewOpen: boolean
  /** The last failed plan command; it shows inside the adjust dialog while that is open, so its reason is seen. */
  error?: ReactNode
  /** Global Mầm presentation: the review explanation opens inline. */
  mamReview?: boolean
  /** Option kind the adaptive review shows first. */
  preferKind?: ReviewPreference
  schedule: ReactNode
  preferences: ReactNode
  history: ReactNode
  onApplied: (result: AdaptiveReviewConfirmation) => Promise<void> | void
  onDiscardDraft: () => Promise<void> | void
  onRefreshPlan: () => Promise<void> | void
  onProposeReplacement: () => void
  onReviewReplacement: () => void
  onConfirmReplacement: () => void
  onDiscardReplacement: () => void
  onTogglePause: () => void
  onEnd: () => void
}>

/** Every change to the live plan happens in one dialog, opened on the part the user picked. */
type Section = 'schedule' | 'preferences' | 'alternatives'

const SECTIONS: readonly { id: Section; label: string }[] = [
  { id: 'schedule', label: 'Lịch và thời lượng' },
  { id: 'preferences', label: 'Điều ưu tiên' },
  { id: 'alternatives', label: 'Phương án khác' },
]

const reviewOutcome = {
  CURRENT_PLAN_VALID_ALTERNATIVES_AVAILABLE:
    'Có một phương án khác phù hợp. Kế hoạch hiện tại vẫn ổn nếu bạn muốn giữ.',
  CURRENT_PLAN_NOT_ADMISSIBLE:
    'Kế hoạch hiện tại không còn phù hợp với kết quả mới nhất. Bạn có thể chuyển sang phương án mới.',
  CURRENT_PLAN_VALID_NO_BETTER_ALTERNATIVE:
    'Phương án mới chưa khác kế hoạch hiện tại. Bạn cứ tiếp tục như đang làm.',
} as const

function AdjustRow({
  title,
  meta,
  onOpen,
}: Readonly<{
  title: string
  meta: string
  onOpen: () => void
}>) {
  return (
    <button
      type="button"
      className="mbw-adjust-row"
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <span>
        <strong>{title}</strong>
        <small>{meta}</small>
      </span>
      <ChevronRight size={20} aria-hidden="true" />
    </button>
  )
}

export default function AdjustPanel({
  plan,
  replacement,
  review,
  busy,
  dirty,
  reviewOpen,
  error,
  mamReview,
  preferKind,
  schedule,
  preferences,
  history,
  onApplied,
  onDiscardDraft,
  onRefreshPlan,
  onProposeReplacement,
  onReviewReplacement,
  onConfirmReplacement,
  onDiscardReplacement,
  onTogglePause,
  onEnd,
}: Props) {
  const cycle = plan.cycle
  const locked = busy || dirty
  const dirtyReasonId = useId()
  const due = cycle?.state === 'REVIEW_DUE'
  const [reviewShown, setReviewShown] = useState(reviewOpen || due)
  const [wasDue, setWasDue] = useState(due)
  const { confirm } = useFeedback()
  const dialogTitleId = useId()
  const tabsId = useId()
  const [section, setSection] = useState<Section | null>(null)
  // The closing dialog keeps its last part on screen until it is gone.
  const [shown, setShown] = useState<Section>('schedule')
  if (section && section !== shown) setShown(section)
  const [awaitingProposal, setAwaitingProposal] = useState(false)
  const [wasBusy, setWasBusy] = useState(busy)
  const tabRefs = useRef<Partial<Record<Section, HTMLButtonElement | null>>>({})
  if (due !== wasDue) {
    // Open the review when the plan becomes due while this tab is shown.
    setWasDue(due)
    if (due) setReviewShown(true)
  }
  // Only the plan asked for here opens the alternatives; a draft a review option prepares is compared inside the review.
  if (awaitingProposal && replacement) {
    setAwaitingProposal(false)
    setSection('alternatives')
  } else if (busy !== wasBusy) {
    setWasBusy(busy)
    if (!busy && !replacement) setAwaitingProposal(false)
  }

  function propose() {
    setAwaitingProposal(true)
    onProposeReplacement()
  }

  /** Leaving a part with unsaved edits drops them, so ask first. */
  async function leave(next: Section | null) {
    if (
      dirty &&
      !(await confirm({
        title: 'Bỏ thay đổi chưa lưu?',
        description: 'Những gì bạn vừa chọn sẽ không được giữ.',
        confirmLabel: 'Bỏ thay đổi',
        cancelLabel: 'Tiếp tục chỉnh',
      }))
    )
      return false
    setSection(next)
    return true
  }

  function tabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const offsets: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 }
    const jump: Record<string, number> = { Home: 0, End: SECTIONS.length - 1 }
    if (!(event.key in offsets) && !(event.key in jump)) return
    event.preventDefault()
    const target =
      event.key in jump
        ? jump[event.key]
        : (index + offsets[event.key] + SECTIONS.length) % SECTIONS.length
    const next = SECTIONS[target].id
    void leave(next).then((moved) => moved && tabRefs.current[next]?.focus())
  }

  const reviewNode = (
    <AdaptiveReview
      plan={plan}
      locked={locked}
      prefer={preferKind}
      pendingDraft={replacement}
      onApplied={onApplied}
      onDiscardDraft={onDiscardDraft}
      onRefreshPlan={onRefreshPlan}
      onProposeReplacement={propose}
      onOpenAlternatives={() => setSection('alternatives')}
      onAdjust={() => setSection('schedule')}
    />
  )
  const reviewDisclosure = (
    <Disclosure
      id="mbw-review"
      summary="Xem lại kế hoạch"
      open={reviewShown || undefined}
      onToggle={(event) => setReviewShown(event.currentTarget.open)}
    >
      {reviewShown && reviewNode}
    </Disclosure>
  )
  // What matters now: a review that is due, or its invite with the date.
  const inviteDay =
    cycle && ['IN_PROGRESS', 'PAUSED', 'REVIEW_DUE'].includes(cycle.state)
      ? dayLabel(cycle.reviewDueOn)
      : ''
  const showNow = due || Boolean(inviteDay)
  const active = plan.status === 'ACTIVE'
  const midCycle = plan.representationMode === 'NATIVE_V3'

  const actionCount = planActions(plan).length
  return (
    <div className="mbw-adjust">
      {!section && error}
      {dirty && !section && (
        <p className="mbw-inline-alert" role="status">
          Hãy lưu hoặc hoàn tác thay đổi đang dở trước khi chọn việc khác.
        </p>
      )}
      {showNow && (
        <section
          className="mbw-tile mbw-nowcard"
          aria-labelledby="mbw-now-title"
        >
          <h2 id="mbw-now-title">
            {due
              ? 'Đã đến lúc xem lại kế hoạch'
              : `Lời mời xem lại: ${inviteDay}`}
          </h2>
          {due ? (
            <div id="mbw-review">{reviewNode}</div>
          ) : (
            <>
              <p>
                Bạn chọn giữ, đổi hoặc thử phương án khác. Kế hoạch không đổi
                cho đến khi bạn chọn.
              </p>
              {reviewDisclosure}
            </>
          )}
        </section>
      )}
      <div className="mbw-adjust-groups">
        <section className="mbw-adjust-group" aria-labelledby="mbw-group-cycle">
          <h3 id="mbw-group-cycle">Tùy chỉnh chu kỳ</h3>
          <div className="mbw-row-list">
            {!showNow && reviewDisclosure}
            <AdjustRow
              title="Lịch và thời lượng"
              meta={
                cycle
                  ? `${actionCount} hoạt động · chu kỳ ${cycle.lengthDays} ngày`
                  : `${actionCount} hoạt động`
              }
              onOpen={() => setSection('schedule')}
            />
            <AdjustRow
              title="Điều bạn muốn ưu tiên"
              meta="Chọn điều bạn muốn tập trung"
              onOpen={() => setSection('preferences')}
            />
            <AdjustRow
              title="Phương án khác"
              meta={
                replacement
                  ? 'Có phương án mới chờ bạn xem'
                  : 'Dựa trên bài đánh giá lại gần nhất'
              }
              onOpen={() => setSection('alternatives')}
            />
          </div>
        </section>

        <section
          className="mbw-adjust-group"
          aria-labelledby="mbw-group-support"
        >
          <h3 id="mbw-group-support">Hỗ trợ và quản lý</h3>
          <div className="mbw-row-list">
            <Disclosure
              summary="Hỗ trợ từ chuyên gia"
              meta="Bạn tự chọn và đặt lịch"
            >
              <p>
                Bạn tự chọn chuyên gia và tự xác nhận lịch hẹn. Kế hoạch không
                tự đặt lịch.
              </p>
              <Link className="mbw-secondary" href="/specialists">
                Tìm chuyên gia
              </Link>
            </Disclosure>
            <Disclosure summary="Các kế hoạch trước" meta="Các chu kỳ đã qua">
              {history}
            </Disclosure>
            <Disclosure
              summary="Tạm dừng hoặc kết thúc"
              meta={plan.status === 'PAUSED' ? 'Đang tạm dừng' : 'Khi cần nghỉ'}
            >
              <p>Tạm dừng khi bạn cần nghỉ, tiếp tục lúc nào cũng được.</p>
              {dirty && (
                <p id={dirtyReasonId} className="mbw-quiet">
                  Lưu hoặc bỏ thay đổi đang dở trước khi tiếp tục.
                </p>
              )}
              <div className="mbw-actions">
                <button
                  type="button"
                  className="mbw-secondary"
                  disabled={locked}
                  aria-describedby={dirty ? dirtyReasonId : undefined}
                  onClick={onTogglePause}
                >
                  {plan.status === 'PAUSED'
                    ? 'Tiếp tục kế hoạch'
                    : 'Tạm dừng kế hoạch'}
                </button>
                <button
                  type="button"
                  className="mbw-text-button"
                  disabled={locked}
                  aria-describedby={dirty ? dirtyReasonId : undefined}
                  onClick={onEnd}
                >
                  Kết thúc kế hoạch
                </button>
              </div>
            </Disclosure>
          </div>
        </section>
      </div>
      <SettingDialog
        open={section !== null}
        title="Điều chỉnh kế hoạch"
        titleId={dialogTitleId}
        onClose={() => void leave(null)}
      >
        <div
          className="mbw-tabs mbw-adjust-tabs"
          role="tablist"
          aria-label="Phần muốn điều chỉnh"
        >
          {SECTIONS.map((item, index) => (
            <button
              key={item.id}
              ref={(node) => {
                tabRefs.current[item.id] = node
              }}
              type="button"
              role="tab"
              id={`${tabsId}-${item.id}`}
              aria-controls={`${tabsId}-panel`}
              aria-selected={shown === item.id}
              tabIndex={shown === item.id ? 0 : -1}
              className={shown === item.id ? 'is-active' : undefined}
              onClick={() => shown !== item.id && void leave(item.id)}
              onKeyDown={(event) => tabKey(event, index)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div
          id={`${tabsId}-panel`}
          role="tabpanel"
          tabIndex={0}
          aria-labelledby={`${tabsId}-${shown}`}
          className="mbw-adjust-section"
          key={shown}
        >
          {shown === 'schedule' && (
            <>
              <p className="mbw-quiet">
                {active
                  ? 'Lịch mới áp dụng từ ngày mai. Việc hôm nay và những gì bạn đã làm giữ nguyên.'
                  : 'Hãy tiếp tục kế hoạch trước khi đổi lịch.'}
              </p>
              {schedule}
            </>
          )}
          {shown === 'preferences' && (
            <>
              <p className="mbw-quiet">
                {midCycle
                  ? 'Nếu lựa chọn mới làm đổi hoạt động, bạn sẽ xem trước và có thể áp dụng từ ngày mai.'
                  : 'Thay đổi này áp dụng từ chu kỳ kế tiếp. Chu kỳ đang chạy giữ nguyên.'}
              </p>
              {preferences}
            </>
          )}
          {shown === 'alternatives' && (
            <>
              <p className="mbw-quiet">
                Phương án dựa trên bài đánh giá lại gần nhất. Kế hoạch hiện tại
                không đổi cho đến khi bạn xác nhận.
              </p>
              <Alternatives
                plan={plan}
                replacement={replacement}
                review={review}
                mamReview={mamReview}
                busy={busy}
                locked={locked}
                dirty={dirty}
                onProposeReplacement={propose}
                onReviewReplacement={onReviewReplacement}
                onConfirmReplacement={onConfirmReplacement}
                onDiscardReplacement={onDiscardReplacement}
              />
            </>
          )}
          {section && error}
        </div>
      </SettingDialog>
    </div>
  )
}

function Alternatives({
  plan,
  replacement,
  review,
  mamReview,
  busy,
  locked,
  dirty,
  onProposeReplacement,
  onReviewReplacement,
  onConfirmReplacement,
  onDiscardReplacement,
}: Readonly<{
  plan: SupportPlanV3
  replacement?: SupportPlanV3
  review?: NativeSupportPlanReplacementReview
  mamReview?: boolean
  busy: boolean
  locked: boolean
  dirty: boolean
  onProposeReplacement: () => void
  onReviewReplacement: () => void
  onConfirmReplacement: () => void
  onDiscardReplacement: () => void
}>) {
  const reasonId = useId()
  const describedBy = dirty ? reasonId : undefined
  const dirtyReason = dirty && (
    <p id={reasonId} className="mbw-quiet">
      Lưu hoặc bỏ thay đổi đang dở trước khi tiếp tục.
    </p>
  )
  if (!replacement)
    return (
      <>
        <p>
          Chưa có phương án mới. Phương án được lập từ bài đánh giá lại gần
          nhất, và bạn xem trước khi áp dụng.
        </p>
        {dirtyReason}
        <div className="mbw-actions">
          <button
            type="button"
            className="mbw-secondary"
            disabled={locked}
            aria-describedby={describedBy}
            onClick={onProposeReplacement}
          >
            {busy ? 'Đang lập phương án…' : 'Xem phương án mới'}
          </button>
          <Link className="mbw-text-link" href={REASSESSMENT_HREF}>
            Làm bài đánh giá lại trước
          </Link>
        </div>
      </>
    )

  const diff = replacementDiff(plan, replacement)
  const sameAsNow =
    review?.outcome === 'CURRENT_PLAN_VALID_NO_BETTER_ALTERNATIVE'
  const outcome = (
    <p role="status">{review ? reviewOutcome[review.outcome] : ''}</p>
  )
  return (
    <div className="mbw-replacement">
      <div className="mbw-review-note">
        <p>
          <strong>{diff.summary}</strong>
        </p>
      </div>
      <ul
        className="mbw-activity-rows"
        aria-label="Hoạt động trong phương án mới"
      >
        {diff.next.map((item) => (
          <li key={item.actionId}>
            <span>{item.title}</span>
            <small>{item.kept ? 'Giữ nguyên' : 'Mới'}</small>
          </li>
        ))}
      </ul>
      {diff.removed.length > 0 && (
        <p className="mbw-quiet">
          Không còn trong phương án mới: {diff.removed.join(', ')}.
        </p>
      )}
      {/* Always mounted so the outcome is announced when it arrives. */}
      {mamReview ? (
        <SupportPlanMamReview review={review}>{outcome}</SupportPlanMamReview>
      ) : (
        outcome
      )}
      {dirtyReason}
      <div className="mbw-actions mbw-detail-actions">
        <button
          type="button"
          className="mbw-text-button"
          disabled={busy}
          onClick={onDiscardReplacement}
        >
          Không dùng phương án này
        </button>
        {review ? (
          <button
            type="button"
            className="mbw-primary"
            disabled={locked || sameAsNow}
            // The outcome line above says why an unchanged option cannot replace the plan.
            aria-describedby={describedBy}
            onClick={onConfirmReplacement}
          >
            {busy ? 'Đang chuyển…' : 'Chuyển sang phương án mới'}
          </button>
        ) : (
          <button
            type="button"
            className="mbw-primary"
            disabled={locked}
            aria-describedby={describedBy}
            onClick={onReviewReplacement}
          >
            {busy ? 'Đang kiểm tra…' : 'Kiểm tra phương án này'}
          </button>
        )}
      </div>
    </div>
  )
}
