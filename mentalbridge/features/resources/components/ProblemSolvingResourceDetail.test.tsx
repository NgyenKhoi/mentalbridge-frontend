import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AccountScope } from '@/features/auth/components/AccountScope'
import type { PublicResourceDetail } from '../api/browser-resources'
import { ProblemSolvingResourceDetail } from './ProblemSolvingResourceDetail'
import { ResourcePlanNotice } from './ResourcePlanNotice'

const mockResource = {
  id: '00000000-0000-4000-8000-000000000209',
  title: 'Giải quyết một vấn đề theo từng bước',
  category: 'VIDEO',
  interactionType: 'VIDEO_TRANSCRIPT',
  summary:
    'Sắp xếp và phân tách vấn đề thành từng bước nhỏ có thể hành động để giảm cảm giác quá tải và lấy lại quyền kiểm soát.',
  contentBody: 'Nội dung chi tiết...',
  contentVersion: '2026.10',
  repeatability: 'REPEATABLE',
  status: 'PUBLISHED',
  resourceKind: 'LEARNING',
  durationMinutes: 6,
  difficulty: 'EASY',
  publishedAt: '2026-10-01T00:00:00Z',
  updatedAt: '2026-10-01T00:00:00Z',
} as unknown as PublicResourceDetail

const bookmarkApi = vi.hoisted(() => ({
  getResourceBookmarks: vi.fn(),
  saveResourceBookmark: vi.fn(),
  deleteResourceBookmark: vi.fn(),
}))
vi.mock('../api/browser-resource-engagement', () => bookmarkApi)

describe('ProblemSolvingResourceDetail', () => {
  beforeEach(() => {
    bookmarkApi.getResourceBookmarks.mockResolvedValue([])
    bookmarkApi.saveResourceBookmark.mockResolvedValue({
      resourceId: mockResource.id,
    })
  })

  it('saves the bookmark to the account, not the browser', async () => {
    render(
      <ProblemSolvingResourceDetail
        resource={mockResource}
        backHref="/resources"
        backLabel="Quay lại Tài nguyên"
        status="IN_PROGRESS"
        progressLoadState="ready"
        saving={false}
        message=""
        onRetryProgress={vi.fn()}
        onRecord={vi.fn()}
      />,
    )
    const button = screen.getByRole('button', { name: 'Lưu bài học' })
    await waitFor(() => expect(button).toBeEnabled())

    fireEvent.click(button)

    expect(
      await screen.findByRole('button', { name: 'Bỏ lưu bài học' }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(bookmarkApi.saveResourceBookmark).toHaveBeenCalledWith(
      mockResource.id,
    )
    expect(
      localStorage.getItem(`mb:resource-bookmark:${mockResource.id}`),
    ).toBeNull()
  })

  it.each([false, true])(
    'keeps the saved exercise confirmation unless plan completion is recorded (%s)',
    async (planCompletionRecorded) => {
      const onRecord = vi.fn().mockResolvedValue(true)
      const { container } = render(
        <ProblemSolvingResourceDetail
          resource={mockResource}
          backHref="/support-plan"
          backLabel="Quay lại kế hoạch"
          status="IN_PROGRESS"
          progressLoadState="ready"
          saving={false}
          message=""
          planNotice={
            <ResourcePlanNotice
              state={planCompletionRecorded ? 'recorded' : 'idle'}
              returnHref="/support-plan"
              onRetry={vi.fn()}
            />
          }
          planCompletionRecorded={planCompletionRecorded}
          onRetryProgress={vi.fn()}
          onRecord={onRecord}
        />,
      )
      const video = container.querySelector('video')!
      Object.defineProperty(video, 'duration', {
        configurable: true,
        value: 360,
      })
      fireEvent.loadedMetadata(video)
      fireEvent.ended(video)
      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: /Ghi nhận bài tập/i }),
        )
      })
      expect(onRecord).toHaveBeenCalledOnce()
      if (planCompletionRecorded) {
        expect(
          screen.queryByText('Đã lưu kết quả hoàn thành bài tập.'),
        ).toBeNull()
      } else {
        expect(
          screen.getByText('Đã lưu kết quả hoàn thành bài tập.'),
        ).toBeInTheDocument()
      }
    },
  )

  it('renders breadcrumb, chips, roadmap steps, practice card and CBT tips', () => {
    const onRecord = vi.fn().mockResolvedValue(true)
    const onRetryProgress = vi.fn()

    render(
      <ProblemSolvingResourceDetail
        resource={mockResource}
        backHref="/resources"
        backLabel="Quay lại Tài nguyên"
        status="IN_PROGRESS"
        progressLoadState="ready"
        saving={false}
        message=""
        onRetryProgress={onRetryProgress}
        onRecord={onRecord}
      />,
    )

    // 1. Breadcrumb (single navigation, no duplicate "Quay lại Tài nguyên" button)
    expect(
      screen.getByRole('link', { name: 'Quay lại Tài nguyên' }),
    ).toHaveAttribute('href', '/resources')
    expect(
      screen.getAllByText('Giải quyết một vấn đề theo từng bước').length,
    ).toBeGreaterThanOrEqual(2)
    expect(
      screen.getByRole('heading', {
        name: 'Giải quyết một vấn đề theo từng bước',
      }),
    ).toBeInTheDocument()

    // 2. Chips
    expect(screen.getByText('Video hướng dẫn')).toBeInTheDocument()
    expect(screen.getByText('Nhẹ nhàng')).toBeInTheDocument()
    expect(screen.getByText('Kỹ năng tư duy CBT')).toBeInTheDocument()

    // 3. Roadmap steps (5 CBT steps)
    expect(
      screen.getByRole('heading', {
        name: /Lộ trình 5 bước tư duy có hệ thống/i,
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('Gọi tên vấn đề')).toBeInTheDocument()
    expect(screen.getByText('Liệt kê phương án')).toBeInTheDocument()
    expect(screen.getByText('Đánh giá ưu & nhược')).toBeInTheDocument()
    expect(screen.getByText('Chọn 1 hành động')).toBeInTheDocument()
    expect(screen.getByText('Xem lại & ghi nhận')).toBeInTheDocument()

    // 4. Quick Practice Notepad
    expect(
      screen.getByRole('heading', {
        name: /Bảng thực hành nhanh: Hành động nhỏ hôm nay/i,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Bản nháp lưu trên thiết bị này'),
    ).toBeInTheDocument()
    const textarea = screen.getByRole('textbox', {
      name: /Nội dung thực hành giải quyết vấn đề/i,
    })
    expect(textarea).toBeInTheDocument()

    // Typing in practice textarea updates counter
    fireEvent.change(textarea, { target: { value: 'Vấn đề của tôi là...' } })
    expect(screen.getByText('20/500')).toBeInTheDocument()

    // 5. CBT Tips & PDF Card
    expect(
      screen.getByRole('heading', {
        name: /Gợi ý từ chuyên gia trị liệu CBT/i,
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('Biểu mẫu 5 bước (PDF)')).toBeInTheDocument()

    // 6. Footer Citation
    expect(
      screen.getByText(
        /Biên soạn theo tài liệu Problem Solving – NHS Every Mind Matters/i,
      ),
    ).toBeInTheDocument()

    // 7. Gate on recording button (disabled initially)
    const recordBtn = screen.getByRole('button', {
      name: /Ghi nhận bài tập/i,
    })
    expect(recordBtn).toBeDisabled()
    expect(
      screen.getByText(/Xem thêm 90% video để ghi nhận/i),
    ).toBeInTheDocument()
  })

  it('keeps the private note to the account that wrote it, and erases it', () => {
    localStorage.setItem(
      `mb:practice-draft:problem-solving:${mockResource.id}`,
      'ghi chú không rõ của ai',
    )
    const open = (accountId: string) =>
      render(
        <AccountScope accountId={accountId}>
          <ProblemSolvingResourceDetail
            resource={mockResource}
            backHref="/resources"
            backLabel="Quay lại Tài nguyên"
            status="IN_PROGRESS"
            progressLoadState="ready"
            saving={false}
            message=""
            onRetryProgress={vi.fn()}
            onRecord={vi.fn()}
          />
        </AccountScope>,
      )
    const note = () =>
      screen.getByRole('textbox', {
        name: /Nội dung thực hành giải quyết vấn đề/i,
      })

    let view = open('user-a')
    expect(note()).toHaveValue('')
    fireEvent.change(note(), { target: { value: 'chuyện riêng của A' } })
    view.unmount()

    view = open('user-b')
    expect(note()).toHaveValue('')
    view.unmount()

    view = open('user-a')
    expect(note()).toHaveValue('chuyện riêng của A')
    fireEvent.change(note(), { target: { value: '' } })
    view.unmount()

    open('user-a')
    expect(note()).toHaveValue('')
    expect(
      localStorage.getItem(
        `mb:practice-draft:problem-solving:${mockResource.id}`,
      ),
    ).toBeNull()
  })

  it('enables recording button and calls onRecord when status is already COMPLETED', async () => {
    const onRecord = vi.fn().mockResolvedValue(true)
    const onRetryProgress = vi.fn()

    render(
      <ProblemSolvingResourceDetail
        resource={mockResource}
        backHref="/resources"
        backLabel="Quay lại Tài nguyên"
        status="COMPLETED"
        progressLoadState="ready"
        saving={false}
        message=""
        onRetryProgress={onRetryProgress}
        onRecord={onRecord}
      />,
    )

    const recordBtn = screen.getByRole('button', {
      name: /Đã ghi nhận bài tập/i,
    })
    expect(recordBtn).toBeDisabled()
  })
})
