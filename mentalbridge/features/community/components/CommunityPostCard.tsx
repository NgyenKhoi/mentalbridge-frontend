'use client'

import Link from 'next/link'

import type {
  CommunityPostDetail,
  CommunityTopic,
} from '@/features/community/api/browser-community'
import CommunityAuthorLink from './CommunityAuthorLink'
import CommunityAvatar from './CommunityAvatar'
import CommunityInlineReply from './CommunityInlineReply'
import CommunityInteractions from './CommunityInteractions'
import CommunityMedia from './CommunityMedia'
import CommunityResourceAttachment from './CommunityResourceAttachment'
import CommunitySafetyActions from './CommunitySafetyActions'
import CommunitySensitiveContent from './CommunitySensitiveContent'
import type { useOwnCommunityAvatar } from './useOwnCommunityAvatar'

export type CommunityFeedPost = Omit<CommunityPostDetail, 'content'> & {
  contentPreview: string
}

type ViewerState = NonNullable<CommunityPostDetail['viewerState']>

function communityTime(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function MediaNotice({ availability }: { availability: string }) {
  if (availability === 'PARTIAL') {
    return (
      <p className="community-media-note">
        Một số nội dung đa phương tiện đang được xử lý.
      </p>
    )
  }
  if (availability === 'UNAVAILABLE') {
    return (
      <p className="community-media-note">
        Nội dung đa phương tiện hiện chưa khả dụng.
      </p>
    )
  }
  return null
}

export function FeedIcon({
  name,
}: Readonly<{ name: 'comment' | 'heart' | 'lock' }>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'comment' && <path d="M5 5h14v10H9l-4 4V5Z" />}
      {name === 'heart' && (
        <path d="M20.5 9.4c0 4.4-5.2 8-8.5 10.1C8.7 17.4 3.5 13.8 3.5 9.4A4.4 4.4 0 0 1 12 7.8a4.4 4.4 0 0 1 8.5 1.6Z" />
      )}
      {name === 'lock' && (
        <>
          <rect x="5" y="10" width="14" height="10" rx="2.5" />
          <path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10" />
        </>
      )}
    </svg>
  )
}

/** One post card, the same on the home feed and on a member's profile. */
export default function CommunityPostCard({
  post,
  topics,
  ownAvatar,
  onOpenComments,
  onInteractionsChange,
  onHidden,
  onCommentCreated,
}: Readonly<{
  post: CommunityFeedPost
  topics: readonly CommunityTopic[]
  ownAvatar: ReturnType<typeof useOwnCommunityAvatar>
  onOpenComments: (trigger: HTMLButtonElement) => void
  onInteractionsChange: (viewerState: ViewerState, reactions: number) => void
  onHidden: () => void
  onCommentCreated: () => void
}>) {
  const commentsButton = (
    <button
      type="button"
      className="community-post-comments"
      aria-label={`${post.counts.comments} bình luận, mở bình luận bài viết của ${post.author.displayName}`}
      aria-haspopup="dialog"
      onClick={(event) => onOpenComments(event.currentTarget)}
    >
      {post.counts.comments} bình luận
    </button>
  )
  return (
    <article className="community-card community-post">
      <header>
        <CommunityAuthorLink author={post.author}>
          <CommunityAvatar
            displayName={post.author.displayName}
            avatarPreset={post.author.avatarPreset}
            avatarImage={post.author.avatarImage}
            deleted={post.author.state === 'DELETED'}
            anonymous={post.author.state === 'ANONYMOUS'}
          />
        </CommunityAuthorLink>
        <div className="community-post-meta">
          <div className="community-post-byline">
            <strong>
              <CommunityAuthorLink author={post.author} />
            </strong>
            {/* A chip appears only once its label is known: no raw code, no width jump. */}
            {post.topics.map((topic) => {
              const label = topics.find((value) => value.code === topic)?.label
              return label ? (
                <span key={topic} className="community-post-topic">
                  {label}
                </span>
              ) : null
            })}
          </div>
          {/* Like most feeds, the time opens the post. */}
          <Link
            className="community-post-time"
            href={`/community/${post.postId}`}
            aria-label={`Đọc bài viết, đăng lúc ${communityTime(post.publishedAt)}`}
          >
            <time dateTime={post.publishedAt}>
              {communityTime(post.publishedAt)}
            </time>
          </Link>
        </div>
        <CommunitySafetyActions
          targetType="POST"
          targetId={post.postId}
          communityProfileId={post.author.communityProfileId}
          onHidden={onHidden}
        />
      </header>
      <CommunitySensitiveContent
        warned={post.sensitiveContentWarning === 'SENSITIVE_CONTENT'}
      >
        <p className="community-card-copy">{post.contentPreview}</p>
        <CommunityMedia media={post.media} />
        <MediaNotice availability={post.mediaAvailability} />
        {post.resourceAttachment && (
          <CommunityResourceAttachment
            resourceId={post.resourceAttachment.resourceId}
          />
        )}
      </CommunitySensitiveContent>
      <footer className="community-post-footer">
        {post.viewerState ? (
          <CommunityInteractions
            postId={post.postId}
            viewerState={post.viewerState}
            reactionCount={post.counts.reactions}
            layout="bar"
            meta={commentsButton}
            onComment={(trigger) => {
              const input = document.getElementById(`reply-${post.postId}`)
              if (input) input.focus()
              else onOpenComments(trigger)
            }}
            onChange={onInteractionsChange}
          />
        ) : (
          <div className="community-post-stats">
            <span className="community-card-stat">
              <FeedIcon name="heart" />
              {post.counts.reactions} lượt đồng hành
            </span>
            {commentsButton}
          </div>
        )}
      </footer>
      {!post.sensitiveContentWarning && post.viewerState && (
        <CommunityInlineReply
          postId={post.postId}
          authorName={post.author.displayName}
          avatar={
            ownAvatar ? (
              <CommunityAvatar
                displayName={ownAvatar.displayName}
                avatarPreset={ownAvatar.avatarPreset}
                avatarImage={ownAvatar.avatarImage}
              />
            ) : undefined
          }
          onCreated={onCommentCreated}
        />
      )}
    </article>
  )
}
