import { describe, expect, it } from 'vitest'

import { hasCurrentConsent } from './consent'

const decision = {
  decisionId: '123e4567-e89b-42d3-a456-426614174000',
  consentType: 'AI_PROCESSING' as const,
  policyVersion: 'shared-v1',
  granted: true,
  decidedAt: '2026-12-01T00:00:00Z',
}

describe('hasCurrentConsent', () => {
  it('counts only a granted decision of the asked type on the current version', () => {
    expect(hasCurrentConsent([decision], 'AI_PROCESSING', 'shared-v1')).toBe(
      true,
    )
    expect(hasCurrentConsent([decision], 'PRIVACY_POLICY', 'shared-v1')).toBe(
      false,
    )
    expect(hasCurrentConsent([decision], 'AI_PROCESSING', 'shared-v2')).toBe(
      false,
    )
    expect(
      hasCurrentConsent(
        [{ ...decision, granted: false }],
        'AI_PROCESSING',
        'shared-v1',
      ),
    ).toBe(false)
  })
})
