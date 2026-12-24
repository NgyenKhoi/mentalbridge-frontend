import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ChapterDetail } from '@/features/look-back/ChapterDetail'
import type { LookBackChapter } from '@/features/look-back/look-back-chapters'

import { PlanChapterOutcome } from './PlanChapterOutcome'

const hook = vi.hoisted(() => ({ state: null as unknown }))
vi.mock('@/features/mam/MamDockSlot', () => ({
  useMamAccountId: () => 'acct-1',
}))
vi.mock('@/features/mam/use-companion-state', () => ({
  useCompanionState: () => ({ state: hook.state }),
}))

const days = (levels: (number | null)[]) =>
  levels.map((emotionLevel, index) => ({
    localDate: `2026-12-${String(index + 1).padStart(2, '0')}`,
    emotionLevel,
  }))
const chapter = (
  levels: (number | null)[] | null,
  direction:
    'INCREASED' | 'DECREASED' | 'UNCHANGED' | 'INSUFFICIENT_DATA' = 'UNCHANGED',
): LookBackChapter =>
  ({
    number: 2,
    summaryId: 's-2',
    startLocalDate: '2026-12-01',
    endLocalDate: '2026-12-14',
    composedAt: '2026-12-14T00:00:00.000Z',
    screening: [
      {
        instrument: 'PHQ9',
        previous: { instrument: 'PHQ9', level: 'MILD', score: 6 },
        current: { instrument: 'PHQ9', level: 'MILD', score: 6 },
        direction,
      },
    ],
    support: {
      completed: 3,
      skipped: 1,
      previousCompleted: 2,
      previousSkipped: 2,
    },
    journal: { current: 2, previous: 1 },
    reflections: [],
    days: levels && days(levels),
    goodDays: null,
    checkInDays: null,
    previousCheckInDays: null,
  }) as unknown as LookBackChapter

// Week one 2.0 (low days recover in two days), week two 4.0.
const BETTER = [2, null, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4]

beforeEach(() => {
  hook.state = null
})

describe('PlanChapterOutcome', () => {
  it('shows the mood of both weeks without judging the chặng', () => {
    render(<PlanChapterOutcome chapter={chapter(BETTER)} />)
    expect(
      screen.getByRole('heading', { name: 'Chặng này qua ghi nhận của bạn' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(/nhẹ hơn tuần đầu|nặng hơn|Chưa đổi nhiều/),
    ).toBeNull()
    expect(screen.getByText('Cảm xúc trung bình')).toBeInTheDocument()
    expect(screen.getByText('2,8 / 5')).toBeInTheDocument()
    expect(screen.getByText('4,0 / 5')).toBeInTheDocument()
    expect(screen.getByText('+1,2 điểm')).toBeInTheDocument()
  })

  it('says how long a heavy day takes to settle, with the week before', () => {
    const levels = [2, 3, 4, 4, 4, 4, 4, 1, null, 3, 4, 4, 4, 4]
    render(<PlanChapterOutcome chapter={chapter(levels)} />)
    expect(
      screen.getByText('Thời gian ổn lại sau một ngày nặng'),
    ).toBeInTheDocument()
    expect(screen.getByText('1,0 ngày')).toBeInTheDocument()
    expect(screen.getByText('2,0 ngày')).toBeInTheDocument()
    expect(screen.getByText('Chậm hơn 1,0 ngày')).toBeInTheDocument()
  })

  it('says a heavy day settles faster, or the same, without colouring either', () => {
    const faster = [2, null, null, null, null, 3, 3, 2, 3, 3, 3, 3, 3, 3]
    const { rerender } = render(
      <PlanChapterOutcome chapter={chapter(faster)} />,
    )
    expect(screen.getByText('Nhanh hơn 4,0 ngày')).toBeInTheDocument()
    const same = [2, 3, 3, 3, 3, 3, 3, 2, 3, 3, 3, 3, 3, 3]
    rerender(<PlanChapterOutcome chapter={chapter(same)} />)
    expect(screen.getByText('Như tuần trước')).toBeInTheDocument()
  })

  it('never turns a band that went up into a verdict on the chặng', () => {
    render(<PlanChapterOutcome chapter={chapter(BETTER, 'INCREASED')} />)
    expect(screen.queryByText(/nặng hơn/)).toBeNull()
  })

  it('is hidden when only an unchanged band is known', () => {
    const { container } = render(
      <PlanChapterOutcome chapter={chapter(null, 'UNCHANGED')} />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the self-report frozen in the summary before an older companion rating', () => {
    hook.state = { chapters: [{ startedOn: '2026-12-01', rating: 'HEAVIER' }] }
    const own = {
      ...chapter(null, 'INSUFFICIENT_DATA'),
      selfReport: {
        experience: 'BETTER',
        helpfulContext: null,
        difficultContext: null,
      },
    } as LookBackChapter
    render(<PlanChapterOutcome chapter={own} />)
    expect(screen.getByText('Bạn tự thấy:')).toBeInTheDocument()
    expect(screen.getByText('Dễ chịu hơn trước')).toBeInTheDocument()
    expect(screen.queryByText('Nặng hơn')).toBeNull()
  })

  it('says how many of the completed activities helped, counted past the three examples', () => {
    const plan = {
      ...chapter(BETTER),
      support: {
        completed: 10,
        skipped: 0,
        previousCompleted: 8,
        previousSkipped: 1,
      },
      helpful: { rated: 10, helpful: 7 },
    } as LookBackChapter
    render(<PlanChapterOutcome chapter={plan} />)
    expect(screen.getByText('Việc giúp được bạn: 7/10')).toBeInTheDocument()
  })

  it('says how many activities are still unrated, and hides the share when it cannot be known', () => {
    const plan = (
      helpful: LookBackChapter['helpful'],
      completed: number | null,
    ) =>
      ({
        ...chapter(BETTER),
        support: {
          completed,
          skipped: 0,
          previousCompleted: null,
          previousSkipped: null,
        },
        helpful,
      }) as LookBackChapter
    const { rerender } = render(
      <PlanChapterOutcome chapter={plan({ rated: 4, helpful: 4 }, 10)} />,
    )
    expect(
      screen.getByText('Việc giúp được bạn: 4/10 (còn 6 việc chưa đánh giá)'),
    ).toBeInTheDocument()
    rerender(<PlanChapterOutcome chapter={plan(null, 10)} />)
    expect(screen.queryByText(/Việc giúp được bạn/)).toBeNull()
    rerender(<PlanChapterOutcome chapter={plan({ rated: 0, helpful: 0 }, 0)} />)
    expect(screen.queryByText(/Việc giúp được bạn/)).toBeNull()
    rerender(
      <PlanChapterOutcome chapter={plan({ rated: 2, helpful: 2 }, null)} />,
    )
    expect(screen.queryByText(/Việc giúp được bạn/)).toBeNull()
  })

  it('keeps the activity share when no verdict can be drawn', () => {
    const plan = {
      ...chapter(null, 'INSUFFICIENT_DATA'),
      support: {
        completed: 10,
        skipped: 0,
        previousCompleted: null,
        previousSkipped: null,
      },
      helpful: { rated: 10, helpful: 7 },
    } as LookBackChapter
    render(<PlanChapterOutcome chapter={plan} />)
    expect(screen.getByText('Việc giúp được bạn: 7/10')).toBeInTheDocument()
  })

  it('is hidden with nothing to compare', () => {
    const { container } = render(
      <PlanChapterOutcome chapter={chapter(null, 'INSUFFICIENT_DATA')} />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the self-rating saved for that cycle, matched by its start date', () => {
    hook.state = {
      chapters: [
        { startedOn: '2026-11-17', rating: 'HEAVIER' },
        { startedOn: '2026-12-01', rating: 'LIGHTER' },
      ],
    }
    render(<PlanChapterOutcome chapter={chapter(BETTER)} />)
    expect(screen.getByText('Nhẹ hơn')).toBeInTheDocument()
  })
})

describe('PlanChapterOutcome same-day stress chặng', () => {
  it('shows the plan self-rating, never the one of a stress chặng that began the same day', () => {
    hook.state = {
      chapters: [
        { startedOn: '2026-12-01', kind: 'STRESS', rating: 'HEAVIER' },
        { startedOn: '2026-12-01', rating: 'LIGHTER' },
      ],
    }
    render(<PlanChapterOutcome chapter={chapter(BETTER)} />)
    expect(screen.getByText('Nhẹ hơn')).toBeInTheDocument()
    expect(screen.queryByText('Nặng hơn')).toBeNull()
  })

  it('shows no self-rating when only a stress chặng has one', () => {
    hook.state = {
      chapters: [
        { startedOn: '2026-12-01', kind: 'STRESS', rating: 'HEAVIER' },
      ],
    }
    render(<PlanChapterOutcome chapter={chapter(BETTER)} />)
    expect(screen.queryByText(/Bạn tự thấy/)).toBeNull()
  })
})

describe('ChapterDetail', () => {
  it('puts the outcome before the screening result and keeps the existing sections', () => {
    render(<ChapterDetail chapter={chapter(BETTER)} titles={new Map()} />)
    const headings = screen
      .getAllByRole('heading', { level: 3 })
      .map((item) => item.textContent)
    expect(headings.slice(0, 2)).toEqual([
      'Chặng này qua ghi nhận của bạn',
      'Kết quả tự đánh giá',
    ])
  })
})
