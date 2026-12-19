import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { GuidedJourney } from '@/features/assessment/api/care-contract'
import GuidedJourneySteps from './GuidedJourneySteps'

const journey = (
  nextAction: GuidedJourney['nextAction'],
  currentSupportPlanId: string | null = null,
): GuidedJourney => ({
  journeyPolicyVersion: 'mb-guided-journey-v1',
  stage: 'GUIDE_READY',
  assessmentInProgress: false,
  episodeId: null,
  episodeCompletedAt: null,
  presentationEvaluationId: null,
  supportGuideId: null,
  nextAction,
  currentSupportPlanId,
  entitlementStatus: 'NOT_REQUIRED',
  latestScreening: null,
})

describe('GuidedJourneySteps', () => {
  it('shows step 3 as the next step before a plan exists', () => {
    render(
      <GuidedJourneySteps
        journey={journey('START_PLAN_PROPOSAL')}
        onRetry={() => {}}
      />,
    )

    expect(screen.getByText('Sau khi xem gợi ý')).toBeVisible()
    expect(
      screen.queryByRole('link', { name: /Bước tiếp theo/ }),
    ).not.toBeInTheDocument()
  })

  it('completes step 3 and links to the plan once a plan is running', () => {
    render(
      <GuidedJourneySteps
        journey={journey('OPEN_CURRENT_PLAN')}
        onRetry={() => {}}
      />,
    )

    expect(
      screen.getByRole('link', { name: /Bước tiếp theo/ }),
    ).toHaveAttribute('href', '/support-plan')
    expect(screen.queryByText('Sau khi xem gợi ý')).not.toBeInTheDocument()
  })

  it.each(['REVIEW_SAFETY_SUPPORT', 'FIND_SPECIALIST'] as const)(
    'completes step 3 for a saved plan even when Care prioritises %s',
    (action) => {
      render(
        <GuidedJourneySteps
          journey={journey(action, '50000000-0000-4000-8000-000000000668')}
          onRetry={() => {}}
        />,
      )

      expect(
        screen.getByRole('link', { name: /Bước tiếp theo/ }),
      ).toHaveAttribute('href', '/support-plan')
    },
  )

  it('keeps step 3 open while the saved plan is still a draft', () => {
    render(
      <GuidedJourneySteps
        journey={journey(
          'REVIEW_PLAN_DRAFT',
          '50000000-0000-4000-8000-000000000668',
        )}
        onRetry={() => {}}
      />,
    )

    expect(screen.getByText('Sau khi xem gợi ý')).toBeVisible()
  })
})
