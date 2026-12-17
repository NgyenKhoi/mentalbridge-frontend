import { beforeEach, describe, expect, it } from 'vitest'

import {
  claimTarget,
  clearPendingAnonymousClaim,
  hasPendingAnonymousClaim,
  savePendingAnonymousClaim,
} from './anonymous-claim'
import type { AnonymousSessionClaim } from './care-contract'

const episode = (patch: Record<string, unknown>) =>
  ({
    status: 'COMPLETED',
    phq9AssessmentId: null,
    gad7AssessmentId: null,
    supportEvaluationId: null,
    presentationEvaluationId: null,
    ...patch,
  }) as unknown as AnonymousSessionClaim['screeningEpisode']

const claim = (
  status: AnonymousSessionClaim['status'],
  screeningEpisode?: AnonymousSessionClaim['screeningEpisode'],
): AnonymousSessionClaim => ({
  status,
  profileExists: status === 'CLAIMED',
  assessments: [],
  ...(screeningEpisode ? { screeningEpisode } : {}),
})

describe('pending anonymous claim marker', () => {
  beforeEach(() => window.localStorage.clear())

  it('is absent until the user taps save, then expires with the session cap', () => {
    expect(hasPendingAnonymousClaim()).toBe(false)
    savePendingAnonymousClaim(1_000)
    expect(hasPendingAnonymousClaim(2_000)).toBe(true)
    expect(hasPendingAnonymousClaim(1_000 + 2 * 60 * 60 * 1000 + 1)).toBe(false)
    // An expired marker is dropped, not kept for a later sign-in.
    expect(hasPendingAnonymousClaim(2_000)).toBe(false)
  })

  it('never stores a token or session id', () => {
    savePendingAnonymousClaim()
    expect(Object.values(window.localStorage).join('')).toMatch(/^\d+$/)
    clearPendingAnonymousClaim()
    expect(hasPendingAnonymousClaim()).toBe(false)
  })
})

describe('claimTarget', () => {
  it('sends a missing profile to profile completion', () => {
    expect(claimTarget(claim('PROFILE_REQUIRED'))).toEqual({ kind: 'profile' })
  })

  it('opens the combined meaning when both instruments were claimed', () => {
    expect(
      claimTarget(
        claim(
          'CLAIMED',
          episode({
            phq9AssessmentId: 'a',
            gad7AssessmentId: 'b',
            presentationEvaluationId: 'eval-1',
          }),
        ),
      ),
    ).toEqual({ kind: 'combined', evaluationId: 'eval-1' })
  })

  it('asks for the missing instrument: GAD-7 after PHQ-9, PHQ-9 after GAD-7', () => {
    expect(
      claimTarget(claim('CLAIMED', episode({ phq9AssessmentId: 'a' }))),
    ).toEqual({ kind: 'remaining', instrument: 'GAD7' })
    expect(
      claimTarget(claim('CLAIMED', episode({ gad7AssessmentId: 'b' }))),
    ).toEqual({ kind: 'remaining', instrument: 'PHQ9' })
  })
})
