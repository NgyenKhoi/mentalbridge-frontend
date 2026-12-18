import { notificationDestination } from './notification-link'
import type { NotificationAction } from './notification-contract'
import { targetId, notification } from './notification-fixtures'
import { notificationSchema } from './notification-contract'

const userDestination = (action: NotificationAction | null) =>
  notificationDestination(action, 'USER')
const specialistDestination = (action: NotificationAction | null) =>
  notificationDestination(action, 'SPECIALIST')

it('opens the appointment attached to a validated reminder', () => {
  const item = notificationSchema.parse(
    notification({
      kind: 'APPOINTMENT',
      action: {
        type: 'OPEN_APPOINTMENT',
        href: `/appointments/${targetId}`,
        targetId,
      },
    }),
  )
  expect(userDestination(item.action)).toEqual({
    pathname: '/(user)/appointments',
    params: { appointmentId: targetId },
  })
  expect(
    userDestination({
      type: 'OPEN_APPOINTMENT',
      href: '/appointments',
      targetId,
    }),
  ).toBeNull()
})

it.each([
  ['OPEN_COMMUNITY_CONVERSATION', 'conversations', 'conversationId'],
  ['OPEN_COMMUNITY_REQUEST', 'requests', 'requestId'],
  ['OPEN_COMMUNITY_INVITATION', 'invitations', 'invitationId'],
] as const)(
  'maps %s only for the exact published target descriptor',
  (type, segment, param) => {
    const href = `/community/chat/${segment}/${targetId}`
    expect(userDestination({ type, href, targetId })).toEqual({
      pathname: '/(user)/community-chat',
      params: { [param]: targetId },
    })
    for (const invalid of [
      `https://evil.invalid${href}`,
      `${href}?actor=other`,
      `${href}#private`,
      `${href}/../other`,
      `/community/chat/wrong/${targetId}`,
    ])
      expect(userDestination({ type, href: invalid, targetId })).toBeNull()
    expect(userDestination({ type, href, targetId: null })).toBeNull()
    expect(
      userDestination({
        type,
        href: href.replace(targetId, 'bad'),
        targetId: 'bad',
      }),
    ).toBeNull()
  },
)
it.each([
  'COMMUNITY_MESSAGE',
  'COMMUNITY_REQUEST',
  'COMMUNITY_INVITATION',
  'ASSESSMENT_RESULT_AVAILABLE',
  'SUPPORT_GUIDE_AVAILABLE',
  'ACCOUNT_STATUS',
] as const)(
  'accepts current canonical notification kind %s without opening arbitrary descriptors',
  (kind) => {
    expect(notificationSchema.safeParse(notification({ kind })).success).toBe(
      true,
    )
  },
)
it('keeps unsupported specialist and support-guide actions closed on the USER consumer', () => {
  expect(
    userDestination({
      type: 'OPEN_SPECIALIST_APPOINTMENTS',
      href: '/specialist/appointments',
      targetId: null,
    }),
  ).toBeNull()
  expect(
    userDestination({
      type: 'OPEN_SUPPORT_GUIDE',
      href: `/support-guides/${targetId}`,
      targetId,
    }),
  ).toBeNull()
})
it.each([
  ['OPEN_MESSAGES', '/messages', '/(specialist)/messages'],
  [
    'OPEN_SPECIALIST_APPOINTMENTS',
    '/specialist/appointments',
    '/(specialist)/appointments',
  ],
] as const)(
  'maps %s to the exact installed SPECIALIST destination',
  (type, href, pathname) => {
    expect(specialistDestination({ type, href, targetId: null })).toEqual({
      pathname,
    })
  },
)
it.each([
  { type: 'OPEN_JOURNAL', href: '/journal', targetId: null },
  { type: 'OPEN_APPOINTMENTS', href: '/appointments', targetId: null },
  { type: 'OPEN_RESOURCES', href: '/resources', targetId: null },
  {
    type: 'OPEN_RESOURCE',
    href: `/resources/${targetId}`,
    targetId,
  },
] satisfies NotificationAction[])(
  'keeps USER-only action $type closed on the SPECIALIST consumer',
  (action) => expect(specialistDestination(action)).toBeNull(),
)
it.each([
  'https://evil.invalid/specialist/appointments',
  '//evil.invalid/specialist/appointments',
  '/specialist/appointments?owner=other',
  '/specialist/appointments#private',
  '/specialist/appointments/../messages',
  '/appointments',
])('rejects malformed or mismatched SPECIALIST link %s', (href) => {
  expect(
    specialistDestination({
      type: 'OPEN_SPECIALIST_APPOINTMENTS',
      href,
      targetId: null,
    }),
  ).toBeNull()
})
it('rejects a target identity on targetless SPECIALIST actions', () => {
  expect(
    specialistDestination({
      type: 'OPEN_SPECIALIST_APPOINTMENTS',
      href: '/specialist/appointments',
      targetId,
    }),
  ).toBeNull()
  expect(
    specialistDestination({
      type: 'OPEN_MESSAGES',
      href: '/messages',
      targetId,
    }),
  ).toBeNull()
})
it('maps OPEN_APPOINTMENT only for the exact published appointment path', () => {
  const type = 'OPEN_APPOINTMENT' as const
  const href = `/appointments/${targetId}`
  expect(userDestination({ type, href, targetId })).toEqual({
    pathname: '/(user)/appointments',
    params: { appointmentId: targetId },
  })
  for (const invalid of [
    { type, href: '/appointments', targetId },
    { type, href, targetId: null },
    { type, href: `${href}?x=1`, targetId },
    { type, href: '/appointments/bad', targetId: 'bad' },
  ])
    expect(userDestination(invalid)).toBeNull()
  expect(specialistDestination({ type, href, targetId })).toBeNull()
  const appointment = notification({
    kind: 'APPOINTMENT',
    action: { type, href, targetId },
  })
  expect(notificationSchema.safeParse(appointment).success).toBe(true)
})
it.each([
  ['OPEN_JOURNAL', '/journal', '/(user)/journal'],
  ['OPEN_MESSAGES', '/messages', '/(user)/messages'],
  ['OPEN_APPOINTMENTS', '/appointments', '/(user)/appointments'],
  ['OPEN_RESOURCES', '/resources', '/(user)/resources'],
  ['OPEN_ASSESSMENTS', '/assessments', '/(user)/assessment'],
] as const)(
  'maps %s to an installed mobile destination',
  (type, href, pathname) => {
    expect(userDestination({ type, href, targetId: null })).toEqual({
      pathname,
    })
  },
)
it('maps only exact targeted resource and Community paths', () => {
  expect(
    userDestination({
      type: 'OPEN_RESOURCE',
      targetId,
      href: `/resources/${targetId}`,
    }),
  ).toEqual({
    pathname: '/(user)/resources/[resourceId]',
    params: { resourceId: targetId },
  })
  expect(
    userDestination({
      type: 'OPEN_COMMUNITY_POST',
      targetId,
      href: `/community/${targetId}`,
    }),
  ).toEqual({ pathname: '/(user)/community', params: { postId: targetId } })
})
it.each([
  'https://evil.invalid/journal',
  '//evil.invalid',
  'javascript:alert(1)',
  '/journal?actor=other',
  '/journal#private',
  '/%6aournal',
  '/journal/../messages',
  '/messages',
])('rejects malformed or mismatched link %s', (href) => {
  expect(
    userDestination({ type: 'OPEN_JOURNAL', href, targetId: null }),
  ).toBeNull()
})
it.each([
  { type: 'OPEN_JOURNAL', href: '/journal', targetId },
  { type: 'OPEN_RESOURCE', href: `/resources/${targetId}`, targetId: null },
  {
    type: 'OPEN_RESOURCE',
    href: '/resources/33333333-3333-4333-8333-333333333333',
    targetId,
  },
] satisfies NotificationAction[])('rejects target identity drift', (action) =>
  expect(userDestination(action)).toBeNull(),
)
it('does not invent a destination for a null action', () =>
  expect(userDestination(null)).toBeNull())
it('maps OPEN_SUPPORT_PLAN only for the exact targetless /support-plan path, USER only', () => {
  const type = 'OPEN_SUPPORT_PLAN' as const
  const action = { type, href: '/support-plan', targetId: null }
  expect(userDestination(action)).toEqual({ pathname: '/(user)/support-plan' })
  for (const invalid of [
    { type, href: '/support-plan', targetId },
    { type, href: '/support-plan/x', targetId: null },
    { type, href: '/support-plan?x=1', targetId: null },
    { type, href: '/support-guide', targetId: null },
  ])
    expect(userDestination(invalid)).toBeNull()
  expect(specialistDestination(action)).toBeNull()
  const reminder = notification({ kind: 'SUPPORT_PLAN_DAILY_REMINDER', action })
  expect(notificationSchema.safeParse(reminder).success).toBe(true)
})
it('accepts the achievement and post-removed notices and maps their targetless actions, USER only', () => {
  const cases = [
    {
      kind: 'ACHIEVEMENT_EARNED' as const,
      type: 'OPEN_ACHIEVEMENTS' as const,
      href: '/achievements',
      pathname: '/(user)/rewards',
    },
    {
      kind: 'COMMUNITY_POST_REMOVED' as const,
      type: 'OPEN_COMMUNITY_GUIDELINES' as const,
      href: '/terms',
      pathname: '/(user)/community-guidelines',
    },
  ]
  for (const { kind, type, href, pathname } of cases) {
    const action = { type, href, targetId: null }
    expect(
      notificationSchema.safeParse(notification({ kind, action })).success,
    ).toBe(true)
    expect(userDestination(action)).toEqual({ pathname })
    expect(userDestination({ ...action, targetId })).toBeNull()
    expect(userDestination({ ...action, href: `${href}/x` })).toBeNull()
    expect(specialistDestination(action)).toBeNull()
  }
})
