import type {
  ReassessmentContext,
  ReassessmentSummary,
} from './api/care-contract'

/** The summary was composed from this retake's own PHQ-9 and GAD-7. */
export const summaryCoversRetake = (
  summary: ReassessmentSummary,
  context: ReassessmentContext,
) =>
  summary.screening.trends.every(
    (trend) =>
      trend.current.assessmentId ===
      (trend.instrument === 'PHQ9'
        ? context.phq9AssessmentId
        : context.gad7AssessmentId),
  )
