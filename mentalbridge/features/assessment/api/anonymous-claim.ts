import { browserApiClient } from '@/lib/api/browser-client'

import type { AnonymousSessionClaim } from './care-contract'

// The marker only records that the user asked to save the result (no token, no session id):
// Care's session token stays in httpOnly cookies. localStorage, not sessionStorage, because the
// e-mail verification link opens a new tab. Care's 2 h absolute session cap bounds the marker too.
const KEY = 'mentalbridge.anonymous-claim'
const MARKER_TTL_MS = 2 * 60 * 60 * 1000

export function savePendingAnonymousClaim(now = Date.now()) {
  try {
    window.localStorage.setItem(KEY, String(now + MARKER_TTL_MS))
  } catch {
    // Storage blocked: the user can still redo the check after signing in.
  }
}

export function hasPendingAnonymousClaim(now = Date.now()) {
  try {
    const expiresAt = Number(window.localStorage.getItem(KEY))
    if (Number.isFinite(expiresAt) && expiresAt > now) return true
    window.localStorage.removeItem(KEY)
  } catch {
    // Storage blocked: nothing is pending.
  }
  return false
}

export function clearPendingAnonymousClaim() {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // Nothing to clear.
  }
}

/** The BFF reads the anonymous session cookies and the signed-in session; the body is empty. */
export async function claimAnonymousSession() {
  return (
    await browserApiClient.post<AnonymousSessionClaim>(
      '/care/anonymous-assessments/claim',
    )
  ).data
}

export type ClaimTarget =
  | Readonly<{ kind: 'profile' }>
  | Readonly<{ kind: 'combined'; evaluationId: string }>
  | Readonly<{ kind: 'remaining'; instrument: 'PHQ9' | 'GAD7' }>

/** Where the user continues after Care's answer; Care's own episode decides, never the client. */
export function claimTarget(claim: AnonymousSessionClaim): ClaimTarget {
  if (claim.status === 'PROFILE_REQUIRED') return { kind: 'profile' }
  const episode = claim.screeningEpisode
  if (episode?.presentationEvaluationId)
    return { kind: 'combined', evaluationId: episode.presentationEvaluationId }
  return {
    kind: 'remaining',
    instrument: episode?.phq9AssessmentId ? 'GAD7' : 'PHQ9',
  }
}
