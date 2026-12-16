// Generated from web feature models by scripts/sync-web-look-back.cjs.
import type { ReassessmentSummary } from './look-back-contract'
type ReflectionSource = NonNullable<
  ReassessmentSummary['activityReflection']
>['sources'][number]

const helpRank: Record<string, number> = { VERY_HELPFUL: 2, HELPFUL: 1 }

/**
 * How many current-period activities were rated at all and how many of those were found helpful, counted over every
 * source (helpfulSources cuts to three). Null when Care has no activity reflection to read.
 */
export function helpfulCounts(summary: ReassessmentSummary) {
  const reflection = summary.activityReflection
  if (!reflection || reflection.state !== 'AVAILABLE') return null
  const current = reflection.sources.filter(
    (source) => source.period === 'CURRENT',
  )
  return {
    rated: current.filter((source) => source.helpfulness != null).length,
    helpful: current.filter(
      (source) => (helpRank[source.helpfulness ?? ''] ?? 0) > 0,
    ).length,
  }
}

/** Up to three current-period activities the user found helpful, most helpful then most recent. */
export function helpfulSources(summary: ReassessmentSummary) {
  return (summary.activityReflection?.sources ?? [])
    .filter(
      (source): source is ReflectionSource =>
        source.period === 'CURRENT' &&
        (helpRank[source.helpfulness ?? ''] ?? 0) > 0,
    )
    .sort(
      (a, b) =>
        helpRank[b.helpfulness ?? '']! - helpRank[a.helpfulness ?? '']! ||
        Date.parse(b.engagementUpdatedAt) - Date.parse(a.engagementUpdatedAt),
    )
    .slice(0, 3)
}
