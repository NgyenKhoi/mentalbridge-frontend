import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  push: vi.fn(),
  catalogue: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push }),
}))
vi.mock('@/features/community/api/browser-community', () => ({
  createCommunityPost: mocks.create,
  uploadCommunityMedia: mocks.upload,
  deleteCommunityMedia: mocks.remove,
}))
vi.mock('@/features/resources/api/browser-resources', () => ({
  getResourceCatalogue: mocks.catalogue,
}))

import CommunityPostComposer from './CommunityPostComposer'

const topics = [
  {
    code: 'MY_STORY' as const,
    label: 'Câu chuyện của tôi',
    description: 'Mô tả',
  },
  {
    code: 'SMALL_MILESTONE' as const,
    label: 'Bước tiến nhỏ',
    description: 'Mô tả',
  },
]

describe('CommunityPostComposer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.catalogue.mockResolvedValue({ items: [], hasMore: false })
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:preview'),
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    })
  })

  it('accepts 5000 emoji code points and preserves the idempotency key on retry', async () => {
    const user = userEvent.setup()
    mocks.create
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({
        post: { postId: '20000000-0000-4000-8000-000000000009' },
        version: 1,
      })
    render(<CommunityPostComposer topics={topics} />)
    await user.click(screen.getByRole('button', { name: 'Viết bài' }))
    fireEvent.change(screen.getByLabelText('Nội dung'), {
      target: { value: '🌱'.repeat(5000) },
    })
    await user.click(screen.getByText('Câu chuyện của tôi'))
    await user.click(screen.getByRole('button', { name: 'Đăng câu chuyện' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('thử lại')
    await user.click(screen.getByRole('button', { name: 'Đăng câu chuyện' }))

    expect(mocks.create).toHaveBeenCalledTimes(2)
    expect(mocks.create.mock.calls[0][0].content).toHaveLength(10000)
    expect(mocks.create.mock.calls[0][1]).toBe(mocks.create.mock.calls[1][1])
    expect(mocks.push).toHaveBeenCalledWith(
      '/community/20000000-0000-4000-8000-000000000009',
    )
  })

  it('rejects content over the code-point limit before calling the API', async () => {
    const user = userEvent.setup()
    render(<CommunityPostComposer topics={topics} />)
    await user.click(screen.getByRole('button', { name: 'Viết bài' }))
    fireEvent.change(screen.getByLabelText('Nội dung'), {
      target: { value: '🌱'.repeat(5001) },
    })
    await user.click(screen.getByText('Câu chuyện của tôi'))

    expect(
      screen.getByRole('button', { name: 'Đăng câu chuyện' }),
    ).toBeDisabled()
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('sends the per-post anonymous mode to Community', async () => {
    const user = userEvent.setup()
    mocks.create.mockResolvedValue({
      post: { postId: '20000000-0000-4000-8000-000000000009' },
      version: 0,
    })
    render(<CommunityPostComposer topics={topics} />)

    await user.click(screen.getByRole('button', { name: 'Viết bài' }))
    await user.type(screen.getByLabelText('Nội dung'), 'Một chia sẻ riêng tư')
    await user.click(screen.getByText('Câu chuyện của tôi'))
    await user.click(screen.getByRole('radio', { name: /Đăng ẩn danh/ }))
    await user.click(screen.getByRole('button', { name: 'Đăng câu chuyện' }))

    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ authorMode: 'ANONYMOUS' }),
      expect.any(String),
    )
  })

  it('sends an explicit sensitive-content warning only when the author selects it', async () => {
    const user = userEvent.setup()
    mocks.create.mockResolvedValue({
      post: { postId: '20000000-0000-4000-8000-000000000009' },
      version: 0,
    })
    render(<CommunityPostComposer topics={topics} />)

    await user.click(screen.getByRole('button', { name: 'Viết bài' }))
    await user.type(
      screen.getByLabelText('Nội dung'),
      'Một chia sẻ cần cảnh báo',
    )
    await user.click(screen.getByText('Câu chuyện của tôi'))
    await user.click(
      screen.getByRole('checkbox', {
        name: /Thêm cảnh báo nội dung nhạy cảm/,
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Đăng câu chuyện' }))

    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        sensitiveContentWarning: 'SENSITIVE_CONTENT',
      }),
      expect.any(String),
    )
  })

  it('attaches one published MentalBridge resource to the command', async () => {
    const user = userEvent.setup()
    const resourceId = '40000000-0000-4000-8000-000000000001'
    mocks.catalogue.mockResolvedValue({
      items: [{ id: resourceId, title: 'Thở chậm trong hai phút' }],
      hasMore: false,
    })
    mocks.create.mockResolvedValue({
      post: { postId: '20000000-0000-4000-8000-000000000009' },
      version: 0,
    })
    render(<CommunityPostComposer topics={topics} />)

    await user.click(screen.getByRole('button', { name: 'Viết bài' }))
    await user.type(screen.getByLabelText('Nội dung'), 'Một tài nguyên hữu ích')
    await user.click(screen.getByText('Câu chuyện của tôi'))
    await user.click(screen.getByRole('button', { name: /^Tài nguyên/ }))
    await user.click(
      await screen.findByRole('combobox', { name: /Tài nguyên MentalBridge/ }),
    )
    await user.click(
      screen.getByRole('option', { name: 'Thở chậm trong hai phút' }),
    )
    await user.click(screen.getByRole('button', { name: 'Đăng câu chuyện' }))

    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ resourceId }),
      expect.any(String),
    )
  })

  it('waits for READY media and attaches its exact id to the new post', async () => {
    const user = userEvent.setup()
    const mediaId = '30000000-0000-4000-8000-000000000001'
    mocks.upload.mockResolvedValue({
      mediaId,
      mediaType: 'IMAGE',
      state: 'READY',
      version: 1,
      createdAt: '2026-09-30T08:20:00Z',
      updatedAt: '2026-09-30T08:21:00Z',
    })
    mocks.create.mockResolvedValue({
      post: { postId: '20000000-0000-4000-8000-000000000009' },
      version: 0,
    })
    render(<CommunityPostComposer topics={topics} />)
    await user.click(screen.getByRole('button', { name: 'Viết bài' }))
    await user.type(screen.getByLabelText('Nội dung'), 'Một chia sẻ có ảnh')
    await user.click(screen.getByText('Câu chuyện của tôi'))
    await user.click(screen.getByRole('button', { name: /^Ảnh \/ video/ }))
    await user.upload(
      screen.getByLabelText('Thêm tệp'),
      new File(['image'], 'story.webp', { type: 'image/webp' }),
    )
    expect(await screen.findByText('Sẵn sàng đính kèm')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Đăng câu chuyện' }))

    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ mediaIds: [mediaId] }),
      expect.any(String),
    )
  })

  it('keeps an unfinished story and its identity after closing and reopening the editor', async () => {
    const user = userEvent.setup()
    render(<CommunityPostComposer topics={topics} />)
    await user.click(screen.getByRole('button', { name: 'Viết bài' }))
    await user.type(screen.getByLabelText('Nội dung'), 'Bài viết đang soạn')
    await user.click(screen.getByRole('radio', { name: 'Đăng ẩn danh' }))
    await user.click(screen.getByRole('button', { name: 'Để sau' }))
    await user.click(screen.getByRole('button', { name: 'Viết tiếp' }))
    expect(screen.getByLabelText('Nội dung')).toHaveValue('Bài viết đang soạn')
    expect(screen.getByRole('radio', { name: 'Đăng ẩn danh' })).toBeChecked()
  })

  it('focuses the missing field and retains content when a post has no text or media', async () => {
    const user = userEvent.setup()
    render(<CommunityPostComposer topics={topics} />)
    await user.click(screen.getByRole('button', { name: 'Viết bài' }))
    await user.click(screen.getByRole('button', { name: 'Đăng câu chuyện' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Viết nội dung hoặc')
    expect(screen.getByLabelText('Nội dung')).toHaveFocus()
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('posts text without any topic', async () => {
    const user = userEvent.setup()
    mocks.create.mockResolvedValue({
      post: { postId: '20000000-0000-4000-8000-000000000009' },
      version: 0,
    })
    render(<CommunityPostComposer topics={topics} />)
    await user.click(screen.getByRole('button', { name: 'Viết bài' }))
    await user.type(screen.getByLabelText('Nội dung'), 'Một suy nghĩ')
    await user.click(screen.getByRole('button', { name: 'Đăng câu chuyện' }))

    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ topics: [] }),
      expect.any(String),
    )
    // A POST sends no kind, so an older backend still accepts it.
    expect(mocks.create.mock.calls[0][0]).not.toHaveProperty('kind')
  })

  it('posts media only, with empty text and no topic', async () => {
    const user = userEvent.setup()
    const mediaId = '30000000-0000-4000-8000-000000000001'
    mocks.upload.mockResolvedValue({
      mediaId,
      mediaType: 'IMAGE',
      state: 'READY',
      version: 1,
    })
    mocks.create.mockResolvedValue({
      post: { postId: '20000000-0000-4000-8000-000000000009' },
      version: 0,
    })
    render(<CommunityPostComposer topics={topics} />)
    await user.click(screen.getByRole('button', { name: 'Viết bài' }))
    await user.click(screen.getByRole('button', { name: /^Ảnh \/ video/ }))
    await user.upload(
      screen.getByLabelText('Thêm tệp'),
      new File(['image'], 'story.webp', { type: 'image/webp' }),
    )
    expect(await screen.findByText('Sẵn sàng đính kèm')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Đăng câu chuyện' }))

    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        content: '',
        topics: [],
        mediaIds: [mediaId],
      }),
      expect.any(String),
    )
  })

  it('publishes a Reel from one video with no topic and lands in Reels', async () => {
    const user = userEvent.setup()
    const mediaId = '30000000-0000-4000-8000-000000000002'
    mocks.upload.mockResolvedValue({
      mediaId,
      mediaType: 'VIDEO',
      state: 'READY',
      version: 1,
    })
    mocks.create.mockResolvedValue({
      post: { postId: '20000000-0000-4000-8000-000000000010' },
      version: 0,
    })
    // jsdom loads no media: report a 30-second file once a source is set.
    const src = Object.getOwnPropertyDescriptor(
      HTMLMediaElement.prototype,
      'src',
    )
    const duration = Object.getOwnPropertyDescriptor(
      HTMLMediaElement.prototype,
      'duration',
    )
    onTestFinished(() => {
      if (src) Object.defineProperty(HTMLMediaElement.prototype, 'src', src)
      if (duration)
        Object.defineProperty(HTMLMediaElement.prototype, 'duration', duration)
    })
    Object.defineProperty(HTMLMediaElement.prototype, 'duration', {
      configurable: true,
      get: () => 30,
    })
    Object.defineProperty(HTMLMediaElement.prototype, 'src', {
      configurable: true,
      set(this: HTMLMediaElement) {
        setTimeout(() => this.dispatchEvent(new Event('loadedmetadata')))
      },
    })
    render(<CommunityPostComposer topics={topics} />)
    await user.click(screen.getByRole('button', { name: 'Viết bài' }))
    await user.click(screen.getByRole('radio', { name: 'Reels' }))

    expect(
      screen.getByRole('checkbox', {
        name: 'Câu chuyện của tôi',
        hidden: true,
      }),
    ).not.toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Đăng Reels' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Chọn một video')
    expect(mocks.create).not.toHaveBeenCalled()

    await user.upload(
      screen.getByLabelText('Thêm tệp'),
      new File(['video'], 'reel.mp4', { type: 'video/mp4' }),
    )
    expect(await screen.findByText('Sẵn sàng đính kèm')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Đăng Reels' }))

    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'REEL',
        content: '',
        topics: [],
        mediaIds: [mediaId],
        resourceId: null,
      }),
      expect.any(String),
    )
    expect(mocks.push).toHaveBeenCalledWith('/community/reels')
  })

  it('opens in Reels mode from the quick Reels button', async () => {
    const user = userEvent.setup()
    render(<CommunityPostComposer topics={topics} />)
    await user.click(
      screen.getByRole('button', { name: 'Đăng video vào Reels' }),
    )
    expect(screen.getByRole('radio', { name: 'Reels' })).toBeChecked()
    expect(screen.getByRole('heading', { name: 'Đăng Reels' })).toBeVisible()
  })
})
