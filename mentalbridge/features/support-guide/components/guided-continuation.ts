import type { GuidedJourney } from '@/features/assessment/api/care-contract'
import type { SupportGuide } from '../api/support-guide-contract'

export type GuideContinuation = Readonly<{
  href: string
  label: string
  professional?: boolean
}>

export function isCurrentJourneyGuide(
  journey: GuidedJourney | null,
  guide: SupportGuide,
) {
  return journey?.supportGuideId === guide.supportGuideId
}

export type GuideReturnContext = Readonly<{
  historical?: boolean
  resultEvaluationId?: string
}>

export function guideReturnQuery(
  guide: SupportGuide,
  context: GuideReturnContext = {},
) {
  const query = new URLSearchParams({
    from: 'support-guide',
    supportGuideId: guide.supportGuideId,
  })
  if (context.historical) query.set('guideHistory', '1')
  if (context.historical && context.resultEvaluationId)
    query.set('resultEvaluationId', context.resultEvaluationId)
  return query.toString()
}

export function guideReturnHref(
  supportGuideId: string,
  context: GuideReturnContext = {},
) {
  if (!context.historical) return `/support-guides/${supportGuideId}`
  const query = new URLSearchParams({ from: 'screening-history' })
  if (context.resultEvaluationId)
    query.set('resultEvaluationId', context.resultEvaluationId)
  return `/support-guides/${supportGuideId}?${query}`
}

// nextAction can be REVIEW_SAFETY_SUPPORT/FIND_SPECIALIST while a plan exists, so saved-plan
// state comes from currentSupportPlanId (ACTIVE/PAUSED, else the current DRAFT).
export function hasSavedPlan(journey: GuidedJourney) {
  return (
    journey.currentSupportPlanId !== null ||
    journey.nextAction === 'OPEN_CURRENT_PLAN'
  )
}

// shortcut: the payload carries no plan status; REVIEW_PLAN_DRAFT is the only draft signal, so a
// draft hidden behind a safety/specialist action reads as running. Upgrade when Care exposes status.
export function hasRunningPlan(journey: GuidedJourney) {
  return hasSavedPlan(journey) && journey.nextAction !== 'REVIEW_PLAN_DRAFT'
}

export function guideContinuation(
  journey: GuidedJourney,
  guide: SupportGuide,
  planReviewDue = false,
): GuideContinuation | null {
  switch (journey.nextAction) {
    case 'REVIEW_SAFETY_SUPPORT':
      return null
    case 'FIND_SPECIALIST':
      return {
        href: `/specialists?${guideReturnQuery(guide)}`,
        label: 'Tìm chuyên gia phù hợp',
        professional: true,
      }
    case 'OPEN_CURRENT_PLAN':
      // A plan whose review is due continues into that review: switch to the plan this Guide suggests, or keep or adjust it
      // when the suggestion would not change it.
      if (planReviewDue)
        return {
          href: '/support-plan?review=open',
          label: 'Đổi kế hoạch theo gợi ý mới',
        }
      return { href: '/support-plan', label: 'Tiếp tục kế hoạch hiện tại' }
    case 'REVIEW_PLAN_DRAFT':
      return { href: '/support-plan', label: 'Xem lại kế hoạch đang soạn' }
    case 'START_PLAN_PROPOSAL':
      return {
        href: '/support-plan',
        label: 'Tiếp tục với kế hoạch hỗ trợ',
      }
    default:
      return guide.resources.length > 0
        ? {
            href: '#support-guide-resources',
            label: 'Khám phá bài tập phù hợp',
          }
        : { href: '/resources', label: 'Khám phá thư viện tài nguyên' }
  }
}
