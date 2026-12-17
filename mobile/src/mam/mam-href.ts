import { router, type Href } from 'expo-router'

import { openCrisisSupport } from '@/crisis-support/crisis-support-open'

// The web hrefs Mầm's copy carries (shared core, kept word for word) opened on the mobile routes. The chat takes
// `?opening=`; the voice screen takes no entry params on mobile, so `?call=1` picks the screen only.
const ROUTES: Readonly<Record<string, Href>> = {
  '/journal': '/(user)/journal',
  '/ai-companion': '/(user)/ai-companion',
  '/specialists': '/(user)/specialists',
  '/subscription': '/(user)/subscription',
  '/support-plan': '/(user)/support-plan',
  '/dashboard': '/(user)/user',
  '/achievements': '/(user)/rewards',
  '/go-stress': '/(user)/go-stress',
  '/profile': '/(user)/profile',
}

/** Where a web href goes on mobile; null when it has no screen (the safety directory is the crisis sheet). */
export function mamHref(href: string): Href | null {
  const [path = '', query = ''] = href.split('?')
  if (
    path === '/ai-companion' &&
    new URLSearchParams(query).get('call') === '1'
  )
    return '/(user)/voice'
  const opening = new URLSearchParams(query).get('opening')
  if (
    path === '/ai-companion' &&
    (opening === 'FROM_JOURNAL' || opening === 'FROM_RESULT')
  )
    return { pathname: '/(user)/ai-companion', params: { opening } }
  if (
    path === '/journal' &&
    new URLSearchParams(query).get('compose') === 'guide'
  )
    return { pathname: '/(user)/journal', params: { compose: 'guide' } }
  const resource = /^\/resources\/([A-Za-z0-9-]+)$/.exec(path)
  if (resource)
    return {
      pathname: '/(user)/resources/[resourceId]',
      params: {
        resourceId: resource[1] ?? '',
        ...Object.fromEntries(new URLSearchParams(query)),
      },
    }
  return ROUTES[path] ?? null
}

/** Opens what a Mầm action points to. Unknown links do nothing rather than guess. */
export function openMamHref(href: string) {
  if (href === '/safety-directory') return openCrisisSupport()
  const target = mamHref(href)
  if (target) router.push(target)
}
