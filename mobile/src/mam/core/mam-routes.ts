// Ported from mentalbridge/features/mam/mam-routes.ts; keep in sync.
import type { MamIntent } from './mam-orchestrator'
// Route surface matrix V2 (docs/ADR_MAM_RIVE_V2_CONTRACT.md, "Route surface matrix V2"; MB-895), mapped to the
// mobile route names (`usePathname`, group segments stripped). One mode per route: FULL lives and celebrates (and
// may play the welcome), QUIET is docked with slow idle life and no travel scenes, bubbles or welcome, HIDDEN is not
// rendered. A route not listed is HIDDEN, so a new route never shows Mầm by accident.
export type MamRouteMode = 'full' | 'quiet' | 'hidden'

// Web /dashboard, /achievements, /resources, /nhin-lai.
const FULL_ROUTES = [
  /^\/user$/,
  /^\/rewards$/,
  /^\/resources$/,
  /^\/look-back$/,
]

// Community, subscription, private chat/voice/video, the standalone assessments and their results (MB-895).
// Listed even though unknown routes are HIDDEN, so the cut is explicit.
const HIDDEN_ROUTES = [
  /^\/community(-[a-z]+)?(\/.*)?$/,
  /^\/subscription(\/.*)?$/,
  /^\/appointments\/[^/]+\/(chat|video)(\/.*)?$/,
  /^\/voice(\/.*)?$/,
  /^\/call(\/.*)?$/,
  /^\/assessments(\/.*)?$/,
  /^\/assessment(\/.*)?$/,
  /^\/reassessment(\/.*)?$/,
  /^\/safety-directory(\/.*)?$/,
]

// Web /journal, /ai-companion, /support-plan, /support-guides, /appointments, /messages, /notifications,
// /profile, /specialists, /resources/[id].
// `/initial-check` is the first screening (the host maps `/assessment` without a reassessment purpose to it): Mầm
// keeps the user company through it and its result; a SAFETY result hides her again (useMamSuppress hide).
const QUIET_ROUTES = [
  /^\/initial-check$/,
  /^\/journal$/,
  /^\/ai-companion$/,
  /^\/support-plan$/,
  /^\/support-guide-history$/,
  /^\/appointments(\/[^/]+)?$/,
  /^\/messages$/,
  /^\/notifications$/,
  /^\/profile$/,
  /^\/specialists$/,
  /^\/resources\/[^/]+$/,
]

const matches = (routes: RegExp[], path: string) =>
  routes.some((route) => route.test(path))

export function mamRouteMode(pathname: string | null): MamRouteMode {
  if (!pathname) return 'hidden'
  const path =
    pathname.length > 1 && pathname.endsWith('/')
      ? pathname.slice(0, -1)
      : pathname
  if (matches(HIDDEN_ROUTES, path)) return 'hidden'
  if (matches(FULL_ROUTES, path)) return 'full'
  return matches(QUIET_ROUTES, path) ? 'quiet' : 'hidden'
}

export const isMamDockRoute = (pathname: string | null) =>
  mamRouteMode(pathname) !== 'hidden'

// Surface matrix "Automatic" column: celebrations play on FULL routes only.
export const isMamCelebrationRoute = (pathname: string | null) =>
  mamRouteMode(pathname) === 'full'

/**
 * Where Mầm may speak. She answers what the user just did on any route she is shown on (FULL or QUIET):
 * comfort, listening and encouragement play where it happened. Only a celebration needs a FULL route, except
 * one marked `quiet` (a good journal mood, on the journal page).
 */
export function mamSpeaks(
  mode: MamRouteMode,
  intent: MamIntent,
  quiet?: boolean,
) {
  return (
    mode === 'full' ||
    (mode === 'quiet' && (intent !== 'CELEBRATE' || quiet === true))
  )
}
