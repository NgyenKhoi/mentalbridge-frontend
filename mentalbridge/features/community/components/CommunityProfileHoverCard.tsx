'use client'

import Link from 'next/link'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { MessageCircle, UserCheck, UserPlus } from 'lucide-react'

import type { CommunityAuthor } from '@/lib/community/community-validation'
import {
  acceptFriend,
  getMember,
  removeFriend,
  requestFriend,
} from '../api/browser-community-social'
import {
  COMMUNITY_FRIENDSHIP_CHANGED,
  type FriendshipState,
  type MemberProfile,
} from '../api/community-social'
import CommunityAvatar from './CommunityAvatar'
import { timeAgo } from './community-time'
import styles from './CommunityProfileHoverCard.module.css'

const OPEN_DELAY = 300
const CLOSE_DELAY = 220
const WIDTH = 320
const ROOM = 320
const GAP = 8

const RELATION: Record<FriendshipState['state'], string> = {
  SELF: 'Đây là trang của bạn',
  NONE: 'Thành viên cộng đồng',
  OUTGOING: 'Đã gửi lời mời kết bạn',
  INCOMING: 'Muốn kết bạn với bạn',
  FRIENDS: 'Thành viên cộng đồng',
}

type Place = Readonly<{
  container: HTMLElement
  left: number
  top?: number
  bottom?: number
}>

// Anchored by the edge nearest the avatar, so late content grows away from it.
function placeNear(trigger: HTMLElement): Place {
  const rect = trigger.getBoundingClientRect()
  const left = Math.max(12, Math.min(rect.left, innerWidth - WIDTH - 12))
  const below = innerHeight - rect.bottom >= ROOM || rect.top < ROOM
  return {
    // Everything outside an open modal dialog is inert, so the card lives inside it.
    container: trigger.closest('dialog') ?? document.body,
    left,
    ...(below
      ? { top: rect.bottom + GAP }
      : { bottom: innerHeight - rect.top + GAP }),
  }
}

/**
 * Pointer and keyboard-focus preview of a member. Touch keeps the plain link: the
 * member page it opens offers the same actions.
 */
export function useProfileHoverCard(author: CommunityAuthor) {
  const [place, setPlace] = useState<Place | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const later = useCallback((run: () => void, delay: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(run, delay)
  }, [])
  const keep = useCallback(() => window.clearTimeout(timer.current), [])
  const close = useCallback(() => {
    window.clearTimeout(timer.current)
    setPlace(null)
  }, [])
  const closeSoon = useCallback(
    () => later(() => setPlace(null), CLOSE_DELAY),
    [later],
  )
  const openSoon = (trigger: HTMLElement) =>
    later(() => {
      if (trigger.isConnected) setPlace(placeNear(trigger))
    }, OPEN_DELAY)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return {
    triggerProps: {
      // Moves, not enter: content sliding under a still pointer must not open a card.
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        if (place) keep()
        else if (event.pointerType !== 'touch') openSoon(event.currentTarget)
      },
      onPointerLeave: closeSoon,
      onFocus: (event: FocusEvent<HTMLElement>) => {
        if (event.currentTarget.matches(':focus-visible'))
          openSoon(event.currentTarget)
      },
      onBlur: closeSoon,
      onClick: close,
    },
    card: (
      <AnimatePresence>
        {place && (
          <HoverCard
            author={author}
            place={place}
            onKeep={keep}
            onLeave={closeSoon}
            onClose={close}
          />
        )}
      </AnimatePresence>
    ),
  }
}

function HoverCard({
  author,
  place,
  onKeep,
  onLeave,
  onClose,
}: Readonly<{
  author: CommunityAuthor
  place: Place
  onKeep: () => void
  onLeave: () => void
  onClose: () => void
}>) {
  const profileId = author.communityProfileId!
  const root = useRef<HTMLDivElement>(null)
  const [profile, setProfile] = useState<MemberProfile | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getMember(profileId).then(
      (value) => active && setProfile(value),
      () => active && setFailed(true),
    )
    return () => {
      active = false
    }
  }, [profileId, attempt])

  useEffect(() => {
    // The top layer keeps the card above dialogs and free of scroll-container clipping.
    root.current?.showPopover?.()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Escape closes this card only, not the dialog under it.
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
    const onScroll = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) onClose()
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onClose)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose])

  async function changeFriendship({ state, friendshipId }: FriendshipState) {
    setBusy(true)
    setError('')
    try {
      let next: FriendshipState = { state: 'NONE', friendshipId: null }
      if (state === 'OUTGOING') await removeFriend(friendshipId!)
      else if (state === 'INCOMING') next = await acceptFriend(friendshipId!)
      else next = await requestFriend(profileId)
      setProfile(
        (current) =>
          current && {
            ...current,
            friendship: { state: next.state, friendshipId: next.friendshipId },
          },
      )
      window.dispatchEvent(new Event(COMMUNITY_FRIENDSHIP_CHANGED))
    } catch {
      setError('Chưa cập nhật được kết bạn. Bạn thử lại nhé.')
    } finally {
      setBusy(false)
    }
  }

  const href = `/community/members/${profileId}`
  const friendship = profile?.friendship
  const posts = profile?.posts
  const latest = posts?.items.find(
    (post) => post.contentPreview && !post.sensitiveContentWarning,
  )

  const offset = place.top === undefined ? 6 : -6

  return createPortal(
    <motion.div
      ref={root}
      popover="manual"
      role="group"
      aria-label={`Giới thiệu ngắn về ${author.displayName}`}
      className={styles.root}
      style={{ left: place.left, top: place.top, bottom: place.bottom }}
      initial={{ opacity: 0, y: offset, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      onPointerEnter={onKeep}
      onPointerLeave={onLeave}
      onFocus={onKeep}
      onBlur={(event) => {
        if (!event.currentTarget.matches(':hover')) onLeave()
      }}
    >
      <div className={styles.cover} />
      <div className={styles.body}>
        <div className={styles.identity}>
          <CommunityAvatar
            displayName={author.displayName}
            avatarPreset={profile?.member.avatarPreset ?? author.avatarPreset}
            avatarImage={profile?.member.avatarImage ?? author.avatarImage}
          />
          {posts && posts.items.length > 0 && (
            <div className={styles.count}>
              {posts.hasMore && 'Hơn '}
              {posts.items.length} bài viết
            </div>
          )}
        </div>
        <div>
          <Link className={styles.name} href={href} onClick={onClose}>
            {author.displayName}
          </Link>
          {friendship && (
            <div className={styles.relation} role="status">
              {RELATION[friendship.state]}
            </div>
          )}
        </div>
        {failed ? (
          <>
            <div className={styles.error} role="alert">
              Chưa tải được thông tin thành viên này.
            </div>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => {
                  setFailed(false)
                  setAttempt((current) => current + 1)
                }}
              >
                Thử lại
              </button>
            </div>
          </>
        ) : !friendship ? (
          <div
            className={styles.loading}
            role="status"
            aria-label="Đang tải thông tin thành viên"
          >
            <i />
            <i />
            <i />
          </div>
        ) : (
          <>
            {latest && (
              <Link
                className={styles.latest}
                href={`/community/${latest.postId}`}
                onClick={onClose}
              >
                <span>
                  Bài gần nhất, {timeAgo(latest.publishedAt).toLowerCase()}
                </span>
                <div>{latest.contentPreview}</div>
              </Link>
            )}
            {error && (
              <div className={styles.error} role="alert">
                {error}
              </div>
            )}
            <div className={styles.actions}>
              {friendship.state === 'SELF' ? (
                <Link
                  className={styles.secondary}
                  href={href}
                  onClick={onClose}
                >
                  Xem trang của bạn
                </Link>
              ) : (
                <>
                  {friendship.state === 'FRIENDS' ? (
                    <div className={styles.friends}>
                      <UserCheck size={16} aria-hidden="true" /> Đã là bạn bè
                    </div>
                  ) : (
                    <button
                      type="button"
                      className={
                        friendship.state === 'OUTGOING'
                          ? styles.secondary
                          : styles.primary
                      }
                      disabled={busy}
                      onClick={() => void changeFriendship(friendship)}
                    >
                      {friendship.state === 'NONE' && !busy && (
                        <UserPlus size={16} aria-hidden="true" />
                      )}
                      {busy
                        ? 'Đang cập nhật…'
                        : friendship.state === 'NONE'
                          ? 'Kết bạn'
                          : friendship.state === 'INCOMING'
                            ? 'Chấp nhận'
                            : 'Hủy lời mời'}
                    </button>
                  )}
                  <Link
                    className={
                      friendship.state === 'FRIENDS'
                        ? styles.primary
                        : styles.secondary
                    }
                    href={`/community/messages?to=${encodeURIComponent(profileId)}`}
                    onClick={onClose}
                  >
                    <MessageCircle size={16} aria-hidden="true" /> Nhắn tin
                  </Link>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </motion.div>,
    place.container,
  )
}
