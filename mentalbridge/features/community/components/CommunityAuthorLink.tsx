'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import type { CommunityAuthor } from '@/lib/community/community-validation'
import { useProfileHoverCard } from './CommunityProfileHoverCard'
import styles from './CommunitySocial.module.css'

type Props = Readonly<{
  author: CommunityAuthor
  children?: ReactNode
  className?: string
}>

export default function CommunityAuthorLink(props: Props) {
  const { author, children } = props
  // Anonymous and deleted authors have no profile to link to or preview.
  if (author.state !== 'ACTIVE' || !author.communityProfileId)
    return <>{children ?? author.displayName}</>
  return <MemberLink {...props} />
}

function MemberLink({ author, children, className }: Props) {
  const { triggerProps, card } = useProfileHoverCard(author)
  return (
    <>
      <Link
        className={className ?? styles.authorLink}
        href={`/community/members/${author.communityProfileId}`}
        // The name beside an avatar is the same link: one tab stop, read once.
        {...(children ? { tabIndex: -1, 'aria-hidden': true } : {})}
        {...triggerProps}
      >
        {children ?? author.displayName}
      </Link>
      {card}
    </>
  )
}
