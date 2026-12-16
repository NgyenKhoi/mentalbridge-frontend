import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { CommunityFeedPage } from '@/lib/community/community-validation'

const api = vi.hoisted(() => ({
  feed: vi.fn(),
  reels: vi.fn(),
  saved: vi.fn(),
  topics: vi.fn(),
  deleteBookmark: vi.fn(),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

vi.mock('@/features/community/api/browser-community', () => ({
  getCommunityFeed: api.feed,
  getCommunityReels: api.reels,
  getCommunitySavedPosts: api.saved,
  getCommunityTopics: api.topics,
  createCommunityPost: vi.fn(),
  deleteCommunityBookmark: api.deleteBookmark,
  putCommunityBookmark: vi.fn(),
  deleteCommunityReaction: vi.fn(),
  putCommunityReaction: vi.fn(),
  getCommunityProfile: vi.fn().mockRejectedValue(new Error('none')),
  createCommunityComment: vi.fn(),
  COMMUNITY_PROFILE_CHANGED: 'community-profile-changed',
}))

import CommunityFeed from './CommunityFeed'

const topics = [
  { code: 'MY_STORY', label: 'Câu chuyện của tôi', description: 'Mô tả' },
  { code: 'SMALL_MILESTONE', label: 'Bước tiến nhỏ', description: 'Mô tả' },
]
const post: CommunityFeedPage['items'][number] = {
  postId: '20000000-0000-4000-8000-000000000009',
  kind: 'POST',
  author: {
    communityProfileId: '10000000-0000-4000-8000-000000000002',
    avatarPreset: null,
    displayName: 'Thành viên đã rời cộng đồng',
    state: 'DELETED',
  },
  contentPreview: 'Một câu chuyện vẫn còn hữu ích cho cộng đồng.',
  topics: ['MY_STORY'],
  media: [],
  mediaAvailability: 'PARTIAL',
  counts: { comments: 2, reactions: 3 },
  viewerState: { reaction: null, bookmarked: false },
  sensitiveContentWarning: null,
  publishedAt: '2026-09-29T05:00:00Z',
  updatedAt: '2026-09-29T05:00:00Z',
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

describe('CommunityFeed', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.topics.mockResolvedValue(topics)
    api.feed.mockResolvedValue({
      items: [post],
      nextCursor: null,
      hasMore: false,
    })
    api.reels.mockResolvedValue({ items: [], nextCursor: null, hasMore: false })
    api.saved.mockResolvedValue({
      items: [{ ...post, viewerState: { reaction: null, bookmarked: true } }],
      nextCursor: null,
      hasMore: false,
    })
    api.deleteBookmark.mockResolvedValue(undefined)
  })

  it('shows the chosen identity, explicit topics, counts and partial-media state', async () => {
    render(<CommunityFeed />)

    expect(await screen.findByText('Thành viên đã rời cộng đồng')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Câu chuyện của tôi' }),
    ).toBeVisible()
    expect(
      within(screen.getByRole('article')).getByText('Câu chuyện của tôi'),
    ).toBeVisible()
    expect(screen.getByText(/Một số nội dung đa phương tiện/)).toBeVisible()
    expect(screen.getByText('2 bình luận')).toBeVisible()
    expect(screen.getByRole('link', { name: /Đọc bài viết/ })).toHaveAttribute(
      'href',
      `/community/${post.postId}`,
    )
  })

  it('conceals warned body and media state until the reader explicitly reveals it', async () => {
    const user = userEvent.setup()
    api.feed.mockResolvedValueOnce({
      items: [
        { ...post, sensitiveContentWarning: 'SENSITIVE_CONTENT' as const },
      ],
      nextCursor: null,
      hasMore: false,
    })

    render(<CommunityFeed />)

    expect(await screen.findByText('Nội dung nhạy cảm')).toBeVisible()
    expect(screen.queryByText(post.contentPreview)).not.toBeInTheDocument()
    expect(
      screen.queryByText(/Một số nội dung đa phương tiện/),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Đọc bài viết/ })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Xem nội dung' }))
    expect(screen.getByText(post.contentPreview)).toBeVisible()
  })

  it('keeps interaction controls hidden for a legacy v1.5 feed response', async () => {
    const legacyPost = { ...post }
    Reflect.deleteProperty(legacyPost, 'viewerState')
    api.feed.mockResolvedValueOnce({
      items: [legacyPost],
      nextCursor: null,
      hasMore: false,
    })

    render(<CommunityFeed />)

    expect(await screen.findByText('3 lượt đồng hành')).toBeVisible()
    expect(
      screen.queryByRole('button', { name: /Äá»“ng hĂ nh/ }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'LÆ°u bĂ i' }),
    ).not.toBeInTheDocument()
  })

  it('reloads newest-first content with bounded OR filtering across selected topics', async () => {
    const user = userEvent.setup()
    render(<CommunityFeed />)
    await screen.findByText(post.contentPreview)
    await user.click(
      await screen.findByRole('button', { name: 'Bước tiến nhỏ' }),
    )

    await waitFor(() =>
      expect(api.feed).toHaveBeenLastCalledWith(['SMALL_MILESTONE']),
    )
    await user.click(screen.getByRole('button', { name: 'Câu chuyện của tôi' }))
    await waitFor(() =>
      expect(api.feed).toHaveBeenLastCalledWith([
        'SMALL_MILESTONE',
        'MY_STORY',
      ]),
    )
    expect(screen.getByText(/Đang lọc theo 2 chủ đề/)).toBeVisible()
  })

  it('appends an opaque cursor page without duplicating existing posts', async () => {
    const user = userEvent.setup()
    api.feed
      .mockResolvedValueOnce({
        items: [post],
        nextCursor: 'next-page',
        hasMore: true,
      })
      .mockResolvedValueOnce({
        items: [
          post,
          {
            ...post,
            postId: '20000000-0000-4000-8000-000000000008',
            author: { ...post.author, displayName: 'Lan' },
            contentPreview: 'Một bước tiến nhỏ.',
          },
        ],
        nextCursor: null,
        hasMore: false,
      })
    render(<CommunityFeed />)

    await user.click(
      await screen.findByRole('button', { name: 'Xem thêm câu chuyện' }),
    )
    expect(await screen.findByText('Một bước tiến nhỏ.')).toBeVisible()
    expect(screen.getAllByText(post.contentPreview)).toHaveLength(1)
    expect(api.feed).toHaveBeenNthCalledWith(2, [], 'next-page')
  })

  it('discards an old pagination response after the topic changes', async () => {
    const user = userEvent.setup()
    const oldPage = deferred<CommunityFeedPage>()
    const topicPost: CommunityFeedPage['items'][number] = {
      ...post,
      postId: '20000000-0000-4000-8000-000000000007',
      contentPreview: 'Câu chuyện thuộc chủ đề mới.',
      topics: ['SMALL_MILESTONE'],
    }
    api.feed
      .mockResolvedValueOnce({
        items: [post],
        nextCursor: 'all-next',
        hasMore: true,
      })
      .mockReturnValueOnce(oldPage.promise)
      .mockResolvedValueOnce({
        items: [topicPost],
        nextCursor: 'topic-next',
        hasMore: true,
      })
      .mockResolvedValueOnce({
        items: [topicPost],
        nextCursor: null,
        hasMore: false,
      })
    render(<CommunityFeed />)

    await user.click(
      await screen.findByRole('button', { name: 'Xem thêm câu chuyện' }),
    )
    await user.click(screen.getByRole('button', { name: 'Bước tiến nhỏ' }))
    expect(await screen.findByText(topicPost.contentPreview)).toBeVisible()

    await act(async () => {
      oldPage.resolve({
        items: [
          {
            ...post,
            postId: '20000000-0000-4000-8000-000000000006',
            contentPreview: 'Trang cũ không được trộn vào chủ đề mới.',
          },
        ],
        nextCursor: null,
        hasMore: false,
      })
      await oldPage.promise
    })

    expect(
      screen.queryByText('Trang cũ không được trộn vào chủ đề mới.'),
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Xem thêm câu chuyện' }),
    )
    expect(api.feed).toHaveBeenNthCalledWith(
      4,
      ['SMALL_MILESTONE'],
      'topic-next',
    )
  })

  it('keeps reading available when the active topic catalogue is empty', async () => {
    api.topics.mockResolvedValueOnce([])
    render(<CommunityFeed />)

    expect(
      await screen.findByText(/Chưa có chủ đề đang hoạt động/),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Viết bài' })).toBeEnabled()
    expect(screen.getByText(post.contentPreview)).toBeVisible()
  })

  it('renders a media-only post without an empty paragraph or topic chip', async () => {
    api.feed.mockResolvedValue({
      items: [{ ...post, contentPreview: '', topics: [] }],
      nextCursor: null,
      hasMore: false,
    })
    const { container } = render(<CommunityFeed />)

    await screen.findByRole('article')
    expect(container.querySelector('.community-card-copy')).toBeNull()
    expect(container.querySelector('.community-post-topic')).toBeNull()
  })

  it('fills the Reels strip from the reels endpoint, not from feed videos', async () => {
    const video = {
      mediaId: '30000000-0000-4000-8000-000000000002',
      type: 'VIDEO' as const,
      url: 'https://media.example.test/reel.mp4',
      width: null,
      height: null,
      durationSeconds: 12,
      altText: null,
    }
    api.feed.mockResolvedValue({
      items: [{ ...post, media: [video] }],
      nextCursor: null,
      hasMore: false,
    })
    api.reels.mockResolvedValue({
      items: [
        {
          ...post,
          postId: '20000000-0000-4000-8000-000000000010',
          kind: 'REEL',
          topics: [],
          contentPreview: 'Lời nhắn của Reels',
          media: [
            { ...video, mediaId: '30000000-0000-4000-8000-000000000003' },
          ],
        },
      ],
      nextCursor: null,
      hasMore: false,
    })
    render(<CommunityFeed />)

    const strip = await screen.findAllByRole('button', {
      name: /Xem video của/,
    })
    expect(strip).toHaveLength(1)
    expect(api.reels).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Lời nhắn của Reels')).toBeInTheDocument()
  })

  it('shows a recoverable topic-catalogue failure independently from the feed', async () => {
    const user = userEvent.setup()
    api.topics.mockRejectedValueOnce(new Error('offline'))
    render(<CommunityFeed />)

    expect(
      await screen.findByText('Danh sách chủ đề tạm thời chưa tải được.'),
    ).toBeVisible()
    expect(screen.getByText(post.contentPreview)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(
      await screen.findByText('Đang hiển thị tất cả bài viết mới nhất.'),
    ).toBeVisible()
  })

  it('renders recoverable failure and explicit empty states', async () => {
    const user = userEvent.setup()
    api.feed.mockRejectedValueOnce(new Error('offline'))
    render(<CommunityFeed />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bảng tin cộng đồng tạm thời chưa tải được.',
    )
    api.feed.mockResolvedValueOnce({
      items: [],
      nextCursor: null,
      hasMore: false,
    })
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(
      await screen.findByText('Chưa có bài viết trong chủ đề này'),
    ).toBeVisible()
  })

  it('renders a private saved view without composer or ranking filters', async () => {
    render(<CommunityFeed view="saved" />)

    expect(
      await screen.findByRole('heading', { name: 'Bài viết đã lưu' }),
    ).toBeVisible()
    expect(screen.getByText('Chỉ bạn thấy danh sách này')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Viết bài' })).toBeNull()
    expect(screen.queryByLabelText('Lọc bảng tin theo chủ đề')).toBeNull()
    expect(api.saved).toHaveBeenCalledWith(undefined)
    expect(api.feed).not.toHaveBeenCalled()
  })

  it('removes an unbookmarked post and reloads the server-owned collection', async () => {
    const user = userEvent.setup()
    api.saved
      .mockResolvedValueOnce({
        items: [{ ...post, viewerState: { reaction: null, bookmarked: true } }],
        nextCursor: null,
        hasMore: false,
      })
      .mockResolvedValueOnce({
        items: [],
        nextCursor: null,
        hasMore: false,
      })

    render(<CommunityFeed view="saved" />)
    await user.click(await screen.findByRole('button', { name: 'Đã lưu' }))

    await waitFor(() =>
      expect(api.deleteBookmark).toHaveBeenCalledWith(post.postId),
    )
    expect(await screen.findByText('Bạn chưa lưu bài viết nào')).toBeVisible()
    expect(api.saved).toHaveBeenCalledTimes(2)
  })

  it('supports opaque continuation for saved posts', async () => {
    const user = userEvent.setup()
    const secondPost = {
      ...post,
      postId: '20000000-0000-4000-8000-000000000008',
      contentPreview: 'Một câu chuyện đã lưu khác.',
    }
    api.saved
      .mockResolvedValueOnce({
        items: [{ ...post, viewerState: { reaction: null, bookmarked: true } }],
        nextCursor: 'saved-next',
        hasMore: true,
      })
      .mockResolvedValueOnce({
        items: [
          { ...secondPost, viewerState: { reaction: null, bookmarked: true } },
        ],
        nextCursor: null,
        hasMore: false,
      })

    render(<CommunityFeed view="saved" />)
    await user.click(
      await screen.findByRole('button', { name: 'Xem thêm bài đã lưu' }),
    )
    expect(await screen.findByText(secondPost.contentPreview)).toBeVisible()
    expect(api.saved).toHaveBeenNthCalledWith(2, 'saved-next')
  })

  it('renders a recoverable saved-view dependency failure', async () => {
    api.saved.mockRejectedValueOnce(new Error('offline'))
    render(<CommunityFeed view="saved" />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Danh sách bài đã lưu tạm thời chưa tải được.',
    )
  })
})
