// Ported from mentalbridge/features/support-plan-access/plan-access.ts (planAccessFrom); keep in sync.
// The Plus gate of Mầm assist, from Consultation's own facts (`GET /api/v1/service-credits`).

/**
 * What a plan-gated screen may offer right now. `unavailable` is never FREE: an outage or incomplete answer offers
 * no upgrade.
 */
export type PlanAccessStatus =
  'loading' | 'paid' | 'free' | 'expired' | 'unavailable'

export function planAccessFrom(
  account: unknown,
): Exclude<PlanAccessStatus, 'loading'> {
  if (typeof account !== 'object' || account === null) return 'unavailable'
  const {
    entitlementState: state,
    supportPlanEnabled: enabled,
    source,
    packageCode,
  } = account as Partial<{
    entitlementState: string
    supportPlanEnabled: boolean
    source: string
    packageCode: string
  }>
  if (typeof enabled !== 'boolean') return 'unavailable'
  if (
    state === 'ACTIVE' &&
    (source === 'PAID' || source === 'DEMO') &&
    (packageCode === 'PLUS' || packageCode === 'PREMIUM') &&
    enabled
  )
    return 'paid'
  if (source === 'DEFAULT_FREE' && packageCode === 'FREE' && !enabled) {
    if (state === 'EXPIRED') return 'expired'
    if (state === 'DEFAULT_FREE') return 'free'
  }
  return 'unavailable'
}
