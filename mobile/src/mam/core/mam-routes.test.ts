// Ported from mentalbridge/features/mam/mam-routes.test.ts; keep in sync.
import {
  isMamCelebrationRoute,
  isMamDockRoute,
  mamRouteMode,
} from './mam-routes'

describe('mamRouteMode (mobile route names)', () => {
  it.each(['/user', '/user/', '/rewards', '/resources', '/look-back'])(
    'is FULL on %s',
    (path) => expect(mamRouteMode(path)).toBe('full'),
  )

  it.each([
    '/initial-check',
    '/journal',
    '/ai-companion',
    '/support-plan',
    '/support-plan/',
    '/support-guide-history',
    '/appointments',
    '/appointments/a-1',
    '/messages',
    '/notifications',
    '/profile',
    '/specialists',
    '/resources/resource-1',
  ])('is QUIET on %s', (path) => expect(mamRouteMode(path)).toBe('quiet'))

  it.each([
    '/appointments/a-1/chat',
    '/appointments/a-1/video',
    '/voice',
    '/call/a-1',
    '/assessments',
    '/assessment',
    '/reassessment',
    '/community',
    '/community-chat',
    '/community-friends',
    '/community-groups',
    '/community-member',
    '/subscription',
    '/safety-directory',
  ])('is HIDDEN on %s', (path) => expect(mamRouteMode(path)).toBe('hidden'))

  it.each([
    null,
    '/',
    '/login',
    '/support-plan/today',
    '/journal/new',
    '/resources/a/b',
    '/emotion',
    '/analytics',
    '/specialist/dashboard',
    '/something-new',
  ])('defaults to HIDDEN on %s', (path) =>
    expect(mamRouteMode(path)).toBe('hidden'),
  )
})

describe('isMamDockRoute and celebrations', () => {
  it('shows the dock in FULL and QUIET and not in HIDDEN', () => {
    expect(isMamDockRoute('/user')).toBe(true)
    expect(isMamDockRoute('/journal')).toBe(true)
    expect(isMamDockRoute('/voice')).toBe(false)
    expect(isMamDockRoute(null)).toBe(false)
  })

  it('celebrates on FULL routes only', () => {
    expect(isMamCelebrationRoute('/user')).toBe(true)
    expect(isMamCelebrationRoute('/journal')).toBe(false)
  })
})
