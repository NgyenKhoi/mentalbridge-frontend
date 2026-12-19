import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  CompanionChapter,
  CompanionStressSession,
} from '@/lib/companion-state/contract'

import { StressChapterReport } from './StressChapterReport'

const hook = vi.hoisted(() => ({
  state: null as unknown,
  refresh: vi.fn(),
  patch: vi.fn(),
  accountId: 'acct-1' as string | null,
}))
vi.mock('@/features/mam/MamDockSlot', () => ({
  useMamAccountId: () => hook.accountId,
}))
vi.mock('@/features/mam/use-companion-state', () => ({
  useCompanionState: () => ({
    state: hook.state,
    refresh: hook.refresh,
    patch: hook.patch,
  }),
}))

const session = (
  localDate: string,
  before: number,
  after: number | null,
  extra: Partial<CompanionStressSession> = {},
): CompanionStressSession => ({
  id: crypto.randomUUID(),
  localDate,
  before,
  after,
  factors: [],
  tool: 'BREATHE',
  createdAt: `${localDate}T08:00:00.000Z`,
  updatedAt: `${localDate}T08:05:00.000Z`,
  ...extra,
})
// Averages 7,4 -> 4,6 over seven sessions; stretch helps more than breathing.
const WEEK: CompanionStressSession[] = [
  session('2026-12-01', 8, 7, { tool: 'BREATHE', factors: ['work', 'sleep'] }),
  session('2026-12-02', 8, 6, { tool: 'BREATHE', factors: ['work'] }),
  session('2026-12-03', 7, 5, { tool: 'STRETCH', factors: ['work'] }),
  session('2026-12-04', 8, 4, { tool: 'STRETCH', factors: ['family'] }),
  session('2026-12-05', 7, 3, { tool: 'STRETCH', factors: ['family'] }),
  session('2026-12-06', 7, 4, { tool: 'STRETCH', factors: [] }),
  session('2026-12-07', 7, 3, { tool: 'STRETCH', factors: ['sleep'] }),
]
const chapter = (extra: Partial<CompanionChapter> = {}): CompanionChapter => ({
  startedOn: '2026-12-01',
  kind: 'STRESS',
  who5Start: [2, 2, 2, 2, 2],
  who5End: [3, 3, 3, 3, 2],
  updatedAt: '2026-12-08T00:00:00.000Z',
  ...extra,
})
const withState = (
  chapters: CompanionChapter[],
  sessions: CompanionStressSession[] = WEEK,
) => {
  hook.state = { chapters, sessions, commitments: [], focus: null }
}
const page = () => render(<StressChapterReport startedOn="2026-12-01" />)

beforeEach(() => {
  hook.state = null
  hook.accountId = 'acct-1'
  hook.refresh.mockReset().mockResolvedValue(null)
  hook.patch.mockReset().mockResolvedValue({})
})

describe('StressChapterReport', () => {
  it('shows a skeleton while loading and a retry when the state cannot be read', async () => {
    hook.refresh.mockReturnValue(new Promise(() => {}))
    const { container, unmount } = page()
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
    unmount()

    hook.refresh.mockReset().mockResolvedValue(null)
    page()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bạn thử lại sau một chút nhé.',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    await waitFor(() => expect(hook.refresh).toHaveBeenCalledTimes(2))
  })

  it('says so when the chặng is not there', () => {
    withState([])
    page()
    expect(
      screen.getByRole('heading', { name: 'Không thấy chặng này' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Gỡ ngay' })).toHaveAttribute(
      'href',
      '/go-stress',
    )
  })

  it('reads the stress chặng, not a plan chặng that started the same day', () => {
    withState([
      {
        startedOn: '2026-12-01',
        rating: 'HEAVIER',
        updatedAt: '2026-12-08T00:00:00.000Z',
      },
      chapter({ rating: 'LIGHTER' }),
    ])
    page()
    expect(screen.getByRole('button', { name: 'Nhẹ hơn' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Nặng hơn' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('does not take a plan chặng for the stress chặng', () => {
    withState([
      { startedOn: '2026-12-01', updatedAt: '2026-12-08T00:00:00.000Z' },
    ])
    page()
    expect(
      screen.getByRole('heading', { name: 'Không thấy chặng này' }),
    ).toBeInTheDocument()
  })

  it('asks the closing WHO-5 first when it is missing, and saves it on the same chặng', async () => {
    withState([chapter({ who5End: undefined })])
    page()
    expect(
      screen.getByRole('heading', { name: 'Câu cuối của chặng' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Bạn có khá hơn không?')).toBeNull()
    const labels = [
      'Mọi lúc',
      'Hầu hết thời gian',
      'Hơn nửa thời gian',
      'Ít hơn nửa thời gian',
      'Thỉnh thoảng',
    ]
    for (const [at, label] of labels.entries()) {
      await screen.findByText(`Câu ${at + 1}/5`)
      fireEvent.click(screen.getByLabelText(label), { detail: 1 })
      await new Promise((resolve) => setTimeout(resolve, 230))
    }
    await waitFor(() =>
      expect(hook.patch).toHaveBeenCalledWith({
        chapter: {
          startedOn: '2026-12-01',
          kind: 'STRESS',
          who5End: [5, 4, 3, 2, 1],
        },
      }),
    )
  })

  it('answers "Bạn có khá hơn không?" with the figures, what helped and what shakes the user', async () => {
    withState([chapter()])
    page()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Phiếu chặng 7 ngày' }),
    ).toBeInTheDocument()
    expect(screen.getByText('01/12 – 07/12')).toBeInTheDocument()
    expect(screen.getByText('Có. Chỉ số an lạc tăng rõ.')).toBeInTheDocument()
    const figures = screen.getAllByTestId('stress-figures')
    await waitFor(() => expect(figures[0]).toHaveTextContent('40 → 56'), {
      timeout: 3000,
    })
    expect(
      screen.getByText(/Chỉ số an lạc WHO-5, trên 100/),
    ).toBeInTheDocument()
    await waitFor(() => expect(figures[1]).toHaveTextContent('7,4 → 4,6'), {
      timeout: 3000,
    })
    expect(screen.getByText(/Mức căng trung bình, 7 lần/)).toBeInTheDocument()

    const tools = screen
      .getAllByRole('listitem')
      .map((item) => item.textContent)
    expect(tools.slice(0, 2)).toEqual([
      'Giãn người · hạ trung bình 3,4 bậc (5 lần)',
      'Thở chậm · hạ trung bình 1,5 bậc (2 lần)',
    ])
    expect(screen.getByText('Công việc · 3 lần · đã ít đi')).toBeInTheDocument()
    expect(screen.getByText('Gia đình · 2 lần')).toBeInTheDocument()
    // Better: one primary, no pricing and no cheering.
    expect(
      screen.getByText('Giữ nút Cứu nguy 2 phút trên trang chủ nhé.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Bắt đầu chặng mới' }),
    ).toHaveAttribute('href', '/go-stress')
    expect(screen.queryByRole('link', { name: 'Tìm chuyên gia' })).toBeNull()
  })

  it('counts the sessions that settled below five per half, and says faster only when the share rose', () => {
    withState([chapter()])
    page()
    expect(screen.getByText(/Số lần căng hạ xuống dưới 5/)).toHaveTextContent(
      'Cuối chặng bạn hạ được về dưới 5 thường hơn. Số lần căng hạ xuống dưới 5: đầu chặng 0/3, cuối chặng 4/4.',
    )
  })

  it('does not say faster when a big drop still ends high', () => {
    withState(
      [chapter()],
      [
        session('2026-12-01', 9, 7),
        session('2026-12-02', 9, 7),
        session('2026-12-05', 9, 6),
        session('2026-12-06', 9, 6),
      ],
    )
    page()
    const line = screen.getByText(/Số lần căng hạ xuống dưới 5/)
    expect(line).toHaveTextContent(
      'Số lần căng hạ xuống dưới 5: đầu chặng 0/2, cuối chặng 0/2.',
    )
    expect(line).not.toHaveTextContent('thường hơn')
  })

  it('says a tool that raised the stress raised it, and does not hide it as zero', () => {
    withState(
      [chapter()],
      [
        session('2026-12-01', 4, 7, { tool: 'BREATHE' }),
        session('2026-12-02', 5, 5, { tool: 'STRETCH' }),
      ],
    )
    page()
    const items = screen
      .getAllByRole('listitem')
      .map((item) => item.textContent)
    expect(items).toContain('Thở chậm · tăng trung bình 3,0 bậc (1 lần)')
    expect(items).toContain('Giãn người · không đổi (1 lần)')
  })

  it('saves the self-rating in one tap and restores it when saving fails', async () => {
    withState([chapter()])
    page()
    const lighter = screen.getByRole('button', { name: 'Nhẹ hơn' })
    fireEvent.click(lighter)
    expect(lighter).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() =>
      expect(hook.patch).toHaveBeenCalledWith({
        chapter: { startedOn: '2026-12-01', kind: 'STRESS', rating: 'LIGHTER' },
      }),
    )

    hook.patch.mockResolvedValueOnce(null)
    const same = screen.getByRole('button', { name: 'Như cũ' })
    fireEvent.click(same)
    expect(
      await screen.findByText('Chưa lưu được, thử lại nhé.'),
    ).toBeInTheDocument()
    expect(same).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows both when the self-rating and the index disagree, without judging', () => {
    withState([chapter({ rating: 'HEAVIER' })])
    page()
    expect(screen.getByRole('button', { name: 'Nặng hơn' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(
      screen.getByText(
        'Bạn chọn “Nặng hơn”, còn chỉ số cho kết quả khác. Cả hai đều đáng để ý.',
      ),
    ).toBeInTheDocument()
  })

  it('suggests a screening and a specialist when the week was heavier', () => {
    withState([chapter({ who5End: [1, 1, 1, 1, 1] })])
    page()
    expect(screen.getByText('Tuần này nặng hơn lúc đầu.')).toBeInTheDocument()
    expect(
      screen.getByText('Nên làm bài tự đánh giá và trò chuyện với chuyên gia.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Làm bài tự đánh giá' }),
    ).toHaveAttribute('href', '/assessments')
    expect(
      screen.getByRole('link', { name: 'Tìm chuyên gia' }),
    ).toHaveAttribute('href', '/specialists')
    expect(screen.queryByRole('link', { name: 'Bắt đầu chặng mới' })).toBeNull()
  })

  it('treats a low closing index as a reason to talk to someone even when it rose', () => {
    withState([
      chapter({ who5Start: [0, 0, 0, 0, 0], who5End: [2, 2, 2, 1, 0] }),
    ])
    page()
    expect(screen.getByText('Có. Chỉ số an lạc tăng rõ.')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Tìm chuyên gia' }),
    ).toBeInTheDocument()
  })

  it('offers more of the same for an unchanged week', () => {
    withState([chapter({ who5End: [2, 2, 2, 2, 2] })])
    page()
    expect(screen.getByText('Chưa đổi nhiều.')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Thử thêm 7 ngày, hoặc làm bài tự đánh giá để hiểu mình hơn.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Bắt đầu chặng mới' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Làm bài tự đánh giá' }),
    ).toBeInTheDocument()
  })

  it('has an empty state for the sessions only, and keeps the WHO-5 result and the next step', () => {
    withState([chapter()], [session('2026-12-03', 8, null)])
    page()
    expect(
      screen.getByText(
        'Chặng này chưa có lần gỡ nào. Bắt đầu lại khi bạn sẵn sàng nhé.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Bạn có khá hơn không?')).toBeInTheDocument()
    expect(screen.getByText('Có. Chỉ số an lạc tăng rõ.')).toBeInTheDocument()
    expect(screen.queryByText('Mỗi lần gỡ')).toBeNull()
    expect(
      screen.getByRole('link', { name: 'Bắt đầu chặng mới' }),
    ).toHaveAttribute('href', '/go-stress')
  })

  it('still sends a closing WHO-5 of zero to a screening and a specialist when no finished session remains', () => {
    withState(
      [chapter({ who5Start: [2, 2, 2, 2, 2], who5End: [0, 0, 0, 0, 0] })],
      [],
    )
    page()
    expect(screen.getByText('Tuần này nặng hơn lúc đầu.')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Làm bài tự đánh giá' }),
    ).toHaveAttribute('href', '/assessments')
    expect(
      screen.getByRole('link', { name: 'Tìm chuyên gia' }),
    ).toHaveAttribute('href', '/specialists')
    expect(screen.queryByRole('link', { name: 'Bắt đầu chặng mới' })).toBeNull()
  })
})
