'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { CornerDownRight, Sprout } from 'lucide-react'

import { useFeedback } from '@/components/ui/FeedbackProvider'
import { ApiError } from '@/lib/api/api-error'
import {
  createCommunityComment,
  deleteCommunityComment,
  getCommunityComments,
  getCommunityProfile,
  updateCommunityComment,
  type CommunityComment,
} from '@/features/community/api/browser-community'
import type { AccountAvatarSource } from './AccountAvatar'
import CommunityAvatar from './CommunityAvatar'
import CommunityAuthorLink from './CommunityAuthorLink'
import CommunityCommentComposer, {
  MAX_COMMENT_CONTENT,
} from './CommunityCommentComposer'
import CommunitySafetyActions from './CommunitySafetyActions'
import { timeAgo } from './community-time'
import styles from './CommunityComments.module.css'

const VISIBLE_REPLIES = 2

type Props = Readonly<{
  postId: string
  onCountChange: (difference: number) => void
  focusComposer?: boolean
}>

function commentTime(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

type Thread = Readonly<{ root: CommunityComment; replies: CommunityComment[] }>

/** Groups the flat, oldest-first list under each root; a reply whose root is not shown stands alone. */
export function toThreads(comments: readonly CommunityComment[]): Thread[] {
  const threads = new Map<string, Thread>()
  for (const comment of comments) {
    const parent =
      comment.parentCommentId && threads.get(comment.parentCommentId)
    if (parent) parent.replies.push(comment)
    else threads.set(comment.commentId, { root: comment, replies: [] })
  }
  return [...threads.values()]
}

// Replies to a reply attach to the root (one nesting level); mention who is answered.
function mentionOf(comment: CommunityComment | null) {
  return comment?.parentCommentId ? `@${comment.author.displayName} ` : ''
}

export default function CommunityComments({
  postId,
  onCountChange,
  focusComposer = false,
}: Props) {
  const { confirm, showActionToast } = useFeedback()
  const composer = useRef<HTMLTextAreaElement>(null)
  const [comments, setComments] = useState<CommunityComment[]>([])
  const [ownProfileId, setOwnProfileId] = useState<string | null>(null)
  const [ownAvatar, setOwnAvatar] = useState<AccountAvatarSource | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [profileLoadError, setProfileLoadError] = useState(false)
  const [retryAttempt, setRetryAttempt] = useState(0)
  const [content, setContent] = useState('')
  const [replyingTo, setReplyingTo] = useState<CommunityComment | null>(null)
  const [replyContent, setReplyContent] = useState('')
  const [replyError, setReplyError] = useState('')
  const [contentError, setContentError] = useState('')
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const [submitting, setSubmitting] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editContent, setEditContent] = useState('')
  const [message, setMessage] = useState('')
  const replyComposer = useRef<HTMLTextAreaElement>(null)
  // One idempotency key per unsent text, so a retry after a lost response does not post twice.
  const createKeys = useRef(new Map<string, string>())

  useEffect(() => {
    if (!focusComposer || loading) return
    const frame = requestAnimationFrame(() =>
      composer.current?.focus({ preventScroll: true }),
    )
    return () => cancelAnimationFrame(frame)
  }, [focusComposer, loading])

  const load = useCallback(async () => {
    const page = await getCommunityComments(postId)
    setComments(page.items)
    setCursor(page.nextCursor)
    setHasMore(page.hasMore)
    setLoadError('')
  }, [postId])

  useEffect(() => {
    let active = true
    void Promise.allSettled([
      getCommunityComments(postId),
      getCommunityProfile().catch((error) => {
        if (error instanceof ApiError && error.status === 404) return null
        throw error
      }),
    ])
      .then(([pageResult, profileResult]) => {
        if (!active) return
        if (pageResult.status === 'fulfilled') {
          setComments(pageResult.value.items)
          setCursor(pageResult.value.nextCursor)
          setHasMore(pageResult.value.hasMore)
          setLoadError('')
        } else {
          setLoadError('Bình luận tạm thời chưa tải được.')
        }
        if (profileResult.status === 'fulfilled') {
          setOwnProfileId(profileResult.value?.data.communityProfileId ?? null)
          setOwnAvatar(profileResult.value?.data ?? null)
          setProfileLoadError(false)
        } else {
          setProfileLoadError(true)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [postId, retryAttempt])

  function retryLoad() {
    setLoading(true)
    setLoadError('')
    setProfileLoadError(false)
    setRetryAttempt((current) => current + 1)
  }

  function beginReply(comment: CommunityComment) {
    // Keep what the user typed; swap only a mention they have not written after.
    setReplyContent((draft) =>
      draft.trim() && draft !== mentionOf(replyingTo)
        ? draft
        : mentionOf(comment),
    )
    setReplyingTo(comment)
    setReplyError('')
    setEditingId(null)
    requestAnimationFrame(() => {
      const field = replyComposer.current
      field?.focus({ preventScroll: true })
      field?.closest('li')?.scrollIntoView?.({ block: 'nearest' })
      field?.setSelectionRange(field.value.length, field.value.length)
    })
  }

  function cancelReply() {
    if (replyContent === mentionOf(replyingTo)) setReplyContent('')
    setReplyingTo(null)
    setReplyError('')
  }

  async function submit(target: CommunityComment | null) {
    const setError = target ? setReplyError : setContentError
    const normalized = (target ? replyContent : content).trim()
    if (!normalized || [...normalized].length > MAX_COMMENT_CONTENT) {
      setError('Hãy viết bình luận từ 1 đến 2.000 ký tự.')
      return
    }
    const parentCommentId = target
      ? (target.parentCommentId ?? target.commentId)
      : null
    const input = { content: normalized, parentCommentId }
    const signature = JSON.stringify(input)
    const key = createKeys.current.get(signature) ?? crypto.randomUUID()
    createKeys.current.set(signature, key)
    setSubmitting(true)
    setMessage('')
    setError('')
    try {
      const result = await createCommunityComment(postId, input, key)
      createKeys.current.delete(signature)
      setComments((current) => [...current, result.comment])
      setOwnProfileId(
        (current) =>
          current ?? result.comment.author.communityProfileId ?? null,
      )
      if (target) {
        setReplyContent('')
        setReplyingTo(null)
        setExpanded((current) => new Set(current).add(parentCommentId!))
        // The reply field is gone: carry focus to the comment it became.
        requestAnimationFrame(() =>
          document
            .getElementById(`comment-${result.comment.commentId}`)
            ?.focus({ preventScroll: true }),
        )
      } else {
        setContent('')
        requestAnimationFrame(() =>
          composer.current?.focus({ preventScroll: true }),
        )
      }
      onCountChange(1)
      showActionToast({
        title: target ? 'Đã gửi phản hồi' : 'Đã gửi bình luận',
        tone: 'success',
      })
    } catch (error) {
      setError(
        error instanceof ApiError && error.status === 404
          ? 'Nội dung bạn muốn phản hồi không còn khả dụng.'
          : 'Bình luận chưa gửi được. Nội dung vẫn còn ở đây để bạn thử lại.',
      )
      // Disabling the field while sending dropped its focus.
      requestAnimationFrame(() =>
        (target ? replyComposer : composer).current?.focus(),
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function saveEdit(comment: CommunityComment) {
    const normalized = editContent.trim()
    if (!normalized || [...normalized].length > MAX_COMMENT_CONTENT) {
      setMessage('Hãy viết bình luận từ 1 đến 2.000 ký tự.')
      return
    }
    setSubmitting(true)
    setMessage('')
    try {
      const result = await updateCommunityComment(
        comment.commentId,
        { content: normalized },
        comment.version,
      )
      setComments((current) =>
        current.map((item) =>
          item.commentId === comment.commentId ? result.comment : item,
        ),
      )
      setEditingId(null)
      showActionToast({ title: 'Đã lưu bình luận', tone: 'success' })
    } catch (error) {
      if (error instanceof ApiError && error.status === 412) {
        await reloadAfterConflict(
          'Bình luận vừa thay đổi ở nơi khác. Nội dung mới nhất đã được tải lại.',
        )
      } else {
        setMessage('Thay đổi chưa lưu được. Bạn có thể thử lại.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function remove(comment: CommunityComment) {
    const accepted = await confirm({
      title: 'Xóa bình luận này?',
      description:
        'Nội dung sẽ được thay bằng thông báo đã xóa để các phản hồi vẫn giữ đúng ngữ cảnh.',
      confirmLabel: 'Xóa bình luận',
      tone: 'danger',
    })
    if (!accepted) return
    setSubmitting(true)
    setMessage('')
    try {
      await deleteCommunityComment(comment.commentId, comment.version)
      setComments((current) =>
        current.map((item) =>
          item.commentId === comment.commentId
            ? {
                ...item,
                content: 'Bình luận đã được người viết xóa.',
                state: 'OWNER_DELETED',
                version: item.version + 1,
                updatedAt: new Date().toISOString(),
              }
            : item,
        ),
      )
      onCountChange(-1)
      showActionToast({ title: 'Đã xóa bình luận', tone: 'success' })
    } catch (error) {
      if (error instanceof ApiError && error.status === 412) {
        await reloadAfterConflict(
          'Bình luận vừa thay đổi. Hãy xem lại nội dung mới nhất trước khi xóa.',
        )
      } else {
        setMessage('Bình luận chưa xóa được. Bạn có thể thử lại.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function reloadAfterConflict(nextMessage: string) {
    try {
      await load()
      setEditingId(null)
      setMessage(nextMessage)
    } catch {
      setMessage('Bình luận không còn khả dụng.')
    }
  }

  async function loadMore() {
    if (!cursor) return
    setLoadingMore(true)
    setMessage('')
    try {
      const page = await getCommunityComments(postId, cursor)
      setComments((current) => [
        ...current,
        ...page.items.filter(
          (item) =>
            !current.some((existing) => existing.commentId === item.commentId),
        ),
      ])
      setCursor(page.nextCursor)
      setHasMore(page.hasMore)
    } catch {
      setMessage('Chưa tải được các bình luận tiếp theo. Bạn có thể thử lại.')
    } finally {
      setLoadingMore(false)
    }
  }

  const own = (comment: CommunityComment) =>
    comment.state === 'ACTIVE' &&
    // An anonymous post author's comment carries no profile id, so the server says who wrote it.
    (comment.viewerIsAuthor ??
      (ownProfileId !== null &&
        comment.author.communityProfileId === ownProfileId))

  const ownMark = ownAvatar?.displayName ? (
    <CommunityAvatar
      displayName={ownAvatar.displayName}
      avatarPreset={ownAvatar.avatarPreset}
      avatarImage={ownAvatar.avatarImage}
    />
  ) : (
    <div className={styles.composerMark} aria-hidden="true">
      <Sprout size={18} />
    </div>
  )

  function renderComment(comment: CommunityComment) {
    const { author } = comment
    const mine = own(comment)
    return (
      <div
        id={`comment-${comment.commentId}`}
        className={styles.comment}
        tabIndex={-1}
      >
        <CommunityAuthorLink author={author}>
          <CommunityAvatar
            displayName={author.displayName}
            avatarPreset={author.avatarPreset}
            avatarImage={author.avatarImage}
            deleted={author.state === 'DELETED'}
            anonymous={author.state === 'ANONYMOUS'}
          />
        </CommunityAuthorLink>
        <div className={styles.body}>
          <div className={styles.bubble}>
            <div className={styles.byline}>
              <strong>
                <CommunityAuthorLink author={author} />
              </strong>
              {comment.postAuthor && (
                <div className={styles.badge}>Tác giả</div>
              )}
              <time
                dateTime={comment.createdAt}
                title={commentTime(comment.createdAt)}
              >
                {timeAgo(comment.createdAt)}
              </time>
            </div>
            {editingId === comment.commentId ? (
              <div className={styles.edit}>
                <textarea
                  rows={3}
                  disabled={submitting}
                  maxLength={MAX_COMMENT_CONTENT * 2}
                  value={editContent}
                  aria-label="Chỉnh sửa bình luận"
                  onChange={(event) => setEditContent(event.target.value)}
                />
                <div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setEditingId(null)}
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void saveEdit(comment)}
                  >
                    Lưu thay đổi
                  </button>
                </div>
              </div>
            ) : (
              <div
                className={
                  comment.state === 'OWNER_DELETED'
                    ? styles.deleted
                    : styles.text
                }
              >
                {comment.content}
              </div>
            )}
          </div>
          {editingId !== comment.commentId && comment.state === 'ACTIVE' && (
            <div className={styles.actions}>
              <button
                type="button"
                disabled={submitting}
                onClick={() => beginReply(comment)}
              >
                Phản hồi
              </button>
              {mine ? (
                <>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setEditingId(comment.commentId)
                      setEditContent(comment.content)
                      setReplyingTo(null)
                      setContentError('')
                    }}
                  >
                    Chỉnh sửa
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void remove(comment)}
                  >
                    Xóa
                  </button>
                </>
              ) : (
                <CommunitySafetyActions
                  targetType="COMMENT"
                  targetId={comment.commentId}
                  communityProfileId={author.communityProfileId}
                  onHidden={() => {
                    setComments((current) =>
                      current.filter(
                        (item) => item.commentId !== comment.commentId,
                      ),
                    )
                    onCountChange(-1)
                  }}
                />
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <section
      className={`community-comments ${styles.comments}`}
      aria-labelledby="comments-title"
    >
      <header>
        <h2 id="comments-title">Bình luận</h2>
        <p>
          Chia sẻ trải nghiệm của bạn, điều đã giúp bạn, hoặc một lời động viên.
          Tránh chẩn đoán hay khẳng định thay cho người khác.
        </p>
      </header>

      {loadError && !loading && (
        <div className={styles.loadError} role="alert">
          <div>
            <strong>{loadError}</strong>
            <p>Thử tải lại để tiếp tục đọc cuộc trò chuyện.</p>
          </div>
          <button type="button" onClick={retryLoad}>
            Thử lại
          </button>
        </div>
      )}
      {profileLoadError && !loading && (
        <div className={styles.profileNotice} role="status">
          <span>Thông tin danh tính bình luận của bạn chưa tải được.</span>
          <button type="button" onClick={retryLoad}>
            Tải lại
          </button>
        </div>
      )}
      {loading && comments.length === 0 ? (
        <div className={styles.skeleton} role="status">
          <div className={styles.srOnly}>Đang tải bình luận…</div>
          <i />
          <i />
          <i />
        </div>
      ) : comments.length === 0 && !loadError ? (
        <div className="community-comments-state">
          <strong>Chưa có bình luận</strong>
          <p>Bạn có thể là người đầu tiên gửi một lời đồng hành.</p>
        </div>
      ) : comments.length > 0 ? (
        <ol className={styles.threads}>
          {toThreads(comments).map(({ root, replies }, index) => {
            const open = expanded.has(root.commentId)
            const shown = open ? replies : replies.slice(0, VISIBLE_REPLIES)
            const hidden = replies.length - VISIBLE_REPLIES
            const answering =
              replyingTo &&
              [root, ...replies].some(
                (item) => item.commentId === replyingTo.commentId,
              )
            return (
              <li
                key={root.commentId}
                className={styles.thread}
                style={{ '--i': Math.min(index, 6) } as CSSProperties}
              >
                {renderComment(root)}
                {(replies.length > 0 || answering) && (
                  <ol className={styles.replies}>
                    {shown.map((reply) => (
                      <li key={reply.commentId}>{renderComment(reply)}</li>
                    ))}
                    {hidden > 0 && (
                      <li>
                        <button
                          type="button"
                          className={styles.toggle}
                          aria-expanded={open}
                          onClick={() =>
                            setExpanded((current) => {
                              const next = new Set(current)
                              if (!next.delete(root.commentId))
                                next.add(root.commentId)
                              return next
                            })
                          }
                        >
                          {!open && (
                            <CornerDownRight size={14} aria-hidden="true" />
                          )}
                          {open
                            ? 'Thu gọn phản hồi'
                            : `Xem thêm ${hidden} phản hồi`}
                        </button>
                      </li>
                    )}
                    {answering && (
                      <li className={styles.answer}>
                        <div className={styles.replyingTo}>
                          <div>
                            Đang phản hồi{' '}
                            <strong>{replyingTo.author.displayName}</strong>
                          </div>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={cancelReply}
                          >
                            Hủy phản hồi
                          </button>
                        </div>
                        <CommunityCommentComposer
                          ref={replyComposer}
                          avatar={ownMark}
                          label="Lời phản hồi của bạn"
                          placeholder={`Phản hồi ${replyingTo.author.displayName}…`}
                          sendLabel="Gửi phản hồi"
                          value={replyContent}
                          error={replyError}
                          submitting={submitting}
                          onChange={(value) => {
                            setReplyContent(value)
                            setReplyError('')
                          }}
                          onSubmit={() => void submit(replyingTo)}
                          onCancel={cancelReply}
                        />
                      </li>
                    )}
                  </ol>
                )}
              </li>
            )
          })}
        </ol>
      ) : null}

      {hasMore && (
        <button
          className="community-comments-more"
          type="button"
          disabled={loadingMore}
          onClick={() => void loadMore()}
        >
          {loadingMore ? 'Đang tải…' : 'Xem thêm bình luận'}
        </button>
      )}
      {message && (
        <p className="community-comment-message" role="alert">
          {message}
        </p>
      )}
      <div className={styles.composer}>
        <CommunityCommentComposer
          ref={composer}
          avatar={ownMark}
          label="Bạn muốn chia sẻ điều gì?"
          placeholder="Viết bình luận…"
          sendLabel="Gửi bình luận"
          value={content}
          error={contentError}
          submitting={submitting}
          onChange={(value) => {
            setContent(value)
            setContentError('')
          }}
          onSubmit={() => void submit(null)}
        />
      </div>
    </section>
  )
}
