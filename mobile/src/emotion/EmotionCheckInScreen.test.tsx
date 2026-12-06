import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import type { ReactElement } from 'react'

import { mamEventBus } from '@/mam/core/mam-events'
import { setMamAccountId } from '@/mam/mam-account'
import { ApiError } from '@/api/api-error'

import type { EmotionApi } from './emotion-api'
import type {
  EmotionCheckIn,
  EmotionCheckInList,
  EmotionCheckInProgress,
} from './emotion-contract'
import { EmotionCheckInScreen } from './EmotionCheckInScreen'
import {
  nativeIds,
  nativeOccurrence,
  nativePlan,
} from '@/support-plan/native-plan-test-fixtures'

const mockBack = jest.fn()
const mockSignOut = jest.fn()
let mockSubject: string | null = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

jest.mock('expo-router', () => ({
  router: { back: () => mockBack() },
}))

jest.mock('@/auth/session-context', () => ({
  useSession: () => ({
    session: mockSubject ? { subject: mockSubject, role: 'USER' } : null,
    signOut: mockSignOut,
  }),
}))

const today: EmotionCheckIn = {
  id: '11111111-1111-4111-8111-111111111111',
  localDate: '2026-10-07',
  timezone: 'Asia/Ho_Chi_Minh',
  emotion: 'GOOD',
  intensity: 4,
  factors: [],
  note: null,
  sourceLabel: 'SELF_REPORTED_EMOTION',
  clinicalUse: 'NOT_A_DIAGNOSIS_OR_SAFETY_CLASSIFIER',
  revision: 1,
  recordedAt: '2026-10-07T01:00:00.000Z',
  createdAt: '2026-10-07T01:00:00.000Z',
  updatedAt: '2026-10-07T01:00:00.000Z',
}
const earlier: EmotionCheckIn = {
  ...today,
  id: '22222222-2222-4222-8222-222222222222',
  localDate: '2026-10-05',
  emotion: 'OKAY',
  intensity: 2,
}

const emptyList: EmotionCheckInList = {
  items: [],
  page: { limit: 30, hasMore: false },
  label: 'SELF_REPORTED_EMOTION',
  interpretation: 'NOT_DIAGNOSIS_OR_RECOVERY',
}

function progress(
  checkedInDays: readonly [number, number, number] = [0, 0, 0],
): EmotionCheckInProgress {
  return {
    asOfLocalDate: '2026-10-07',
    timezone: 'Asia/Ho_Chi_Minh',
    currentEmotion: checkedInDays[0] ? 'GOOD' : null,
    currentStreak: checkedInDays[0] ? 1 : 0,
    longestStreak: checkedInDays[0] ? 2 : 0,
    windows: ([7, 14, 30] as const).map((days, index) => ({
      days,
      startLocalDate:
        days === 7 ? '2026-10-01' : days === 14 ? '2026-09-24' : '2026-09-08',
      endLocalDate: '2026-10-07',
      checkedInDays: checkedInDays[index] ?? 0,
      totalDays: days,
      distribution: {
        GREAT: 0,
        GOOD: checkedInDays[index] ?? 0,
        OKAY: 0,
        LOW: 0,
        VERY_LOW: 0,
      },
    })),
    label: 'SELF_REPORTED_EMOTION',
    interpretation: 'FACTUAL_COUNTS_NOT_DIAGNOSIS_OR_RECOVERY',
  }
}

function emotionApi(overrides: Partial<EmotionApi> = {}): EmotionApi {
  return {
    getCheckIn: jest.fn().mockResolvedValue(today),
    listCheckIns: jest.fn().mockResolvedValue({
      ...emptyList,
      items: [today, earlier],
    }),
    getProgress: jest.fn().mockResolvedValue(progress([2, 2, 2])),
    createCheckIn: jest.fn().mockResolvedValue(today),
    updateCheckIn: jest.fn().mockResolvedValue({ ...today, revision: 2 }),
    deleteCheckIn: jest.fn().mockResolvedValue({
      localDate: today.localDate,
      deleted: true,
      deletedAt: '2026-10-07T02:00:00.000Z',
    }),
    ...overrides,
  }
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { gcTime: Infinity, retry: false },
      mutations: { gcTime: Infinity, retry: false },
    },
  })
}

async function renderEmotion(
  ui: ReactElement,
  queryClient = createTestQueryClient(),
) {
  const result = await render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  )
  return { ...result, queryClient }
}

const screenFor = (api: EmotionApi) => (
  <EmotionCheckInScreen
    api={api}
    now={() => new Date('2026-10-07T03:00:00.000Z')}
    timezone="Asia/Ho_Chi_Minh"
  />
)

describe('mobile daily emotion check-in journey', () => {
  it('reuses canonical form for an owned plan origin and returns only after explicit choice', async () => {
    const api = emotionApi({
      getCheckIn: jest.fn().mockRejectedValue(
        new ApiError({
          status: 404,
          code: 'EMOTION_CHECK_IN_NOT_FOUND',
          message: 'missing',
        }),
      ),
    })
    const onReturn = jest.fn()
    await renderEmotion(
      <EmotionCheckInScreen
        api={api}
        now={() => new Date('2026-10-07T03:00:00Z')}
        timezone="Asia/Ho_Chi_Minh"
        planOrigin={{
          origin: {
            occurrenceId: nativeIds.occurrence,
            actionId: nativeIds.action,
          },
          plan: nativePlan(),
          occurrence: nativeOccurrence({ localDate: '2026-10-07' }),
          title: 'Dành một phút nhìn lại cảm xúc',
          timezone: 'Asia/Ho_Chi_Minh',
          isToday: true,
        }}
        onReturnToPlan={onReturn}
      />,
    )
    await screen.findByText('Đang ghi nhận cho hoạt động trong kế hoạch')
    await fireEvent.press(await screen.findByRole('radio', { name: 'Tốt' }))
    await fireEvent.press(screen.getByRole('radio', { name: 'Mức cảm nhận 4' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Lưu ghi nhận' }))
    await screen.findByText(
      'Đã lưu ghi nhận cảm xúc. Quay lại để kiểm tra hoạt động trong kế hoạch.',
    )
    expect(onReturn).not.toHaveBeenCalled()
    expect(api.createCheckIn).toHaveBeenCalledWith(
      expect.objectContaining({
        timezone: 'Asia/Ho_Chi_Minh',
        localDate: '2026-10-07',
      }),
      expect.any(String),
    )
    await fireEvent.press(screen.getByTestId('emotion-return-to-plan'))
    expect(onReturn).toHaveBeenCalledTimes(1)
  })
  beforeEach(() => {
    jest.clearAllMocks()
    mockSubject = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  })

  it('saves the compact Home form with a quick context choice through the existing API', async () => {
    const api = emotionApi({
      getCheckIn: jest
        .fn()
        .mockRejectedValue(
          new ApiError({ code: 'NOT_FOUND', message: 'Missing', status: 404 }),
        ),
    })
    await renderEmotion(
      <EmotionCheckInScreen
        api={api}
        timezone="Asia/Ho_Chi_Minh"
        now={() => new Date('2026-10-07T03:00:00Z')}
        inlineSelection={{ mood: 'GOOD' }}
      />,
    )
    await screen.findByRole('radio', { name: 'Mức cảm nhận 2' })
    await fireEvent.press(screen.getByRole('radio', { name: 'Mức cảm nhận 2' }))
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Công việc' }))
    await fireEvent.press(
      screen.getByRole('button', { name: 'Lưu nhật ký cảm xúc' }),
    )
    await waitFor(() =>
      expect(api.createCheckIn).toHaveBeenCalledWith(
        {
          emotion: 'GOOD',
          intensity: 2,
          factors: ['work'],
          note: null,
          localDate: '2026-10-07',
          timezone: 'Asia/Ho_Chi_Minh',
        },
        expect.any(String),
      ),
    )
    expect(await screen.findByText('Đã ghi nhận: Tốt')).toBeOnTheScreen()
  })

  it('records the first check-in and refreshes authoritative history and progress', async () => {
    const api = emotionApi({
      getCheckIn: jest
        .fn()
        .mockRejectedValue(
          new ApiError({ code: 'NOT_FOUND', message: 'Missing', status: 404 }),
        ),
      listCheckIns: jest
        .fn()
        .mockResolvedValueOnce(emptyList)
        .mockResolvedValue({ ...emptyList, items: [today] }),
      getProgress: jest
        .fn()
        .mockResolvedValueOnce(progress())
        .mockResolvedValue(progress([1, 1, 1])),
    })
    // Mầm hears the confirmed save: the feeling and the date, never the note.
    setMamAccountId('acct-mam')
    const heard: unknown[] = []
    const stopListening = mamEventBus.subscribe((event) => heard.push(event))
    await renderEmotion(screenFor(api))

    expect(
      await screen.findByText('Hôm nay bạn chưa ghi nhận cảm xúc.'),
    ).toBeOnTheScreen()
    expect(heard).toEqual([])
    await fireEvent.press(screen.getByRole('radio', { name: 'Tốt' }))
    await fireEvent.press(screen.getByRole('radio', { name: 'Mức cảm nhận 4' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Lưu ghi nhận' }))

    await waitFor(() =>
      expect(api.createCheckIn).toHaveBeenCalledWith(
        {
          emotion: 'GOOD',
          intensity: 4,
          factors: [],
          note: null,
          localDate: '2026-10-07',
          timezone: 'Asia/Ho_Chi_Minh',
        },
        '11111111-1111-4111-8111-111111111111',
      ),
    )
    expect(
      await screen.findByText('Đã lưu ghi nhận hôm nay.'),
    ).toBeOnTheScreen()
    await waitFor(() => expect(heard).toHaveLength(1))
    expect(heard).toEqual([
      {
        type: 'checkin-saved',
        emotion: 'GOOD',
        intensity: 4,
        localDate: '2026-10-07',
        accountId: 'acct-mam',
      },
    ])
    stopListening()
    setMamAccountId(null)
    await waitFor(() => expect(api.listCheckIns).toHaveBeenCalledTimes(2))
    expect(api.getProgress).toHaveBeenCalledTimes(2)
  })

  it('updates the same-day revision and reloads persisted server state on remount', async () => {
    const updated = {
      ...today,
      emotion: 'GREAT' as const,
      intensity: 5,
      revision: 2,
      updatedAt: '2026-10-07T02:00:00.000Z',
    }
    const api = emotionApi({
      getCheckIn: jest
        .fn()
        .mockResolvedValueOnce(today)
        .mockResolvedValue(updated),
      updateCheckIn: jest.fn().mockResolvedValue(updated),
    })
    const queryClient = createTestQueryClient()
    const first = await renderEmotion(screenFor(api), queryClient)

    await screen.findByText(
      'Bạn có thể điều chỉnh lựa chọn đã lưu trong hôm nay.',
    )
    await fireEvent.press(screen.getByRole('radio', { name: 'Rất tốt' }))
    await fireEvent.press(screen.getByRole('radio', { name: 'Mức cảm nhận 5' }))
    await fireEvent.press(
      screen.getByRole('button', { name: 'Cập nhật ghi nhận' }),
    )

    await waitFor(() =>
      expect(api.updateCheckIn).toHaveBeenCalledWith(
        '2026-10-07',
        1,
        { emotion: 'GREAT', intensity: 5, factors: [], note: null },
        '11111111-1111-4111-8111-111111111111',
      ),
    )
    await first.unmount()
    await renderEmotion(screenFor(api), queryClient)

    await waitFor(() => expect(api.getCheckIn).toHaveBeenCalledTimes(2))
    expect(
      screen.getByRole('radio', { name: 'Rất tốt', checked: true }),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('radio', { name: 'Mức cảm nhận 5', checked: true }),
    ).toBeOnTheScreen()
  })

  it('restores and clears optional private context without requiring it', async () => {
    const contextual: EmotionCheckIn = {
      ...today,
      factors: ['sleep', 'work'],
      note: 'Một ngày dài',
    }
    const cleared = { ...today, revision: 2, factors: [], note: null }
    const api = emotionApi({
      getCheckIn: jest.fn().mockResolvedValue(contextual),
      updateCheckIn: jest.fn().mockResolvedValue(cleared),
    })
    await renderEmotion(screenFor(api))

    await screen.findByRole('radio', { name: 'Tốt', checked: true })
    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Thêm bối cảnh riêng tư (không bắt buộc)',
      }),
    )
    expect(
      screen.getByRole('checkbox', { name: 'Giấc ngủ', checked: true }),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('checkbox', { name: 'Công việc', checked: true }),
    ).toBeOnTheScreen()
    expect(
      screen.getByLabelText('Ghi chú riêng (không bắt buộc)'),
    ).toHaveDisplayValue('Một ngày dài')

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Giấc ngủ' }))
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Công việc' }))
    await fireEvent.changeText(
      screen.getByLabelText('Ghi chú riêng (không bắt buộc)'),
      '',
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Cập nhật ghi nhận' }),
    )

    await waitFor(() =>
      expect(api.updateCheckIn).toHaveBeenCalledWith(
        '2026-10-07',
        1,
        { emotion: 'GOOD', intensity: 4, factors: [], note: null },
        expect.any(String),
      ),
    )
  })

  it('syncs a new local day with the same revision without carrying over the previous draft', async () => {
    const nextDay = {
      ...today,
      id: '33333333-3333-4333-8333-333333333333',
      localDate: '2026-10-08',
      emotion: 'GREAT' as const,
      intensity: 5,
      revision: 1,
      recordedAt: '2026-10-08T01:00:00.000Z',
      createdAt: '2026-10-08T01:00:00.000Z',
      updatedAt: '2026-10-08T01:00:00.000Z',
    }
    const api = emotionApi({
      getCheckIn: jest
        .fn()
        .mockResolvedValueOnce(today)
        .mockResolvedValue(nextDay),
    })
    const queryClient = createTestQueryClient()
    const view = await renderEmotion(
      <EmotionCheckInScreen
        api={api}
        now={() => new Date('2026-10-07T03:00:00.000Z')}
        timezone="Asia/Ho_Chi_Minh"
      />,
      queryClient,
    )

    expect(
      await screen.findByRole('radio', { name: 'Tốt', checked: true }),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('radio', { name: 'Mức cảm nhận 4', checked: true }),
    ).toBeOnTheScreen()

    await view.rerender(
      <QueryClientProvider client={queryClient}>
        <EmotionCheckInScreen
          api={api}
          now={() => new Date('2026-10-08T03:00:00.000Z')}
          timezone="Asia/Ho_Chi_Minh"
        />
      </QueryClientProvider>,
    )

    await waitFor(() =>
      expect(api.getCheckIn).toHaveBeenCalledWith('2026-10-08'),
    )
    expect(
      await screen.findByRole('radio', { name: 'Rất tốt', checked: true }),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('radio', { name: 'Mức cảm nhận 5', checked: true }),
    ).toBeOnTheScreen()
    const save = screen.getByRole('button', { name: 'Cập nhật ghi nhận' })
    expect(save).toBeDisabled()
    await fireEvent.press(save)
    expect(api.updateCheckIn).not.toHaveBeenCalled()
  })

  it('clears a previous subject draft when the next subject has no daily record', async () => {
    const api = emotionApi({
      getCheckIn: jest
        .fn()
        .mockResolvedValueOnce(today)
        .mockRejectedValue(
          new ApiError({ code: 'NOT_FOUND', message: 'Missing', status: 404 }),
        ),
    })
    const queryClient = createTestQueryClient()
    const view = await renderEmotion(screenFor(api), queryClient)

    expect(
      await screen.findByRole('radio', { name: 'Tốt', checked: true }),
    ).toBeOnTheScreen()

    mockSubject = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    await view.rerender(
      <QueryClientProvider client={queryClient}>
        {screenFor(api)}
      </QueryClientProvider>,
    )

    expect(
      await screen.findByText('Hôm nay bạn chưa ghi nhận cảm xúc.'),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('radio', { checked: true })).not.toBeOnTheScreen()
    expect(api.updateCheckIn).not.toHaveBeenCalled()
  })

  it.each(['day', 'subject'] as const)(
    'does not let a delayed old-context save overwrite the new %s',
    async (change) => {
      const next = {
        ...today,
        localDate: change === 'day' ? '2026-10-08' : today.localDate,
        id: '33333333-3333-4333-8333-333333333333',
        emotion: 'GREAT' as const,
        intensity: 5,
      }
      let resolve!: (value: EmotionCheckIn) => void
      const api = emotionApi({
        getCheckIn: jest
          .fn()
          .mockResolvedValueOnce(today)
          .mockResolvedValue(next),
        updateCheckIn: jest.fn().mockImplementation(
          () =>
            new Promise((done) => {
              resolve = done
            }),
        ),
      })
      const queryClient = createTestQueryClient()
      const view = await renderEmotion(screenFor(api), queryClient)
      await screen.findByRole('radio', { name: 'Tốt', checked: true })
      await fireEvent.press(screen.getByRole('radio', { name: 'Bình thường' }))
      await fireEvent.press(
        screen.getByRole('button', { name: 'Cập nhật ghi nhận' }),
      )
      await waitFor(() => expect(api.updateCheckIn).toHaveBeenCalledTimes(1))
      if (change === 'subject')
        mockSubject = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
      await view.rerender(
        <QueryClientProvider client={queryClient}>
          <EmotionCheckInScreen
            api={api}
            timezone="Asia/Ho_Chi_Minh"
            now={() =>
              new Date(
                change === 'day'
                  ? '2026-10-08T03:00:00Z'
                  : '2026-10-07T03:00:00Z',
              )
            }
          />
        </QueryClientProvider>,
      )
      await screen.findByRole('radio', { name: 'Rất tốt', checked: true })
      const acceptedOld = { ...today, emotion: 'OKAY' as const, revision: 2 }
      await act(async () => resolve(acceptedOld))
      expect(
        screen.getByRole('radio', { name: 'Rất tốt', checked: true }),
      ).toBeTruthy()
      expect(screen.queryByText('Đã cập nhật ghi nhận hôm nay.')).toBeNull()
      expect(
        queryClient.getQueryData([
          'emotion-check-in',
          mockSubject,
          'today',
          next.localDate,
        ]),
      ).toEqual(next)
      expect(
        queryClient.getQueryData([
          'emotion-check-in',
          'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          'today',
          today.localDate,
        ]),
      ).toEqual(acceptedOld)
    },
  )

  it('shows sparse history as missing data and only authoritative 7/14/30 periods', async () => {
    const api = emotionApi({
      getProgress: jest.fn().mockResolvedValue(progress([2, 4, 6])),
    })
    await renderEmotion(screenFor(api))

    expect(await screen.findByText('Đã ghi nhận 2/7 ngày')).toBeOnTheScreen()
    expect(screen.getByText('07/10/2026')).toBeOnTheScreen()
    expect(screen.getByText('05/10/2026')).toBeOnTheScreen()
    expect(
      screen.getByText(/Những ngày không có ghi nhận được để trống/),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: '14 ngày' }))
    expect(screen.getByText('Đã ghi nhận 4/14 ngày')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: '30 ngày' }))
    expect(screen.getByText('Đã ghi nhận 6/30 ngày')).toBeOnTheScreen()
    expect(
      screen.queryByRole('button', { name: '90 ngày' }),
    ).not.toBeOnTheScreen()
    expect(screen.queryByText(/trung bình/i)).not.toBeOnTheScreen()
    expect(screen.queryByText(/hồi phục tốt/i)).not.toBeOnTheScreen()
  })

  it('renders truthful no-history state without inventing a default emotion', async () => {
    const api = emotionApi({
      getCheckIn: jest
        .fn()
        .mockRejectedValue(
          new ApiError({ code: 'NOT_FOUND', message: 'Missing', status: 404 }),
        ),
      listCheckIns: jest.fn().mockResolvedValue(emptyList),
      getProgress: jest.fn().mockResolvedValue(progress()),
    })
    await renderEmotion(screenFor(api))

    expect(
      await screen.findByText('Lịch sử sẽ xuất hiện sau lần lưu đầu tiên.'),
    ).toBeOnTheScreen()
    expect(screen.getByText('Đã ghi nhận 0/7 ngày')).toBeOnTheScreen()
    expect(screen.queryByRole('radio', { checked: true })).not.toBeOnTheScreen()
  })

  it('deletes an owned check-in and removes it from cached history', async () => {
    const api = emotionApi({
      listCheckIns: jest
        .fn()
        .mockResolvedValueOnce({ ...emptyList, items: [today] })
        .mockResolvedValue(emptyList),
      getProgress: jest
        .fn()
        .mockResolvedValueOnce(progress([1, 1, 1]))
        .mockResolvedValue(progress()),
    })
    await renderEmotion(screenFor(api))

    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Xóa ghi nhận ngày 07/10/2026',
      }),
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận xóa' }))

    await waitFor(() =>
      expect(api.deleteCheckIn).toHaveBeenCalledWith(
        '2026-10-07',
        '11111111-1111-4111-8111-111111111111',
      ),
    )
    expect(
      await screen.findByText('Đã xóa ghi nhận đã chọn.'),
    ).toBeOnTheScreen()
    expect(
      await screen.findByText('Lịch sử sẽ xuất hiện sau lần lưu đầu tiên.'),
    ).toBeOnTheScreen()
  })

  it('never queries or exposes an actor selector without an authenticated subject', async () => {
    mockSubject = null
    const api = emotionApi()
    await renderEmotion(screenFor(api))

    await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập lại' }))
    expect(mockSignOut).toHaveBeenCalledTimes(1)
    expect(api.getCheckIn).not.toHaveBeenCalled()
    expect(api.listCheckIns).not.toHaveBeenCalled()
    expect(api.getProgress).not.toHaveBeenCalled()
    expect(
      screen.queryByLabelText(/actor|tài khoản khác/i),
    ).not.toBeOnTheScreen()
  })

  it('distinguishes dependency failure and offers bounded recovery actions', async () => {
    const unavailable = new ApiError({
      code: 'JOURNAL_AI_UNAVAILABLE',
      message: 'Unavailable',
      status: 503,
    })
    const api = emotionApi({
      getCheckIn: jest.fn().mockRejectedValue(unavailable),
      listCheckIns: jest.fn().mockRejectedValue(unavailable),
      getProgress: jest.fn().mockRejectedValue(unavailable),
    })
    await renderEmotion(screenFor(api))

    expect(
      await screen.findByText(
        'Chưa thể tải dữ liệu cảm xúc lúc này. Dữ liệu đã lưu không bị thay đổi.',
      ),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Thử tải lại' }),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Thử tải tiến độ' }),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Thử tải lịch sử' }),
    ).toBeOnTheScreen()
  })
})
