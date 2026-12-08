'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Clock,
  FileText,
  Heart,
  Headphones,
  MessageSquare,
  MoreHorizontal,
  Play,
  Share2,
  ShieldCheck,
  Sprout,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ApiError } from '@/lib/api/api-error'
import {
  acceptFriend,
  getMember,
  removeFriend,
  requestFriend,
} from '../api/browser-community-social'
import {
  blockCommunityProfile,
  COMMUNITY_PROFILE_CHANGED,
  getCommunityTopics,
  type CommunityTopic,
} from '../api/browser-community'
import type { MemberProfile } from '../api/community-social'
import { useCommunityFriends } from './useCommunityFriends'
import {
  getResourceCatalogue,
  type PublicResourceSummary,
} from '@/features/resources/api/browser-resources'
import { localDate } from '@/features/resources/model/resource-experience'
import CommunityAvatar from './CommunityAvatar'
import CommunityCommentsDialog from './CommunityCommentsDialog'
import CommunityPostCard, { type CommunityFeedPost } from './CommunityPostCard'
import { useOwnCommunityAvatar } from './useOwnCommunityAvatar'
import CommunityEditProfileDialog, {
  type CustomProfileMetadata,
} from './CommunityEditProfileDialog'
import styles from './CommunityMemberProfile.module.css'

const COVER_GRADIENTS: Record<string, string> = {
  forest: 'linear-gradient(135deg, #0e2a22 0%, #174236 45%, #10342b 100%)',
  ocean: 'linear-gradient(135deg, #0f2027 0%, #203a43 50%, #2c5364 100%)',
  twilight: 'linear-gradient(135deg, #24243e 0%, #302b63 50%, #0f0c29 100%)',
  sunset: 'linear-gradient(135deg, #3a1c28 0%, #4a2835 50%, #23121b 100%)',
}

type TabFilter = 'ALL' | 'VIDEO' | 'REFLECTION' | 'QUOTES'

function renderResourceCategoryIcon(category: string) {
  switch (category) {
    case 'BREATHING':
      return <Clock size={16} />
    case 'MEDITATION':
      return <Sprout size={16} />
    case 'JOURNALING':
      return <FileText size={16} />
    default:
      return <Heart size={16} />
  }
}

function readStoredCustomProfile(id: string): CustomProfileMetadata | null {
  if (typeof window === 'undefined' || !id) return null
  try {
    const raw = localStorage.getItem(
      `mentalbridge:community-profile-custom:${id}`,
    )
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export default function CommunityMemberProfile({
  profileId,
}: {
  profileId: string
}) {
  const [profile, setProfile] = useState<MemberProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Real friends data
  const friends = useCommunityFriends('accepted')

  // Real resources data
  const [resources, setResources] = useState<PublicResourceSummary[]>([])
  const [resourcesLoading, setResourcesLoading] = useState(true)

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    getResourceCatalogue(controller.signal)
      .then((catalogue) => {
        if (active) {
          setResources(catalogue.items)
          setResourcesLoading(false)
        }
      })
      .catch(() => {
        if (active) setResourcesLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [])

  // Filter & tab bar state
  const [activeTab, setActiveTab] = useState<TabFilter>('ALL')
  const [sortOrder, setSortOrder] = useState<'recent' | 'popular'>('recent')

  // Discussion / comment dialog
  const [discussion, setDiscussion] = useState<{
    postId: string
    authorName: string
  } | null>(null)
  const [discussionOpen, setDiscussionOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement | null>(null)

  // Edit profile dialog state & custom metadata
  const [editProfileOpen, setEditProfileOpen] = useState(false)
  const [customProfileVersion, setCustomProfileVersion] = useState(0)
  const customProfile =
    customProfileVersion >= 0 ? readStoredCustomProfile(profileId) : null

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const toastTimeoutRef = useRef<number | null>(null)

  // Friendship action management
  const [friendBusy, setFriendBusy] = useState(false)
  const [unfriendConfirm, setUnfriendConfirm] = useState(false)
  const [blockConfirm, setBlockConfirm] = useState(false)
  const blockBusy = useRef(false)
  const [moreMenuOpen, setMoreMenuOpen] = useState(false)
  const moreMenuRef = useRef<HTMLDivElement>(null)
  const moreTriggerRef = useRef<HTMLButtonElement>(null)
  const router = useRouter()

  // Same post card as the home feed: topic labels and the reply avatar.
  const ownAvatar = useOwnCommunityAvatar()
  const [topics, setTopics] = useState<CommunityTopic[]>([])
  useEffect(() => {
    let active = true
    getCommunityTopics()
      .then((value) => {
        if (active) setTopics(value)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])
  const generation = useRef(0)

  const showToast = useCallback((msg: string) => {
    if (toastTimeoutRef.current) window.clearTimeout(toastTimeoutRef.current)
    setToastMessage(msg)
    toastTimeoutRef.current = window.setTimeout(() => {
      setToastMessage(null)
    }, 3500)
  }, [])

  const load = useCallback(
    async (cursor?: string) => {
      const current = ++generation.current
      setLoading(true)
      setError('')
      try {
        const page = await getMember(profileId, cursor)
        if (generation.current === current)
          setProfile((old) =>
            cursor && old
              ? {
                  ...page,
                  posts: {
                    ...page.posts,
                    items: [
                      ...old.posts.items,
                      ...page.posts.items.filter(
                        (item) =>
                          !old.posts.items.some(
                            (previous) => previous.postId === item.postId,
                          ),
                      ),
                    ],
                  },
                }
              : page,
          )
      } catch (cause) {
        if (generation.current !== current) return
        if (
          cause instanceof ApiError &&
          (cause.status === 404 || cause.status === 403)
        ) {
          setProfile(null)
          setError('Trang cá nhân này hiện không khả dụng.')
        } else {
          setError('Chưa tải được trang cá nhân. Bạn có thể thử lại.')
        }
      } finally {
        if (generation.current === current) setLoading(false)
      }
    },
    [profileId],
  )

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => {
      window.clearTimeout(timer)
      generation.current += 1
    }
  }, [load])

  useEffect(() => {
    const handleProfileChanged = () => {
      setCustomProfileVersion((v) => v + 1)
      void load()
    }
    window.addEventListener(COMMUNITY_PROFILE_CHANGED, handleProfileChanged)
    return () => {
      window.removeEventListener(
        COMMUNITY_PROFILE_CHANGED,
        handleProfileChanged,
      )
    }
  }, [load])

  // Handle friendship mutations
  async function handleFriendAction(action: 'request' | 'accept' | 'remove') {
    if (friendBusy || !profile) return
    setFriendBusy(true)
    try {
      if (action === 'remove') {
        if (profile.friendship.friendshipId) {
          await removeFriend(profile.friendship.friendshipId)
        }
        setProfile((prev) =>
          prev
            ? { ...prev, friendship: { state: 'NONE', friendshipId: null } }
            : prev,
        )
        showToast('Đã dừng kết nối đồng hành.')
      } else if (action === 'accept') {
        if (profile.friendship.friendshipId) {
          const res = await acceptFriend(profile.friendship.friendshipId)
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  friendship: {
                    state: res.state,
                    friendshipId: res.friendshipId,
                  },
                }
              : prev,
          )
          showToast(
            `Đã trở thành bạn đồng hành cùng ${profile.member.displayName}!`,
          )
        }
      } else {
        const res = await requestFriend(profileId)
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                friendship: {
                  state: res.state,
                  friendshipId: res.friendshipId,
                },
              }
            : prev,
        )
        showToast(`Đã gửi lời mời đồng hành đến ${profile.member.displayName}.`)
      }
    } catch {
      showToast('Thao tác kết nối chưa thành công, vui lòng thử lại sau.')
    } finally {
      setFriendBusy(false)
    }
  }

  function updatePost(
    postId: string,
    change: (post: CommunityFeedPost) => CommunityFeedPost | null,
  ) {
    setProfile((current) =>
      current
        ? {
            ...current,
            posts: {
              ...current.posts,
              items: current.posts.items.flatMap((item) => {
                if (item.postId !== postId) return [item]
                const next = change(item)
                return next ? [next] : []
              }),
            },
          }
        : current,
    )
  }

  // Share profile link
  async function handleShareProfile() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      showToast('Đã sao chép liên kết trang cá nhân vào khay nhớ tạm.')
    } catch {
      showToast('Chưa sao chép được liên kết, hãy thử lại.')
    }
  }

  async function handleBlockMember() {
    if (blockBusy.current) return
    blockBusy.current = true
    const name = profile?.member.displayName ?? 'thành viên này'
    try {
      await blockCommunityProfile(profileId)
      showToast(`Đã chặn ${name}.`)
      router.push('/community')
    } catch (cause) {
      showToast(
        cause instanceof ApiError &&
          (cause.status === 401 || cause.status === 403)
          ? 'Phiên đăng nhập đã hết hạn, hãy đăng nhập lại.'
          : 'Chưa chặn được thành viên này, vui lòng thử lại.',
      )
    } finally {
      blockBusy.current = false
    }
  }

  useEffect(() => {
    if (!moreMenuOpen) return
    const close = (event: MouseEvent) => {
      if (!moreMenuRef.current?.contains(event.target as Node))
        setMoreMenuOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [moreMenuOpen])

  // Dynamic stats & filtering calculated from REAL data (NO mock data)
  const realPosts = profile?.posts.items ?? []
  const videoPostsCount = realPosts.filter((p) =>
    p.media?.some((m) => m.type === 'VIDEO'),
  ).length
  const reflectionPostsCount = realPosts.length - videoPostsCount
  const totalReactionsCount = realPosts.reduce(
    (sum, p) => sum + (p.counts?.reactions ?? 0) + (p.counts?.comments ?? 0),
    0,
  )
  const totalFriendsCount = friends.items.length

  const filteredPosts = realPosts
    .filter((post) => {
      const hasVideo = post.media?.some((m) => m.type === 'VIDEO')
      if (activeTab === 'VIDEO') return hasVideo
      if (activeTab === 'REFLECTION') return !hasVideo
      if (activeTab === 'QUOTES') return false
      return true
    })
    .sort((a, b) => {
      if (sortOrder === 'popular') {
        return (
          b.counts.reactions +
          b.counts.comments -
          (a.counts.reactions + a.counts.comments)
        )
      }
      return (
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
      )
    })

  const audioResource = resources.find(
    (r) => r.category === 'MEDITATION' || r.category === 'BREATHING',
  )

  // Handle slug for display
  const userSlug = (profile?.member.displayName ?? 'khoi')
    .toLowerCase()
    .replace(/\s+/g, '')

  return (
    <div className={styles.container}>
      {/* 1. Top Navigation & Privacy Notice */}
      <nav className={styles.topNav} aria-label="Điều hướng trang cá nhân">
        <Link className={styles.backLink} href="/community">
          <ArrowLeft size={16} /> Bảng tin cộng đồng
        </Link>
        <div className={styles.privacyNotice}>
          <span className={styles.privacyDot} aria-hidden="true" />
          <span>
            Không gian an toàn riêng tư • Chỉ hiển thị với nhóm bạn đồng hành
          </span>
        </div>
      </nav>

      {/* 2. Companion Mode Alert Banner */}
      {profile && (
        <div className={styles.companionBanner} role="note">
          <div className={styles.companionBannerLeft}>
            <div className={styles.companionIconCircle} aria-hidden="true">
              <ShieldCheck size={16} />
            </div>
            <div className={styles.companionBannerText}>
              <strong>Chế độ bạn đồng hành:</strong>{' '}
              {profile.friendship.state === 'SELF'
                ? 'Bạn đang trong không gian trang cá nhân của chính mình. Mọi tương tác đều được diễn ra trong không gian an lành & thấu cảm.'
                : `Bạn đang ghé thăm trang cá nhân của ${profile.member.displayName}. Mọi tương tác đều được diễn ra trong không gian an lành & thấu cảm.`}
            </div>
          </div>
        </div>
      )}

      {/* State Feedback */}
      {error && (
        <div
          className={styles.profilePostCard}
          role="alert"
          style={{ textAlign: 'center' }}
        >
          <p>{error}</p>
          <button
            className={`${styles.btnAction} ${styles.btnCompanion}`}
            onClick={() => void load()}
          >
            Thử lại
          </button>
        </div>
      )}

      {loading && !profile && (
        <div
          className={styles.profilePostCard}
          role="status"
          style={{ textAlign: 'center', padding: '3rem 1rem' }}
        >
          <Sprout
            size={28}
            style={{ color: '#2a9d8f', animation: 'spin 2s linear infinite' }}
          />
          <p style={{ marginTop: 12, color: 'var(--ink-soft)' }}>
            Đang tải không gian trang cá nhân…
          </p>
        </div>
      )}

      {profile && (
        <>
          {/* 3. Hero Profile Card */}
          <section
            className={styles.heroCard}
            aria-label="Thông tin người dùng"
          >
            {/* Top Cover Banner */}
            <div
              className={styles.coverBanner}
              style={
                customProfile?.coverImage
                  ? {
                      backgroundImage: `url(${customProfile.coverImage})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }
                  : {
                      background:
                        COVER_GRADIENTS[
                          customProfile?.coverTheme || 'forest'
                        ] || COVER_GRADIENTS.forest,
                    }
              }
            >
              {/* Organic wave contours overlay */}
              <svg
                className={styles.coverWaves}
                viewBox="0 0 1000 240"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M0 120C150 70 320 180 500 130C680 80 850 160 1000 100V240H0V120Z"
                  fill="white"
                />
                <path
                  d="M0 170C200 110 380 200 600 150C800 100 900 190 1000 160V240H0V170Z"
                  fill="white"
                  opacity="0.5"
                />
              </svg>

              <div className={styles.coverQuote}>
                <Sprout size={14} />
                <span>
                  &ldquo;Nuôi dưỡng sự bình an từ những điều chân thật
                  nhất&rdquo;
                </span>
              </div>
            </div>

            {/* Hero Body */}
            <div className={styles.heroBody}>
              {/* Avatar & Action Buttons Row */}
              <div className={styles.avatarAndActionsRow}>
                <div className={styles.avatarContainer}>
                  <CommunityAvatar
                    displayName={profile.member.displayName}
                    avatarPreset={profile.member.avatarPreset}
                    avatarImage={profile.member.avatarImage}
                  />
                  <div
                    className={styles.verifiedCheckBadge}
                    title="Thành viên đã xác thực an toàn"
                  >
                    <Check size={16} strokeWidth={3} />
                  </div>
                </div>

                <div className={styles.heroActionsGroup}>
                  {/* Friendship state button */}
                  {profile.friendship.state === 'SELF' && (
                    <button
                      type="button"
                      className={`${styles.btnAction} ${styles.btnCompanion}`}
                      onClick={() => setEditProfileOpen(true)}
                    >
                      Chỉnh sửa danh tính
                    </button>
                  )}
                  {profile.friendship.state === 'FRIENDS' && (
                    <button
                      className={`${styles.btnAction} ${styles.btnCompanion}`}
                      disabled={friendBusy}
                      onClick={() => setUnfriendConfirm(true)}
                    >
                      <UserCheck size={16} /> Đang đồng hành ⌵
                    </button>
                  )}
                  {profile.friendship.state === 'NONE' && (
                    <button
                      className={`${styles.btnAction} ${styles.btnCompanion}`}
                      disabled={friendBusy}
                      onClick={() => void handleFriendAction('request')}
                    >
                      <UserPlus size={16} /> Thêm bạn đồng hành
                    </button>
                  )}
                  {profile.friendship.state === 'INCOMING' && (
                    <>
                      <button
                        className={`${styles.btnAction} ${styles.btnEncourage}`}
                        disabled={friendBusy}
                        onClick={() => void handleFriendAction('accept')}
                      >
                        <Check size={16} /> Chấp nhận kết bạn
                      </button>
                      <button
                        className={`${styles.btnAction} ${styles.btnCompanion}`}
                        disabled={friendBusy}
                        onClick={() => void handleFriendAction('remove')}
                      >
                        Từ chối
                      </button>
                    </>
                  )}
                  {profile.friendship.state === 'OUTGOING' && (
                    <button
                      className={`${styles.btnAction} ${styles.btnCompanion}`}
                      disabled={friendBusy}
                      onClick={() => void handleFriendAction('remove')}
                    >
                      Đã gửi lời mời ⏳
                    </button>
                  )}

                  {/* Only visitors see the messaging link */}
                  {profile.friendship.state !== 'SELF' && (
                    <>
                      <Link
                        className={`${styles.btnAction} ${styles.btnEncourage}`}
                        href={`/community/messages?to=${profileId}`}
                      >
                        <MessageSquare size={16} /> Nhắn tin an lành
                      </Link>
                    </>
                  )}

                  {/* More options menu */}
                  <div
                    style={{ position: 'relative' }}
                    ref={moreMenuRef}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape' && moreMenuOpen) {
                        setMoreMenuOpen(false)
                        moreTriggerRef.current?.focus()
                      }
                    }}
                  >
                    <button
                      ref={moreTriggerRef}
                      className={styles.btnIcon}
                      aria-label="Thao tác khác"
                      aria-haspopup="menu"
                      aria-expanded={moreMenuOpen}
                      onClick={() => setMoreMenuOpen((v) => !v)}
                    >
                      <MoreHorizontal size={17} />
                    </button>
                    {moreMenuOpen && (
                      <div className={styles.moreMenu} role="menu">
                        <button
                          type="button"
                          role="menuitem"
                          className={styles.moreMenuItem}
                          onClick={() => {
                            setMoreMenuOpen(false)
                            handleShareProfile()
                          }}
                        >
                          Sao chép liên kết trang
                        </button>
                        {profile.friendship.state !== 'SELF' && (
                          <button
                            type="button"
                            role="menuitem"
                            className={`${styles.moreMenuItem} ${styles.moreMenuItemDanger}`}
                            onClick={() => {
                              setMoreMenuOpen(false)
                              setBlockConfirm(true)
                            }}
                          >
                            Chặn thành viên này
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Share profile button */}
                  <button
                    className={styles.btnIcon}
                    aria-label="Chia sẻ trang cá nhân"
                    onClick={handleShareProfile}
                  >
                    <Share2 size={17} />
                  </button>
                </div>
              </div>

              {/* User Bio and Badges */}
              <div className={styles.userMetaSection}>
                {/* Only what the member chose: no badge or mood without data behind it. */}
                {customProfile?.energyStatus && (
                  <div className={styles.statusPillsRow}>
                    <div className={styles.pillOnline}>
                      <span className={styles.greenDot} aria-hidden="true" />
                      <span>{customProfile.energyStatus}</span>
                    </div>
                  </div>
                )}

                <div className={styles.nameAndHandleRow}>
                  <h1 className={styles.profileName}>
                    {profile.member.displayName}
                  </h1>
                  <span className={styles.profileHandle}>
                    {customProfile?.handle || `@${userSlug}_mentalpeace`}
                  </span>
                </div>

                {customProfile?.bio && (
                  <p className={styles.profileBio}>{customProfile.bio}</p>
                )}
              </div>
            </div>

            {/* 4. Stats card: real counts only. */}
            <div className={styles.statsContainer}>
              <div className={styles.statColumn}>
                <div className={styles.statHeader}>
                  <FileText size={14} />
                  <span>BÀI VIẾT & CHIÊM NGHIỆM</span>
                </div>
                <div className={styles.statMainValue}>
                  <span>{realPosts.length}</span>
                  <span className={styles.statSubLabel}>bài đăng</span>
                </div>
              </div>

              <div className={styles.statColumn}>
                <div className={styles.statHeader}>
                  <Heart size={14} />
                  <span>LỜI ĐỘNG VIÊN NHẬN</span>
                </div>
                <div className={styles.statMainValue}>
                  <span>{totalReactionsCount}</span>
                  <span className={styles.statSubLabel}>lời hồi âm</span>
                </div>
              </div>

              <div className={styles.statColumn}>
                <div className={styles.statHeader}>
                  <Users size={14} />
                  <span>BẠN CÙNG ĐỒNG HÀNH</span>
                </div>
                <div className={styles.statMainValue}>
                  <span>{totalFriendsCount}</span>
                  <span className={styles.statSubLabel}>tâm hồn kết nối</span>
                </div>
              </div>
            </div>
          </section>

          {/* 5. Filter & Tab Bar */}
          <div className={styles.filterBar}>
            <div className={styles.filterTabsList} role="tablist">
              <button
                className={`${styles.tabPill} ${
                  activeTab === 'ALL' ? styles.tabPillActive : ''
                }`}
                onClick={() => setActiveTab('ALL')}
                role="tab"
                aria-selected={activeTab === 'ALL'}
              >
                <span>Tất cả bài viết</span>
                <span className={styles.pillBadgeCount}>
                  {realPosts.length}
                </span>
              </button>

              <button
                className={`${styles.tabPill} ${
                  activeTab === 'VIDEO' ? styles.tabPillActive : ''
                }`}
                onClick={() => setActiveTab('VIDEO')}
                role="tab"
                aria-selected={activeTab === 'VIDEO'}
              >
                <span>Video & Khoảnh khắc</span>
                <span className={styles.pillBadgeCount}>{videoPostsCount}</span>
              </button>

              <button
                className={`${styles.tabPill} ${
                  activeTab === 'REFLECTION' ? styles.tabPillActive : ''
                }`}
                onClick={() => setActiveTab('REFLECTION')}
                role="tab"
                aria-selected={activeTab === 'REFLECTION'}
              >
                <span>Bài viết chiêm nghiệm</span>
                <span className={styles.pillBadgeCount}>
                  {reflectionPostsCount}
                </span>
              </button>

              <button
                className={`${styles.tabPill} ${
                  activeTab === 'QUOTES' ? styles.tabPillActive : ''
                }`}
                onClick={() => setActiveTab('QUOTES')}
                role="tab"
                aria-selected={activeTab === 'QUOTES'}
              >
                <span>Trích dẫn yêu thích</span>
              </button>
            </div>

            <div className={styles.sortDropdownWrapper}>
              <span>Sắp xếp:</span>
              <select
                className={styles.sortSelect}
                value={sortOrder}
                onChange={(e) =>
                  setSortOrder(e.target.value as 'recent' | 'popular')
                }
              >
                <option value="recent">Gần đây nhất ⌵</option>
                <option value="popular">Tương tác nhiều nhất ⌵</option>
              </select>
            </div>
          </div>

          {/* 6. Main Two-Column Layout */}
          <div className={styles.contentGrid}>
            {/* Left Column: Posts Feed */}
            <div className={styles.postsFeedColumn}>
              {/* 1. Real posts from profile */}
              {filteredPosts.map((post) => (
                <CommunityPostCard
                  key={post.postId}
                  post={post}
                  topics={topics}
                  ownAvatar={ownAvatar}
                  onOpenComments={(button) => {
                    trigger.current = button
                    setDiscussion({
                      postId: post.postId,
                      authorName: post.author.displayName,
                    })
                    setDiscussionOpen(true)
                  }}
                  onInteractionsChange={(viewerState, reactions) =>
                    updatePost(post.postId, (item) => ({
                      ...item,
                      viewerState,
                      counts: { ...item.counts, reactions },
                    }))
                  }
                  onHidden={() => updatePost(post.postId, () => null)}
                  onCommentCreated={() =>
                    updatePost(post.postId, (item) => ({
                      ...item,
                      counts: {
                        ...item.counts,
                        comments: item.counts.comments + 1,
                      },
                    }))
                  }
                />
              ))}

              {filteredPosts.length === 0 && (
                <div
                  className={styles.profilePostCard}
                  style={{ textAlign: 'center', padding: '3rem 1rem' }}
                >
                  <Sprout
                    size={32}
                    style={{ color: '#2a9d8f', marginBottom: 12, opacity: 0.8 }}
                  />
                  <p
                    style={{
                      margin: 0,
                      fontWeight: 600,
                      color: 'var(--ink, #10201c)',
                    }}
                  >
                    Chưa có bài viết nào trong mục này
                  </p>
                  <span
                    style={{
                      fontSize: '0.8125rem',
                      color: 'var(--ink-soft, #556b64)',
                      marginTop: 4,
                      display: 'block',
                    }}
                  >
                    Các chia sẻ và bài viết chiêm nghiệm sẽ xuất hiện tại đây
                    khi được đăng tải.
                  </span>
                </div>
              )}

              {/* Load More Button */}
              {profile.posts.nextCursor && (
                <button
                  className={`${styles.btnAction} ${styles.btnCompanion}`}
                  style={{ alignSelf: 'center', marginTop: 12 }}
                  disabled={loading}
                  onClick={() =>
                    void load(profile.posts.nextCursor ?? undefined)
                  }
                >
                  {loading ? 'Đang tải…' : 'Xem thêm bài viết'}
                </button>
              )}
            </div>

            {/* Right Column: Sidebar Widgets */}
            <aside
              className={styles.sidebarWidgetsColumn}
              aria-label="Gắn kết đồng hành"
            >
              {/* Widget 1: Shared connection items from REAL RESOURCES */}
              <div className={styles.profileWidgetCard}>
                <div className={styles.widgetHeader}>
                  <div className={styles.widgetTitle}>
                    <Sprout size={16} style={{ color: '#2a9d8f' }} />
                    <span>Gắn kết & Tài nguyên thực hành</span>
                  </div>
                  <span className={styles.widgetBadge}>
                    {resources.length > 0
                      ? `${Math.min(resources.length, 3)} tài nguyên`
                      : 'Tài nguyên'}
                  </span>
                </div>

                {resourcesLoading ? (
                  <div className={styles.emptyWidgetState}>
                    <span>Đang tải tài nguyên đồng hành…</span>
                  </div>
                ) : resources.length > 0 ? (
                  <div className={styles.connectionItemsList}>
                    {resources.slice(0, 3).map((res) => (
                      <Link
                        key={res.id}
                        href={`/resources/${res.id}`}
                        className={`${styles.connectionItem} ${styles.connectionItemLink}`}
                        title={`Thực hành: ${res.title}`}
                      >
                        <div className={styles.connectionItemIcon}>
                          {renderResourceCategoryIcon(res.category)}
                        </div>
                        <div className={styles.connectionItemText}>
                          <strong>{res.title}</strong>
                          <span>{res.summary}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className={styles.emptyWidgetState}>
                    <span>Chưa có tài nguyên để gợi ý lúc này.</span>
                    <Link href="/resources" className={styles.widgetLink}>
                      Mở Tài nguyên
                    </Link>
                  </div>
                )}
              </div>

              {/* Widget 2: Companions List from REAL FRIENDS */}
              <div className={styles.profileWidgetCard}>
                <div className={styles.widgetHeader}>
                  <div className={styles.widgetTitle}>
                    <Heart size={16} style={{ color: '#e76f51' }} />
                    <span>Bạn đồng hành cùng {profile.member.displayName}</span>
                  </div>
                  <Link href="/community/friends" className={styles.widgetLink}>
                    Xem tất cả ({friends.items.length})
                  </Link>
                </div>

                {friends.loading ? (
                  <div className={styles.emptyWidgetState}>
                    <span>Đang tải bạn đồng hành…</span>
                  </div>
                ) : friends.items.length === 0 ? (
                  <div className={styles.emptyWidgetState}>
                    <Users
                      size={22}
                      style={{
                        color: '#2a9d8f',
                        opacity: 0.7,
                        marginBottom: 6,
                      }}
                    />
                    <p
                      style={{
                        margin: 0,
                        fontSize: '0.8125rem',
                        fontWeight: 500,
                        color: 'var(--ink, #10201c)',
                      }}
                    >
                      Chưa có bạn đồng hành kết nối
                    </p>
                    <Link
                      href="/community/friends"
                      style={{
                        marginTop: 6,
                        fontSize: '0.75rem',
                        color: '#2a9d8f',
                        fontWeight: 600,
                        textDecoration: 'none',
                      }}
                    >
                      Khám phá kết nối mới →
                    </Link>
                  </div>
                ) : (
                  <div className={styles.companionUsersList}>
                    {friends.items.slice(0, 3).map((friend) => (
                      <div
                        key={friend.friendshipId}
                        className={styles.companionUserRow}
                      >
                        <div className={styles.companionUserLeft}>
                          <CommunityAvatar
                            displayName={friend.peer.displayName}
                            avatarPreset={friend.peer.avatarPreset}
                            avatarImage={friend.peer.avatarImage}
                          />
                          <div className={styles.companionUserMeta}>
                            <Link
                              href={`/community/members/${friend.peer.communityProfileId}`}
                              style={{
                                color: 'inherit',
                                textDecoration: 'none',
                              }}
                            >
                              <strong>{friend.peer.displayName}</strong>
                            </Link>
                            <span>Bạn đồng hành</span>
                          </div>
                        </div>
                        <Link
                          href={`/community/messages?to=${friend.peer.communityProfileId}`}
                          className={styles.btnChatSmall}
                          title={`Nhắn tin cho ${friend.peer.displayName}`}
                          aria-label={`Nhắn tin cho ${friend.peer.displayName}`}
                        >
                          <MessageSquare size={15} aria-hidden="true" />
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Widget 3: resource card from REAL RESOURCE */}
              {audioResource && (
                <div className={styles.audioPlayerCard}>
                  <div className={styles.audioHeader}>
                    <div className={styles.audioHeaderTitle}>
                      <Headphones size={14} />
                      <span>BÀI THƯ GIÃN GỢI Ý</span>
                    </div>
                    {audioResource.expectedDurationMinutes && (
                      <span className={styles.audioTimeBadge}>
                        {audioResource.expectedDurationMinutes} phút
                      </span>
                    )}
                  </div>

                  <h3 className={styles.audioTrackTitle}>
                    {audioResource.title}
                  </h3>
                  <p className={styles.audioTrackSubtitle}>
                    {audioResource.summary}
                  </p>

                  <Link
                    className={styles.audioListenLink}
                    href={`/resources/${audioResource.id}?from=resources&date=${localDate()}`}
                  >
                    <Play size={15} fill="currentColor" /> Nghe trong Tài nguyên
                  </Link>
                </div>
              )}
            </aside>
          </div>
        </>
      )}

      {/* Unfriend Confirm Dialog */}
      <ConfirmDialog
        request={
          unfriendConfirm && profile
            ? {
                title: `Dừng đồng hành cùng ${profile.member.displayName}?`,
                description:
                  'Các cuộc trò chuyện hiện có vẫn tiếp tục được lưu giữ an toàn. Bạn có thể gửi lại lời mời bất cứ lúc nào.',
                confirmLabel: 'Xác nhận dừng',
              }
            : null
        }
        onResolve={(confirmed) => {
          setUnfriendConfirm(false)
          if (confirmed) void handleFriendAction('remove')
        }}
      />

      <ConfirmDialog
        request={
          blockConfirm && profile
            ? {
                title: `Chặn ${profile.member.displayName}?`,
                description:
                  'Bạn sẽ không thấy bài viết và tin nhắn của họ nữa. Bạn có thể bỏ chặn sau.',
                confirmLabel: 'Chặn',
                restoreFocusTo: () => moreTriggerRef.current,
              }
            : null
        }
        onResolve={(confirmed) => {
          setBlockConfirm(false)
          if (confirmed) void handleBlockMember()
        }}
      />

      {/* Comments dialog */}
      {discussion && (
        <CommunityCommentsDialog
          key={discussion.postId}
          postId={discussion.postId}
          authorName={discussion.authorName}
          open={discussionOpen}
          onOpenChange={setDiscussionOpen}
          restoreFocusTo={() =>
            trigger.current?.isConnected
              ? trigger.current
              : document.querySelector<HTMLElement>('#community-content a')
          }
          onPostChange={(post) =>
            setProfile((current) =>
              current
                ? {
                    ...current,
                    posts: {
                      ...current.posts,
                      items: current.posts.items.map((item) =>
                        item.postId === post.postId
                          ? {
                              ...item,
                              counts: post.counts,
                              viewerState: post.viewerState,
                            }
                          : item,
                      ),
                    },
                  }
                : current,
            )
          }
          onUnavailable={() => {
            setDiscussionOpen(false)
            setProfile((current) =>
              current
                ? {
                    ...current,
                    posts: {
                      ...current.posts,
                      items: current.posts.items.filter(
                        (item) => item.postId !== discussion.postId,
                      ),
                    },
                  }
                : current,
            )
          }}
        />
      )}

      {/* Edit Profile Dialog */}
      <CommunityEditProfileDialog
        open={editProfileOpen}
        onClose={() => setEditProfileOpen(false)}
        profile={profile}
        onSaveSuccess={() => {
          setCustomProfileVersion((v) => v + 1)
          void load()
          showToast('Đã lưu thay đổi danh tính thành công!')
        }}
      />

      {/* Toast feedback notification */}
      {toastMessage && (
        <div className={styles.toastNotification} role="status">
          {toastMessage}
        </div>
      )}
    </div>
  )
}
