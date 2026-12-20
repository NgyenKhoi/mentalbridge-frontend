import { browserApiClient } from '@/lib/api/browser-client'

import type { AnonymousSessionClaim } from './care-contract'

// The marker records that the user asked to save the result (no token, no session id): Care's session
// token stays in httpOnly cookies. It is claimable only after the register form bound it to the new
// account's e-mail, so an existing account that merely logs in never picks the result up. A legacy
// numeric value (no e-mail) is "unbound". localStorage, not sessionStorage, because the e-mail
// verification link opens a new tab. Care's 2 h absolute session cap bounds the marker too.
const KEY = 'mentalbridge.anonymous-claim'
const MARKER_TTL_MS = 2 * 60 * 60 * 1000

type Marker = { expiresAt: number; email?: string }

function readMarker(now: number): Marker | null {
  try {
    const raw = window.localStorage.getItem(KEY)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      const marker =
        typeof parsed === 'number'
          ? { expiresAt: parsed }
          : (parsed as Marker | null)
      if (marker && marker.expiresAt > now) return marker
    }
    window.localStorage.removeItem(KEY)
  } catch {
    // Storage blocked or unreadable: nothing is pending.
    clearPendingAnonymousClaim()
  }
  return null
}

function writeMarker(marker: Marker) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(marker))
  } catch {
    // Storage blocked: the user can still redo the check after signing in.
  }
}

/** "Create account to save the result" was clicked: pending, but not yet claimable. */
export function savePendingAnonymousClaim(now = Date.now()) {
  writeMarker({ expiresAt: now + MARKER_TTL_MS })
}

/** Registration succeeded: only this e-mail may claim. No-op without a pending marker. */
export function bindPendingAnonymousClaim(email: string, now = Date.now()) {
  const marker = readMarker(now)
  if (marker) writeMarker({ ...marker, email: email.trim().toLowerCase() })
}

// One-shot flag the Google callback sets only when it has just created the account.
const NEW_GOOGLE_ACCOUNT_COOKIE = 'mb_new_google_account'
const NEW_GOOGLE_ACCOUNT = 'google-new-account'

/** A brand-new Google account binds a pending marker the way registration does. */
function adoptNewGoogleAccount(now: number) {
  try {
    if (!document.cookie.split('; ').includes(`${NEW_GOOGLE_ACCOUNT_COOKIE}=1`))
      return
    document.cookie = `${NEW_GOOGLE_ACCOUNT_COOKIE}=; Max-Age=0; Path=/`
  } catch {
    return
  }
  const marker = readMarker(now)
  if (marker && !marker.email)
    writeMarker({ ...marker, email: NEW_GOOGLE_ACCOUNT })
}

/** A marker bound to the account that registered from the result screen. */
export function hasPendingAnonymousClaim(now = Date.now()) {
  adoptNewGoogleAccount(now)
  return Boolean(readMarker(now)?.email)
}

/** The login that may claim is the one with the e-mail the marker was bound to. */
export function canClaimAnonymousResult(email: string, now = Date.now()) {
  return readMarker(now)?.email === email.trim().toLowerCase()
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
