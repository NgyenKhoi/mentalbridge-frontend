import { beforeEach, describe, expect, it } from 'vitest'

import {
  bindPendingAnonymousClaim,
  canClaimAnonymousResult,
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

  it('binds an unbound marker only when the Google callback flagged a new account', () => {
    savePendingAnonymousClaim(1_000)
    expect(hasPendingAnonymousClaim(2_000)).toBe(false)

    document.cookie = 'mb_new_google_account=1; Path=/'
    expect(hasPendingAnonymousClaim(2_000)).toBe(true)
    expect(document.cookie).not.toContain('mb_new_google_account=1')
    expect(canClaimAnonymousResult('member@example.com', 2_000)).toBe(false)

    clearPendingAnonymousClaim()
    document.cookie = 'mb_new_google_account=1; Path=/'
    expect(hasPendingAnonymousClaim(2_000)).toBe(false)
    document.cookie = 'mb_new_google_account=; Max-Age=0; Path=/'
  })

  it('is absent until the user taps save, then expires with the session cap', () => {
    expect(hasPendingAnonymousClaim()).toBe(false)
    savePendingAnonymousClaim(1_000)
    bindPendingAnonymousClaim('member@example.com', 1_000)
    expect(hasPendingAnonymousClaim(2_000)).toBe(true)
    expect(hasPendingAnonymousClaim(1_000 + 2 * 60 * 60 * 1000 + 1)).toBe(false)
    // An expired marker is dropped, not kept for a later sign-in.
    expect(hasPendingAnonymousClaim(2_000)).toBe(false)
  })

  it('is not claimable until registration binds it to the new account e-mail', () => {
    savePendingAnonymousClaim(1_000)
    expect(hasPendingAnonymousClaim(2_000)).toBe(false)
    expect(canClaimAnonymousResult('member@example.com', 2_000)).toBe(false)
    // An unbound marker survives so registration can still bind it.
    bindPendingAnonymousClaim(' Member@Example.com ', 2_000)
    expect(hasPendingAnonymousClaim(3_000)).toBe(true)
    expect(canClaimAnonymousResult('MEMBER@example.com', 3_000)).toBe(true)
    expect(canClaimAnonymousResult('other@example.com', 3_000)).toBe(false)
    expect(hasPendingAnonymousClaim(1_000 + 2 * 60 * 60 * 1000 + 1)).toBe(false)
  })

  it('binds nothing without a pending marker, and treats the legacy numeric marker as unbound', () => {
    bindPendingAnonymousClaim('member@example.com')
    expect(window.localStorage.length).toBe(0)
    window.localStorage.setItem(
      'mentalbridge.anonymous-claim',
      String(Date.now() + 60_000),
    )
    expect(hasPendingAnonymousClaim()).toBe(false)
    expect(canClaimAnonymousResult('member@example.com')).toBe(false)
    window.localStorage.setItem('mentalbridge.anonymous-claim', 'garbage')
    expect(hasPendingAnonymousClaim()).toBe(false)
    expect(window.localStorage.length).toBe(0)
  })

  it('never stores a token or session id', () => {
    savePendingAnonymousClaim()
    bindPendingAnonymousClaim('member@example.com')
    expect(
      Object.keys(JSON.parse(Object.values(window.localStorage).join(''))),
    ).toEqual(['expiresAt', 'email'])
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
