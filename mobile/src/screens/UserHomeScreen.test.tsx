import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import type { ReactElement } from 'react'
import { ScrollView } from 'react-native'

import { ApiError } from '@/api/api-error'
import { localDateInTimeZone } from '@/resources/resource-model'
import type { EmotionApi } from '@/emotion/emotion-api'
import {
  nativeIds,
  nativeOccurrence,
  nativePlan,
} from '@/support-plan/native-plan-test-fixtures'

import type { HomeApi } from '@/home/home-api'
import {
  activePlanHome,
  firstUseHome,
  freeGuideHome,
  ids,
  pausedPlanHome,
  priorityPlanHome,
} from '@/home/home-test-fixtures'

import { UserHomeScreen } from './UserHomeScreen'

const mockPush = jest.fn()
const mockSetParams = jest.fn()
const mockSignOut = jest.fn()
let focusEffect: (() => void) | undefined
let mockParams: { focus?: string; occurrenceId?: string; actionId?: string } =
  {}

jest.mock('@/notifications/NotificationRoute', () => ({
  NotificationRoute: () => null,
}))

jest.mock('expo-router', () => ({
  router: {
    push: (href: unknown) => mockPush(href),
    setParams: (params: unknown) => mockSetParams(params),
  },
  useFocusEffect: (callback: () => void) => {
    focusEffect = callback
  },
  useLocalSearchParams: () => mockParams,
}))

jest.mock('@/auth/session-context', () => ({
  useSession: () => ({
    session: { subject: 'user-1', role: 'USER' },
    signOut: mockSignOut,
  }),
}))

// Home reads again on return only after its data has aged; the tests move the clock instead of waiting.
async function returnToHomeAfterAWhile() {
  const now = Date.now()
  const clock = jest.spyOn(Date, 'now').mockReturnValue(now + 31_000)
  try {
    await act(async () => focusEffect?.())
  } finally {
    clock.mockRestore()
  }
}

function view(api: HomeApi, ui: ReactElement = <UserHomeScreen api={api} />) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { gcTime: Infinity, retry: false },
      mutations: { gcTime: Infinity, retry: false },
    },
  })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

describe('USER Home next-step hub', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    focusEffect = undefined
    mockParams = {}
  })

  it('shows one first-use action instead of the feature wall', async () => {
    await view({ getNextStep: jest.fn().mockResolvedValue(firstUseHome) })

    await screen.findByText('Bắt đầu bằng một bài sàng lọc ngắn')
    expect(screen.queryByRole('button', { name: 'Đăng xuất' })).toBeNull()
    expect(screen.queryByText('Phiên trò chuyện')).toBeNull()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Bắt đầu sàng lọc' }),
    )
    expect(mockPush).toHaveBeenCalledWith('/(user)/assessment')
  })

  it('keeps FREE resources useful when entitlement cannot be confirmed', async () => {
    await view({ getNextStep: jest.fn().mockResolvedValue(freeGuideHome) })

    await screen.findByText(
      'Chưa xác nhận được lựa chọn theo gói. Bạn vẫn có thể xem gợi ý và tài nguyên miễn phí.',
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Khám phá tài nguyên' }),
    )
    expect(mockPush).toHaveBeenCalledWith('/(user)/resources')
  })

  it('deep-links a supported Journal activity with only authoritative origin IDs', async () => {
    await view({
      getNextStep: jest.fn().mockResolvedValue(activePlanHome('JOURNAL')),
    })

    await screen.findByText('Dành năm phút để chăm sóc bản thân')
    await fireEvent.press(
      screen.getByRole('button', { name: 'Bắt đầu hoạt động' }),
    )
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(user)/journal',
      params: {
        source: 'journal',
        occurrenceId: ids.occurrence,
        actionId: ids.action,
        localDate: '2026-10-29',
      },
    })
  })

  it('keeps the plan cycle line in the next-step card', async () => {
    await view({
      getNextStep: jest.fn().mockResolvedValue(activePlanHome('JOURNAL')),
    })

    expect(await screen.findByText('Chu kỳ 1/14 ngày')).toBeOnTheScreen()
    expect(screen.getByText('1/2 hoàn thành')).toBeOnTheScreen()
    expect(
      screen.getByRole('progressbar', { name: 'Tiến độ hôm nay' }).props
        .accessibilityValue,
    ).toEqual({ min: 0, max: 2, now: 1 })
  })

  it('anchors a Resource activity in the plan without inventing a Content ID', async () => {
    await view({
      getNextStep: jest.fn().mockResolvedValue(activePlanHome('RESOURCE')),
    })

    await screen.findByText('Dành năm phút để chăm sóc bản thân')
    await fireEvent.press(
      screen.getByRole('button', { name: 'Bắt đầu hoạt động' }),
    )
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(user)/support-plan',
      params: {
        source: 'home',
        occurrenceId: ids.occurrence,
        actionId: ids.action,
        actionType: 'RESOURCE',
        localDate: '2026-10-29',
      },
    })
  })

  it.each([
    ['REVIEW_SAFETY_SUPPORT', 'Xem hướng dẫn hỗ trợ'],
    ['FIND_SPECIALIST', 'Tìm chuyên gia'],
  ] as const)(
    'keeps %s primary when an owner plan also exists',
    async (nextAction, label) => {
      await view({
        getNextStep: jest.fn().mockResolvedValue(priorityPlanHome(nextAction)),
      })

      // The "Tìm chuyên gia" shortcut tile shares the primary button's name.
      expect(
        await screen.findByTestId('home-primary-action'),
      ).toHaveTextContent(label)
      expect(
        screen.queryByRole('button', { name: 'Bắt đầu hoạt động' }),
      ).toBeNull()
    },
  )

  it('uses neutral paused-plan language and reconciles when Home is focused again', async () => {
    const getNextStep = jest
      .fn()
      .mockResolvedValueOnce(pausedPlanHome)
      .mockResolvedValueOnce(activePlanHome('EMOTION_CHECK_IN'))
    await view({ getNextStep })

    await screen.findByText('Tiếp tục khi bạn thấy phù hợp')
    await act(async () => focusEffect?.())
    await returnToHomeAfterAWhile()
    await screen.findByText('Dành năm phút để chăm sóc bản thân')
    expect(getNextStep).toHaveBeenCalledTimes(2)
  })

  it('does not read Home again when the user returns within seconds', async () => {
    const getNextStep = jest.fn().mockResolvedValue(pausedPlanHome)
    await view({ getNextStep })

    await screen.findByText('Tiếp tục khi bạn thấy phù hợp')
    await act(async () => focusEffect?.())
    await act(async () => focusEffect?.())
    expect(getNextStep).toHaveBeenCalledTimes(1)
  })

  it('refreshes the owner decision after returning from a Resource occurrence', async () => {
    const completed = {
      ...activePlanHome('RESOURCE'),
      plan: {
        ...activePlanHome('RESOURCE').plan!,
        focus: 'TODAY_DONE' as const,
        today: { total: 2, completed: 2 },
        nextOccurrence: null,
      },
    }
    const getNextStep = jest
      .fn()
      .mockResolvedValueOnce(activePlanHome('RESOURCE'))
      .mockResolvedValueOnce(completed)
    await view({ getNextStep })

    await screen.findByRole('button', { name: 'Bắt đầu hoạt động' })
    await act(async () => focusEffect?.())
    await returnToHomeAfterAWhile()
    await screen.findByText('Không còn hoạt động đang chờ hôm nay')
    expect(
      screen.queryByRole('button', { name: 'Bắt đầu hoạt động' }),
    ).toBeNull()
    expect(getNextStep).toHaveBeenCalledTimes(2)
  })

  it('keeps the last grounded step when a re-entry refresh fails', async () => {
    const getNextStep = jest
      .fn()
      .mockResolvedValueOnce(pausedPlanHome)
      .mockRejectedValueOnce(new Error('offline'))
    await view({ getNextStep })

    await screen.findByText('Tiếp tục khi bạn thấy phù hợp')
    await act(async () => focusEffect?.())
    await returnToHomeAfterAWhile()
    await screen.findByText(
      'Chưa cập nhật được thay đổi mới nhất. Bước đang hiển thị là lần tải gần nhất; bạn có thể thử lại.',
    )
    expect(screen.getByText('Tiếp tục khi bạn thấy phù hợp')).toBeOnTheScreen()
  })

  it('shows an honest recoverable error and keeps secondary tools collapsed', async () => {
    const getNextStep = jest
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(firstUseHome)
    await view({ getNextStep })

    await screen.findByText('Bước tiếp theo tạm thời chưa khả dụng')
    expect(screen.queryByText('Lịch hẹn của tôi')).toBeNull()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tải lại bước tiếp theo' }),
    )
    await screen.findByText('Bắt đầu bằng một bài sàng lọc ngắn')

    await fireEvent.press(
      screen.getByRole('button', { name: 'Các khu vực khác' }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Lịch hẹn của tôi' }),
    )
    expect(mockPush).toHaveBeenCalledWith('/(user)/appointments')
  })
})

describe('USER Home emotion section', () => {
  const emotionApi = (): EmotionApi => ({
    getCheckIn: jest
      .fn()
      .mockRejectedValue(
        new ApiError({ code: 'NOT_FOUND', message: 'Missing', status: 404 }),
      ),
    listCheckIns: jest.fn().mockResolvedValue({
      items: [],
      page: { limit: 7, hasMore: false },
      label: 'SELF_REPORTED_EMOTION',
      interpretation: 'NOT_DIAGNOSIS_OR_RECOVERY',
    }),
    getProgress: jest.fn().mockResolvedValue({
      asOfLocalDate: '2026-10-07',
      timezone: 'Asia/Ho_Chi_Minh',
      currentEmotion: null,
      currentStreak: 0,
      longestStreak: 0,
      windows: ([7, 14, 30] as const).map((days) => ({
        days,
        startLocalDate: '2026-10-01',
        endLocalDate: '2026-10-07',
        checkedInDays: 0,
        totalDays: days,
        distribution: { GREAT: 0, GOOD: 0, OKAY: 0, LOW: 0, VERY_LOW: 0 },
      })),
      label: 'SELF_REPORTED_EMOTION',
      interpretation: 'FACTUAL_COUNTS_NOT_DIAGNOSIS_OR_RECOVERY',
    }),
    createCheckIn: jest.fn(),
    updateCheckIn: jest.fn(),
    deleteCheckIn: jest.fn(),
  })
  const home = () => ({
    getNextStep: jest.fn().mockResolvedValue(firstUseHome),
  })
  const screenWithEmotion = () => (
    <UserHomeScreen api={home()} emotionApi={emotionApi()} />
  )
  const scrollTo = ScrollView.prototype.scrollTo as jest.Mock

  function activityFixture(
    date = localDateInTimeZone(new Date(), 'Asia/Ho_Chi_Minh'),
  ) {
    const home = activePlanHome('EMOTION_CHECK_IN', nativeIds.action)
    const plan = home.plan!
    plan.localDate = date
    plan.nextOccurrence!.occurrenceId = nativeIds.occurrence
    const source = { getNextStep: jest.fn().mockResolvedValue(home) }
    const planApi = {
      getCurrent: jest.fn().mockResolvedValue(nativePlan()),
      getOccurrences: jest.fn().mockResolvedValue({
        supportPlanId: nativeIds.plan,
        supportPlanStatus: 'ACTIVE',
        representationMode: 'NATIVE_V3',
        occurrences: [nativeOccurrence({ localDate: date })],
      }),
    }
    return { source, planApi, emotion: emotionApi() }
  }

  it('starts a Home emotion activity inline and keeps its verified plan context', async () => {
    const f = activityFixture()
    await view(
      f.source,
      <UserHomeScreen
        api={f.source}
        emotionApi={f.emotion}
        planApi={f.planApi}
      />,
    )
    await fireEvent(
      await screen.findByTestId('home-emotion-anchor'),
      'layout',
      {
        nativeEvent: { layout: { x: 0, y: 640, width: 360, height: 500 } },
      },
    )
    await fireEvent.press(await screen.findByTestId('home-primary-action'))
    expect(await screen.findByTestId('emotion-plan-origin')).toBeOnTheScreen()
    expect(scrollTo).toHaveBeenCalledWith({ y: 640, animated: true })
    expect(mockPush).not.toHaveBeenCalled()
    expect(screen.queryByText('NHỊP GHI NHẬN CỦA BẠN')).toBeNull()
    expect(f.emotion.createCheckIn).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByTestId('emotion-return-to-plan'))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(user)/support-plan',
      params: {
        occurrenceId: nativeIds.occurrence,
        actionId: nativeIds.action,
      },
    })
  })

  it('opens a plan entry on Home and consumes its navigation hints', async () => {
    const f = activityFixture()
    mockParams = {
      focus: 'emotion',
      occurrenceId: nativeIds.occurrence,
      actionId: nativeIds.action,
    }
    await view(
      f.source,
      <UserHomeScreen
        api={f.source}
        emotionApi={f.emotion}
        planApi={f.planApi}
      />,
    )
    await fireEvent(
      await screen.findByTestId('home-emotion-anchor'),
      'layout',
      {
        nativeEvent: { layout: { x: 0, y: 640, width: 360, height: 500 } },
      },
    )
    expect(await screen.findByTestId('emotion-plan-origin')).toBeOnTheScreen()
    expect(mockSetParams).toHaveBeenCalledWith({
      focus: undefined,
      occurrenceId: undefined,
      actionId: undefined,
    })
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('keeps an unavailable plan entry inline and retries without saving feelings', async () => {
    const f = activityFixture()
    f.planApi.getCurrent.mockRejectedValueOnce(new Error('offline'))
    await view(
      f.source,
      <UserHomeScreen
        api={f.source}
        emotionApi={f.emotion}
        planApi={f.planApi}
      />,
    )
    await fireEvent.press(await screen.findByTestId('home-primary-action'))
    expect(await screen.findByText(/Chưa tải được hoạt động/)).toBeOnTheScreen()
    expect(screen.queryByTestId('emotion-plan-origin')).toBeNull()
    expect(f.emotion.createCheckIn).not.toHaveBeenCalled()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Thử tải lại hoạt động' }),
    )
    expect(await screen.findByTestId('emotion-plan-origin')).toBeOnTheScreen()
  })

  it('rejects malformed activity hints without reading or writing an activity', async () => {
    const f = activityFixture()
    mockParams = {
      focus: 'emotion',
      occurrenceId: 'invalid',
      actionId: nativeIds.action,
    }
    await view(
      f.source,
      <UserHomeScreen
        api={f.source}
        emotionApi={f.emotion}
        planApi={f.planApi}
      />,
    )
    await fireEvent(
      await screen.findByTestId('home-emotion-anchor'),
      'layout',
      {
        nativeEvent: { layout: { x: 0, y: 640, width: 360, height: 500 } },
      },
    )
    expect(
      await screen.findByText(/Không tìm thấy hoạt động còn phù hợp/),
    ).toBeOnTheScreen()
    expect(f.planApi.getCurrent).not.toHaveBeenCalled()
    expect(f.emotion.createCheckIn).not.toHaveBeenCalled()
  })

  it.each(['past', 'unknown'] as const)(
    'does not offer a check-in for a %s activity',
    async (kind) => {
      const f = activityFixture(kind === 'past' ? '2026-10-13' : undefined)
      if (kind === 'unknown')
        f.planApi.getOccurrences.mockResolvedValue({
          supportPlanId: nativeIds.plan,
          supportPlanStatus: 'ACTIVE',
          representationMode: 'NATIVE_V3',
          occurrences: [],
        })
      await view(
        f.source,
        <UserHomeScreen
          api={f.source}
          emotionApi={f.emotion}
          planApi={f.planApi}
        />,
      )
      await fireEvent.press(await screen.findByTestId('home-primary-action'))
      expect(
        await screen.findByText(
          kind === 'past'
            ? /Hoạt động này thuộc ngày khác/
            : /Không tìm thấy hoạt động còn phù hợp/,
        ),
      ).toBeOnTheScreen()
      expect(screen.queryByTestId('emotion-plan-origin')).toBeNull()
      expect(screen.queryByText('Mức độ cảm nhận')).toBeNull()
      expect(f.emotion.createCheckIn).not.toHaveBeenCalled()
    },
  )

  beforeEach(() => {
    jest.clearAllMocks()
    mockParams = {}
  })

  it('expands the emotion form inline after selecting a mood', async () => {
    await view(home(), screenWithEmotion())

    expect(await screen.findByTestId('home-emotion-anchor')).toBeOnTheScreen()
    expect(screen.getByText(/Tuần này của bạn/)).toBeOnTheScreen()
    expect(screen.queryByText('Mức độ cảm nhận')).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: 'Tốt' }))

    expect(await screen.findByText('Mức độ cảm nhận')).toBeOnTheScreen()
    expect(screen.getByText(/Tuần này của bạn/)).toBeOnTheScreen()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('shows a saved daily check-in on collapsed Home instead of inviting another first entry', async () => {
    const source = emotionApi()
    const date = localDateInTimeZone(new Date(), 'Asia/Ho_Chi_Minh')
    source.listCheckIns = jest.fn().mockResolvedValue({
      items: [{ localDate: date, emotion: 'GOOD' }],
      page: { limit: 30, hasMore: false },
    })
    await view(home(), <UserHomeScreen api={home()} emotionApi={source} />)
    expect(
      await screen.findByText('Đã ghi nhận cảm xúc hôm nay'),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Xem ghi nhận' }),
    ).toBeOnTheScreen()
    expect(screen.queryByText('Chạm để ghi')).toBeNull()
    expect(source.createCheckIn).not.toHaveBeenCalled()
  })

  it('keeps the push invitation inside the bell instead of the Home feed', async () => {
    await view(home(), screenWithEmotion())
    await screen.findByTestId('home-emotion-anchor')
    expect(screen.queryByTestId('push-invite-card')).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: 'Mở thông báo' }))
    expect(screen.getByTestId('notification-panel')).toBeOnTheScreen()
    expect(mockPush).not.toHaveBeenCalled()
    await screen.unmount()

    const safety: HomeApi = {
      getNextStep: jest
        .fn()
        .mockResolvedValue(priorityPlanHome('REVIEW_SAFETY_SUPPORT')),
    }
    await view(
      safety,
      <UserHomeScreen api={safety} emotionApi={emotionApi()} />,
    )
    await screen.findByRole('button', { name: 'Xem hướng dẫn hỗ trợ' })
    expect(screen.queryByTestId('push-invite-card')).toBeNull()
  })

  it('scrolls the section to the top once for focus=emotion, then clears the param', async () => {
    mockParams = { focus: 'emotion' }
    await view(home(), screenWithEmotion())

    await fireEvent(
      await screen.findByTestId('home-emotion-anchor'),
      'layout',
      { nativeEvent: { layout: { x: 0, y: 640, width: 360, height: 500 } } },
    )

    await waitFor(() =>
      expect(scrollTo).toHaveBeenCalledWith({ y: 640, animated: true }),
    )
    expect(mockSetParams).toHaveBeenCalledWith({ focus: undefined })
  })

  it('does not scroll without the focus param', async () => {
    await view(home(), screenWithEmotion())

    await fireEvent(
      await screen.findByTestId('home-emotion-anchor'),
      'layout',
      { nativeEvent: { layout: { x: 0, y: 640, width: 360, height: 500 } } },
    )

    expect(scrollTo).not.toHaveBeenCalled()
    expect(mockSetParams).not.toHaveBeenCalled()
  })
})
