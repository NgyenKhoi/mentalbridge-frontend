import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'

import type { ChapterCloseDraft } from './ChapterCloseStep'
import { ChapterCloseStep } from './ChapterCloseStep'
import LookBackScreen from './LookBackScreen'
import type { LookBack } from './look-back-model.generated'

const mockPush = jest.fn()
const mockLookBack = jest.fn()
const mockLoadDay = jest.fn()

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: (href: unknown) => mockPush(href) },
  useLocalSearchParams: () => ({}),
}))
jest.mock('@/auth/session-context', () => ({
  useSession: () => ({ session: { subject: 'user-1', role: 'USER' } }),
}))
jest.mock('@/parity/use-owner-client', () => ({ useOwnerClient: () => ({}) }))
jest.mock('@/mam/use-companion-state', () => ({
  useCompanionState: () => ({ state: null, patch: jest.fn() }),
}))
jest.mock('./look-back-api', () => ({
  createLookBackApi: () => mockLookBack,
  createDayDetailApi: () => mockLoadDay,
  loadResourceTitles: jest.fn().mockResolvedValue(new Map()),
  loadCurrentSelfReport: jest.fn().mockResolvedValue(null),
  saveSelfReport: jest.fn(),
}))

const levels = [4, 4, 3, null, 2, 3, 3, 4, 5, 5, 4, 4, 3, 4]
const dayList = levels.map((emotionLevel, index) => ({
  localDate: `2026-11-${String(index + 1).padStart(2, '0')}`,
  emotionLevel,
}))
const chapter = {
  number: 1,
  summaryId: 's1',
  startLocalDate: '2026-11-01',
  endLocalDate: '2026-11-14',
  composedAt: '2026-11-15T00:00:00Z',
  screening: [],
  support: {
    completed: 5,
    skipped: 1,
    previousCompleted: null,
    previousSkipped: null,
  },
  journal: { current: null, previous: null },
  reflections: [],
  helpful: null,
  days: dayList,
  goodDays: 8,
  checkInDays: 13,
  previousCheckInDays: null,
  selfReport: {
    experience: 'BETTER',
    helpfulContext: 'Đi bộ buổi sáng',
    difficultContext: null,
  },
}
const lookBack = (overrides: Partial<LookBack> = {}) =>
  ({
    startLocalDate: '2026-11-01',
    asOfLocalDate: '2026-11-14',
    days: dayList.map((day) => ({
      ...day,
      journalEntries: 0,
      supportCompleted: 1,
    })),
    weeks: [],
    recordDays: 13,
    narrative: 'STEADY',
    appointments: null,
    completedSessions: null,
    conversations: [],
    screening: [],
    professionalPointer: false,
    nextStep: 'PLAN',
    partial: false,
    journey: {
      baseline: [],
      chapters: [chapter],
      running: null,
      closedAwaitingChoice: false,
    },
    ...overrides,
  }) as unknown as LookBack

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <LookBackScreen />
    </QueryClientProvider>,
  )
}

describe('LookBackScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockLoadDay.mockResolvedValue({ activities: [], checkIn: null })
  })

  it('opens on "Từ lúc bắt đầu" and shows what the user said about a chặng', async () => {
    mockLookBack.mockResolvedValue(lookBack())
    await renderScreen()
    expect(
      await screen.findByText('Bản đồ chòm sao từ lúc bắt đầu'),
    ).toBeOnTheScreen()
    expect(screen.getByText('Bạn đã nói')).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('tab', { name: 'Chặng 1 · 1–14/11' }),
    )
    expect(await screen.findByText('Bạn nói về chặng này')).toBeOnTheScreen()
    expect(screen.getByText('Dễ chịu hơn trước')).toBeOnTheScreen()
    expect(screen.getByText('Bản đồ chòm sao Chặng 1')).toBeOnTheScreen()
  })

  it('opens a day in the bottom sheet and loads its details once', async () => {
    mockLookBack.mockResolvedValue(lookBack())
    await renderScreen()
    await fireEvent.press(
      await screen.findByRole('tab', { name: 'Chặng 1 · 1–14/11' }),
    )
    await fireEvent.press(
      await screen.findByLabelText('Ngày 3, 03/11: Bình thường'),
    )
    expect(await screen.findByText('Ngày 3 (03/11)')).toBeOnTheScreen()
    expect(
      screen.getByText('Nặng hơn lần ghi trước (02/11).'),
    ).toBeOnTheScreen()
    await waitFor(() =>
      expect(mockLoadDay).toHaveBeenCalledWith('2026-11-03', true),
    )
    expect(
      await screen.findByText('Bạn chưa viết nhật ký vào ngày này.'),
    ).toBeOnTheScreen()
  })

  it('offers "Từ lúc bắt đầu" with more than one chặng and keeps the empty states', async () => {
    mockLookBack.mockResolvedValue(
      lookBack({
        journey: {
          baseline: [],
          chapters: [chapter, { ...chapter, number: 2, summaryId: 's2' }],
          running: null,
          closedAwaitingChoice: false,
        },
      } as Partial<LookBack>),
    )
    await renderScreen()
    expect(await screen.findByText('Từ lúc bắt đầu')).toBeOnTheScreen()
    expect(screen.getByText('Bản đồ chòm sao từ lúc bắt đầu')).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('tab', { name: 'Chặng 2 · 1–14/11' }),
    )
    expect(await screen.findByText('Bản đồ chòm sao Chặng 2')).toBeOnTheScreen()
  })

  it('says what happened and offers a retry when nothing loads', async () => {
    mockLookBack.mockRejectedValueOnce(new Error('offline'))
    await renderScreen()
    expect(
      await screen.findByText('Chưa tải được phần nhìn lại'),
    ).toBeOnTheScreen()
    mockLookBack.mockResolvedValue(lookBack())
    await fireEvent.press(screen.getByText('Thử lại'))
    expect(
      await screen.findByText('Bản đồ chòm sao từ lúc bắt đầu'),
    ).toBeOnTheScreen()
  })

  it('shows the way in to the close step for a due chặng', async () => {
    mockLookBack.mockResolvedValue(
      lookBack({
        journey: {
          baseline: [],
          chapters: [chapter],
          running: {
            number: 2,
            startLocalDate: '2026-11-15',
            currentDay: 14,
            lengthDays: 14,
            state: 'REVIEW_DUE',
            goodDays: null,
            supportCompleted: null,
            days: [],
          },
          closedAwaitingChoice: false,
        },
      } as Partial<LookBack>),
    )
    await renderScreen()
    expect(await screen.findByText('Chặng 2 đã đủ 14 ngày')).toBeOnTheScreen()
    await fireEvent.press(screen.getAllByText('Khép chặng')[0]!)
    expect(await screen.findByText('Khép chặng 2')).toBeOnTheScreen()
  })
})

describe('ChapterCloseStep', () => {
  const setup = async () => {
    const saved: ChapterCloseDraft[] = []
    const later: ChapterCloseDraft[] = []
    await render(
      <ChapterCloseStep
        chapterNumber={1}
        dateRangeLabel="1–14/11"
        onDismissLater={jest.fn()}
        onSaveAndLater={(draft) => later.push(draft)}
        onContinueScreening={(draft) => saved.push(draft)}
        onOpenExperts={jest.fn()}
      />,
    )
    return { saved, later }
  }

  it('needs a feeling before the screening, limits changes to two and points to experts on a hard chặng', async () => {
    const { saved } = await setup()
    const next = screen.getByLabelText('Tiếp: bài sàng lọc (khoảng 3 phút)')
    expect(next).toBeDisabled()
    await fireEvent.press(screen.getByLabelText('Khó khăn hơn trước'))
    expect(screen.getByText('Xem chuyên gia')).toBeOnTheScreen()
    await fireEvent.press(screen.getByLabelText('Hiểu mình hơn'))
    await fireEvent.press(screen.getByLabelText('Bình tĩnh lại nhanh hơn'))
    await fireEvent.press(screen.getByLabelText('Việc hằng ngày dễ hơn'))
    expect(screen.getByText('Chọn tối đa 2')).toBeOnTheScreen()
    expect(
      screen.getByLabelText('Việc hằng ngày dễ hơn').props.accessibilityState,
    ).toMatchObject({
      checked: false,
      disabled: true,
    })
    await fireEvent.press(next)
    expect(saved).toEqual([
      {
        feeling: 'MORE_DIFFICULT',
        changedAspects: ['UNDERSTAND_SELF', 'CALM_FASTER'],
        helpfulContext: '',
        difficultContext: '',
      },
    ])
  })

  it('saves for later without a feeling by just closing', async () => {
    const { later } = await setup()
    await fireEvent.press(screen.getByLabelText('Lưu và để sau'))
    expect(later).toEqual([])
  })
})
