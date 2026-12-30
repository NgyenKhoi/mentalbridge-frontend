import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ getLookBack: vi.fn() }))
vi.mock('./browser-look-back', () => api)
const care = vi.hoisted(() => ({
  getCurrentReassessmentSelfReport: vi.fn(),
  getReassessmentContext: vi.fn(),
  createReassessmentSelfReport: vi.fn(),
  replaceReassessmentSelfReport: vi.fn(),
}))
vi.mock('@/features/assessment/api/browser-care', () => care)
const companion = vi.hoisted(() => ({
  state: null as unknown,
  patch: vi.fn(),
}))
vi.mock('@/features/mam/use-companion-state', () => ({
  useCompanionState: () => ({ state: companion.state, patch: companion.patch }),
}))
vi.mock('@/features/mam/MamDockSlot', () => ({
  useMamAccountId: () => 'acct-1',
}))
const events = vi.hoisted(() => ({ dispatchMamEvent: vi.fn() }))
vi.mock('@/features/mam/mam-events', () => events)
const router = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('@/features/resources/api/browser-resources', () => ({
  getResourceCatalogue: vi
    .fn()
    .mockResolvedValue({ items: [], hasMore: false }),
}))
const day = vi.hoisted(() => ({
  getSupportPlanActionOccurrences: vi.fn(),
  getCurrentSupportPlanActions: vi.fn(),
  getEmotionCheckIn: vi.fn(),
}))
vi.mock('@/features/support-plan/api/browser-support-plan-actions', () => ({
  getSupportPlanActionOccurrences: day.getSupportPlanActionOccurrences,
  getCurrentSupportPlanActions: day.getCurrentSupportPlanActions,
}))
vi.mock('@/features/emotion-check-in/api/browser-emotion-check-in', () => ({
  getEmotionCheckIn: day.getEmotionCheckIn,
}))

import type { ReassessmentSummary } from '@/features/assessment/api/care-contract'
import { makeDashboard } from '@/tests/fixtures/look-back'
import {
  context,
  makeSummary,
  report,
} from '@/tests/fixtures/reassessment-review'

import { buildJourney } from './look-back-chapters'
import { composeLookBack, type LookBack } from './look-back-model'
import { LookBackPage } from './LookBackPage'

const summary = (patch: Record<string, unknown> = {}) =>
  makeSummary({
    summaryId: 's1',
    composedAt: '2026-11-08T20:00:00+07:00',
    currentPeriod: {
      startAt: '2026-10-26T00:00:00+07:00',
      endAt: '2026-11-09T00:00:00+07:00',
    },
    previousPeriod: {
      startAt: '2026-10-12T00:00:00+07:00',
      endAt: '2026-10-26T00:00:00+07:00',
    },
    ...patch,
  }) as unknown as ReassessmentSummary

const cycle = (state: string) =>
  ({
    policyVersion: 'support-plan-cycle-v1',
    lengthDays: 14,
    timezone: 'Asia/Ho_Chi_Minh',
    cycleNumber: 2,
    startedOn: '2026-11-09',
    reviewDueOn: '2026-11-22',
    currentDay: 14,
    pausedDays: 0,
    state,
  }) as never

const lookBack = (
  summaries: ReassessmentSummary[],
  state: string | null,
  patch: Partial<LookBack> = {},
): LookBack => {
  const dashboard = makeDashboard(Array(14).fill(4))
  return {
    ...composeLookBack({
      dashboard,
      conversations: null,
      progress: [],
      degraded: false,
    }),
    journey: buildJourney({
      summaries,
      dashboard,
      cycle: state ? cycle(state) : null,
      timeZone: 'Asia/Ho_Chi_Minh',
    }),
    ...patch,
  }
}

const ownWords = {
  selfReportedExperience: {
    state: 'AVAILABLE',
    unavailableReason: null,
    source: { ...report, currentExperience: 'BETTER' },
  },
}

beforeEach(() => {
  vi.clearAllMocks()
  // jsdom has no ResizeObserver; the tab row measures itself with one.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  companion.state = { chapters: [] }
  companion.patch.mockResolvedValue({ chapters: [] })
  care.getCurrentReassessmentSelfReport.mockRejectedValue(new Error('none'))
  care.getReassessmentContext.mockResolvedValue(context)
  care.createReassessmentSelfReport.mockResolvedValue(report)
  day.getSupportPlanActionOccurrences.mockResolvedValue({ occurrences: [] })
  day.getCurrentSupportPlanActions.mockResolvedValue({ focuses: [] })
  day.getEmotionCheckIn.mockRejectedValue(new Error('none'))
})

// The button waits for the saved answers to be read.
const startClosingStep = async () => {
  const start = await screen.findByRole('button', { name: 'Bắt đầu làm lại' })
  await waitFor(() => expect(start).toBeEnabled())
  fireEvent.click(start)
}

describe('LookBackPage', () => {
  it('opens on "Từ lúc bắt đầu" in one tab row with the chặng after it', async () => {
    api.getLookBack.mockResolvedValue(
      lookBack([summary(ownWords)], 'IN_PROGRESS'),
    )
    render(<LookBackPage />)
    const tabs = await screen.findAllByRole('tab')
    expect(screen.getAllByRole('tablist')).toHaveLength(1)
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      'Từ lúc bắt đầu',
      'Chặng 1 · 26/10–8/11',
      'Chặng 2 · đang diễn ra',
    ])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Dễ chịu hơn trước')).toBeInTheDocument()
  })

  it('shows no overview tab before any chặng has closed', async () => {
    api.getLookBack.mockResolvedValue(lookBack([], 'IN_PROGRESS'))
    render(<LookBackPage />)
    await screen.findByRole('heading', { name: 'Bản đồ chòm sao Chặng 1' })
    expect(screen.queryByRole('tab', { name: 'Từ lúc bắt đầu' })).toBeNull()
  })

  it('opens the details of a day from the map, then the next day', async () => {
    const data = lookBack([summary()], 'IN_PROGRESS')
    api.getLookBack.mockResolvedValue(data)
    day.getCurrentSupportPlanActions.mockResolvedValue({
      focuses: [
        {
          actions: [
            { actionId: 'a1', presentation: { title: 'Đi bộ 10 phút' } },
          ],
        },
      ],
    })
    day.getSupportPlanActionOccurrences.mockImplementation(
      async (from: string) => ({
        occurrences:
          from === '2026-11-09'
            ? [
                {
                  occurrenceId: 'o1',
                  actionId: 'a1',
                  localDate: from,
                  scheduledAt: `${from}T01:00:00Z`,
                  displayState: 'COMPLETED',
                  outcomeRecordedAt: `${from}T02:00:00Z`,
                },
              ]
            : [],
      }),
    )
    render(<LookBackPage />)
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Chặng 2, ngày 1, 09/11: Tốt',
      }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Ngày 1 (09/11)' })
    expect(within(dialog).getByText(/Chặng 2 · Thứ Hai/)).toBeInTheDocument()
    expect(await within(dialog).findByText('Đi bộ 10 phút')).toBeInTheDocument()
    expect(day.getEmotionCheckIn).toHaveBeenCalledWith('2026-11-09')

    fireEvent.click(within(dialog).getByRole('button', { name: /Ngày 2/ }))
    expect(
      screen.getByRole('dialog', { name: 'Ngày 2 (10/11)' }),
    ).toBeInTheDocument()
    expect(
      await within(dialog).findByText(
        'Chưa có hoạt động nào được đánh dấu xong vào ngày này.',
      ),
    ).toBeInTheDocument()
  })

  it("says what is missing when a closed chặng's own window cannot be read", async () => {
    api.getLookBack.mockResolvedValueOnce(lookBack([summary()], 'IN_PROGRESS'))
    api.getLookBack.mockRejectedValueOnce(new Error('down'))
    render(<LookBackPage />)
    fireEvent.click(
      await screen.findByRole('button', { name: /^Chặng 1, ngày 1,/ }),
    )
    expect(
      await screen.findByText('Chưa xem được nhật ký của ngày này.'),
    ).toBeInTheDocument()
    expect(api.getLookBack).toHaveBeenLastCalledWith(
      expect.any(String),
      undefined,
      { from: '2026-10-26', to: '2026-11-08' },
    )
  })

  it('closes a due chặng with the feeling and changes, then goes to the screening', async () => {
    api.getLookBack.mockResolvedValue(lookBack([summary()], 'REVIEW_DUE'))
    render(<LookBackPage />)
    await startClosingStep()

    const next = screen.getByRole('button', { name: /Tiếp: bài sàng lọc/ })
    expect(next).toBeDisabled()
    fireEvent.click(screen.getByRole('radio', { name: /Khó khăn hơn trước/ }))
    expect(
      screen.getByRole('link', { name: /Xem chuyên gia/ }),
    ).toHaveAttribute('href', '/specialists')
    fireEvent.click(screen.getByRole('button', { name: 'Bớt tự trách mình' }))
    fireEvent.click(next)

    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(
        '/initial-check?purpose=reassessment',
      ),
    )
    expect(care.createReassessmentSelfReport).toHaveBeenCalledWith(
      {
        currentPeriod: context.currentPeriod,
        currentExperience: 'MORE_DIFFICULT',
        helpfulContext: null,
        difficultContext: null,
      },
      expect.any(String),
    )
    expect(companion.patch).toHaveBeenCalledWith({
      chapter: { startedOn: '2026-11-09', changes: ['LESS_SELF_BLAME'] },
    })
    expect(events.dispatchMamEvent).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'rating', value: 'HEAVIER' }),
    )
  })

  it('keeps the answers and says so when the feeling could not be saved', async () => {
    care.createReassessmentSelfReport.mockRejectedValue(new Error('down'))
    api.getLookBack.mockResolvedValue(lookBack([summary()], 'REVIEW_DUE'))
    render(<LookBackPage />)
    await startClosingStep()
    fireEvent.click(screen.getByRole('radio', { name: /Dễ chịu hơn trước/ }))
    fireEvent.click(screen.getByRole('button', { name: /Tiếp: bài sàng lọc/ }))
    expect(
      await screen.findByText('Chưa lưu được cảm nhận. Bạn thử lại nhé.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('radio', { name: /Dễ chịu hơn trước/ }),
    ).toBeChecked()
    expect(router.push).not.toHaveBeenCalled()
    expect(companion.patch).not.toHaveBeenCalled()
  })

  it('replaces the answer saved earlier today instead of adding a second one', async () => {
    care.getCurrentReassessmentSelfReport.mockResolvedValue({
      ...report,
      authoredAt: '2026-11-22T03:00:00Z',
    })
    care.replaceReassessmentSelfReport.mockResolvedValue(report)
    api.getLookBack.mockResolvedValue(lookBack([summary()], 'REVIEW_DUE'))
    render(<LookBackPage />)
    // Saved answers turn the banner into the next step.
    expect(
      await screen.findByRole('link', { name: 'Làm lại bài sàng lọc' }),
    ).toHaveAttribute('href', '/initial-check?purpose=reassessment')
    fireEvent.click(screen.getByRole('button', { name: 'Sửa cảm nhận' }))
    expect(
      screen.getByRole('radio', { name: /Dễ chịu hơn trước/ }),
    ).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Lưu và để sau' }))
    await waitFor(() =>
      expect(care.replaceReassessmentSelfReport).toHaveBeenCalled(),
    )
    expect(care.createReassessmentSelfReport).not.toHaveBeenCalled()
    expect(router.push).not.toHaveBeenCalled()
  })

  it('puts the two sources side by side on a chặng tab, without a verdict or an edit', async () => {
    const opposite = summary({
      ...ownWords,
      screening: {
        state: 'AVAILABLE',
        trends: [
          {
            instrument: 'GAD7',
            state: 'AVAILABLE',
            scoringVersion: 'v1',
            previous: {
              assessmentId: 'a1',
              questionnaireVersion: 'v1',
              submittedAt: '2026-10-25T00:00:00Z',
              totalScore: 6,
              screeningLevel: 'MILD',
            },
            current: {
              assessmentId: 'a2',
              questionnaireVersion: 'v1',
              submittedAt: '2026-11-08T00:00:00Z',
              totalScore: 9,
              screeningLevel: 'MILD',
            },
            rawDelta: 3,
            direction: 'INCREASED',
          },
        ],
      },
    })
    api.getLookBack.mockResolvedValue(lookBack([opposite], 'IN_PROGRESS'))
    render(<LookBackPage />)
    fireEvent.click(await screen.findByRole('tab', { name: /Chặng 1/ }))
    const both = screen.getByRole('region', { name: 'Đối chiếu góc nhìn' })
    expect(both).toHaveTextContent('mức GAD-7 thì nhích lên')
    expect(screen.queryByRole('button', { name: /Sửa/ })).toBeNull()
    expect(screen.queryByText(/Chặng này nặng hơn/)).toBeNull()
  })

  it('keeps the specialist card on screen whenever the screening points there', async () => {
    api.getLookBack.mockResolvedValue(
      lookBack([summary(ownWords)], 'IN_PROGRESS', {
        professionalPointer: true,
      }),
    )
    render(<LookBackPage />)
    const card = await screen.findByRole('region', {
      name: 'Gợi ý kết nối chuyên gia',
    })
    expect(within(card).getByRole('link')).toHaveAttribute(
      'href',
      '/specialists',
    )
  })

  it('lights the days of one mood in the sky, dims the rest and shows all again', async () => {
    api.getLookBack.mockResolvedValue(lookBack([summary()], 'IN_PROGRESS'))
    render(<LookBackPage />)
    const stars = await screen.findAllByRole('button', {
      name: /^Chặng \d+, ngày \d+,/,
    })
    expect(stars.every((star) => !star.dataset.filter)).toBe(true)

    const chip = screen.getByRole('button', { name: /Ngày vui/ })
    fireEvent.click(chip)
    expect(chip).toHaveAttribute('aria-pressed', 'true')
    const lit = stars.filter((star) => star.dataset.filter === 'match')
    expect(
      lit.length + stars.filter((s) => s.dataset.filter === 'dim').length,
    ).toBe(stars.length)
    expect(screen.getByRole('status')).toHaveTextContent(
      lit.length > 0 ? `${lit.length} ngày vui` : 'Chưa có ngày vui nào',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Hiện tất cả' }))
    expect(chip).toHaveAttribute('aria-pressed', 'false')
    expect(stars.every((star) => !star.dataset.filter)).toBe(true)
  })

  it('offers a retry after a failed load', async () => {
    api.getLookBack.mockRejectedValueOnce(new Error('down'))
    api.getLookBack.mockResolvedValue(lookBack([], 'IN_PROGRESS'))
    render(<LookBackPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }))
    expect(
      await screen.findByRole('heading', { name: 'Bản đồ chòm sao Chặng 1' }),
    ).toBeInTheDocument()
  })

  it('MB-1684 waits for the saved answers before the closing step can open', async () => {
    let answer: (value: unknown) => void = () => undefined
    care.getCurrentReassessmentSelfReport.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    api.getLookBack.mockResolvedValue(lookBack([summary()], 'REVIEW_DUE'))
    render(<LookBackPage />)
    const start = await screen.findByRole('button', {
      name: 'Bắt đầu làm lại',
    })
    expect(start).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Khép chặng' })).toBeDisabled()
    await act(async () =>
      answer({ ...report, helpfulContext: 'Đi bộ buổi sáng' }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Sửa cảm nhận' }))
    expect(screen.getByDisplayValue('Đi bộ buổi sáng')).toBeInTheDocument()
  })
})
