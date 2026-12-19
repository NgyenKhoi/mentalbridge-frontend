'use client'

import Link from 'next/link'
import { useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'

import { aiConsentHref } from './MamGuideConsent'

const subscribe = () => () => undefined
const herePath = () => window.location.pathname + window.location.search

/** Opens the AI consent section of /profile; its "Quay lại" link brings the user back to this page. */
export default function AiConsentLink({
  className,
  children = 'Mở Hồ sơ để bật',
}: Readonly<{ className?: string; children?: ReactNode }>) {
  const here = useSyncExternalStore(subscribe, herePath, () => null)
  return (
    <Link href={aiConsentHref(here)} className={className}>
      {children}
    </Link>
  )
}
