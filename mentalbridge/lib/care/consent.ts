import type { ConsentDecision } from '@/features/assessment/api/care-contract'

/** Consent is a legal gate: only a granted decision of this type on the current policy version counts. */
export function hasCurrentConsent(
  decisions: readonly ConsentDecision[],
  consentType: ConsentDecision['consentType'],
  policyVersion: string,
) {
  return decisions.some(
    (decision) =>
      decision.consentType === consentType &&
      decision.policyVersion === policyVersion &&
      decision.granted,
  )
}
