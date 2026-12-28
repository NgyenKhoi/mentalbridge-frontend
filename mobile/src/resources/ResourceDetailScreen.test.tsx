import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native'
import type {
  DependencyList,
  EffectCallback,
  ReactElement,
  ReactNode,
} from 'react'
import { AppState, Linking } from 'react-native'
import { randomUUID } from 'expo-crypto'

import { ApiError } from '@/api/api-error'
import type { AppSession } from '@/auth/session'
import { mamEventBus } from '@/mam/core/mam-events'
import { setMamAccountId } from '@/mam/mam-account'
import type { RewardApi } from '@/rewards/reward-api'
import type { ResourceBookmark } from '@/rewards/reward-contract'

import type { ResourceApi } from './resource-api'
import type { ResourceDetail, ResourceProgressItem } from './resource-contract'
import { ResourceDetailScreen } from './ResourceDetailScreen'

let mockSession: AppSession | null = {
  subject: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  role: 'USER',
}
const mockSignOut = jest.fn()

jest.mock('./BreathingMedia', () => ({
  BreathingMedia: ({ children }: { children: ReactNode }) => children,
}))
jest.mock('./MindfulnessSound', () => ({ MindfulnessSound: () => null }))
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void | (() => void)) => {
    const React = jest.requireActual<{
      useEffect: (effect: EffectCallback, deps: DependencyList) => void
    }>('react')
    React.useEffect(effect, [effect])
  },
}))

jest.mock('@/auth/session-context', () => ({
  useSession: () => ({ session: mockSession, signOut: mockSignOut }),
}))

function detail(overrides: Partial<ResourceDetail> = {}): ResourceDetail {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    category: 'ARTICLE',
    resourceKind: 'LEARNING',
    interactionType: 'STRUCTURED_READER',
    repeatability: 'ONE_TIME',
    completionMode: 'EXPLICIT',
    streakEligible: false,
    expectedDurationMinutes: 7,
    cooldownDays: 0,
    recommendedFrequencyPerWeek: 1,
    planTags: ['DEPRESSIVE_SYMPTOMS'],
    locale: 'vi-VN',
    title: 'Bài đọc đã duyệt',
    summary: 'Tóm tắt đã duyệt.',
    externalUrl: null,
    sourceOrganization: 'MentalBridge',
    status: 'PUBLISHED',
    reviewedAt: '2026-10-01T00:00:00.000Z',
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    contentVersion: '4',
    contentBody: 'Nội dung dự phòng.',
    sourceTitle: null,
    sourceUrl: null,
    sourceReviewNote: null,
    structuredContent: {
      overview: 'Tổng quan đã được rà soát.',
      keyIdeas: ['Một ý chính hữu ích.'],
      nextStep: 'Chọn một bước vừa sức.',
    },
    interactionConfig: {},
    safetyNotes: ['Dừng lại nếu bạn thấy không thoải mái.'],
    sourceRetrievedAt: null,
    sourceContentHash: null,
    contentVersionLabel: 'reviewed-v4',
    sourceReviewStatus: 'REVIEWED',
    effectiveAt: '2026-10-01T00:00:00.000Z',
    expiresAt: null,
    ...overrides,
  }
}

function progress(
  resource: ResourceDetail,
  overrides: Partial<ResourceProgressItem> = {},
): ResourceProgressItem {
  return {
    resourceId: resource.id,
    localDate: '2026-10-07',
    contentVersion: resource.contentVersion,
    status: 'COMPLETED',
    completedActionIds: [],
    completedAt: '2026-10-07T01:00:00.000Z',
    updatedAt: '2026-10-07T01:00:00.000Z',
    version: '1',
    ...overrides,
  }
}

function api(
  resource: ResourceDetail,
  overrides: Partial<ResourceApi> = {},
): ResourceApi {
  return {
    listResources: jest.fn(),
    getResource: jest.fn().mockResolvedValue(resource),
    listProgress: jest.fn().mockResolvedValue([]),
    saveProgress: jest.fn().mockImplementation((_id, _date, update) =>
      Promise.resolve(
        progress(resource, {
          status: update.status,
          completedActionIds: update.completedActionIds,
          completedAt:
            update.status === 'COMPLETED' ? '2026-10-07T01:00:00.000Z' : null,
        }),
      ),
    ),
    ...overrides,
  }
}

function queryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  })
}

async function renderDetail(ui: ReactElement, client = queryClient()) {
  const view = await render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  )
  return { ...view, client }
}

const screenFor = (resourceApi: ResourceApi, resourceId: string) => (
  <ResourceDetailScreen
    activityDate="2026-10-07"
    api={resourceApi}
    now={() => new Date('2026-10-07T03:00:00.000Z')}
    onBack={jest.fn()}
    resourceId={resourceId}
    timezone="Asia/Ho_Chi_Minh"
  />
)

it('opens the reviewed Sleep Routine steps with accessible expanded state and no completion write', async () => {
  const resource = detail({
    id: '00000000-0000-4000-8000-000000000207',
    title: 'Chuẩn bị một nhịp ngủ dễ chịu hơn',
    structuredContent: {
      steps: ['Hạ độ sáng đèn phòng.', 'Yên tĩnh trước khi đi ngủ.'],
    },
  })
  const resourceApi = api(resource)
  await renderDetail(screenFor(resourceApi, resource.id))
  const first = await screen.findByRole('button', {
    name: 'Bước 1',
    expanded: false,
  })
  expect(screen.queryByText('Hạ độ sáng đèn phòng.')).toBeNull()
  await fireEvent(first, 'focus')
  await fireEvent.press(first)
  expect(
    screen.getByRole('button', { name: 'Bước 1', expanded: true }),
  ).toBeOnTheScreen()
  expect(screen.getByText('Hạ độ sáng đèn phòng.')).toBeOnTheScreen()
  await fireEvent.press(
    screen.getByRole('button', { name: 'Bước 2', expanded: false }),
  )
  expect(screen.queryByText('Hạ độ sáng đèn phòng.')).toBeNull()
  expect(screen.getByText('Yên tĩnh trước khi đi ngủ.')).toBeOnTheScreen()
  expect(resourceApi.saveProgress).not.toHaveBeenCalled()
})

it('opens the Sleep Routine guide when the published article has no structured steps', async () => {
  const resource = detail({ id: '00000000-0000-4000-8000-000000000207' })
  await renderDetail(screenFor(api(resource), resource.id))
  const step = await screen.findByRole('button', {
    name: 'Bước 1: Tắt màn hình xanh',
    expanded: false,
  })
  await fireEvent.press(step)
  expect(
    screen.getByText('Đặt điện thoại xa tầm tay, hạ độ sáng đèn phòng.'),
  ).toBeOnTheScreen()
})

function mindfulnessDetail() {
  return detail({
    id: '00000000-0000-4000-8000-000000000222',
    title: 'Ba phút nhận biết hiện tại',
    category: 'MEDITATION',
    resourceKind: 'PRACTICE',
    interactionType: 'GROUNDING_GUIDE',
    repeatability: 'REPEATABLE',
    completionMode: 'STEPS',
    expectedDurationMinutes: 3,
    interactionConfig: {
      steps: [
        { id: 'see', label: 'Nhận biết một điều đang thấy' },
        { id: 'hear', label: 'Nhận biết một âm thanh' },
        { id: 'touch', label: 'Nhận biết một cảm giác chạm' },
        { id: 'return', label: 'Quay về hoạt động đang làm' },
      ],
    },
  })
}

it.each([
  ['mindfulness', mindfulnessDetail()],
  [
    'breathing',
    detail({
      title: 'Thở chậm',
      category: 'BREATHING',
      interactionType: 'BREATHING_PACER',
    }),
  ],
] as const)(
  'keeps %s content and refresh retry inside the scrolling screen',
  async (_kind, resource) => {
    const refreshed = { ...resource, title: `${resource.title} đã cập nhật` }
    const getResource = jest
      .fn()
      .mockResolvedValueOnce(resource)
      .mockRejectedValueOnce(
        new ApiError({
          code: 'DEPENDENCY_UNAVAILABLE',
          message: 'Unavailable',
          status: 503,
        }),
      )
      .mockResolvedValueOnce(refreshed)
    const { client } = await renderDetail(
      screenFor(api(resource, { getResource }), resource.id),
    )
    await screen.findByText(resource.title)
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['resource', resource.id] })
    })
    await screen.findByText('Chưa cập nhật được nội dung tài nguyên.')
    let scroll = screen.getByText(resource.title).parent
    // The shared Screen only listens to onScroll while Mầm is perched; its end-of-drag handler is always set.
    while (scroll && !scroll.props.onScrollEndDrag) scroll = scroll.parent
    expect(scroll).not.toBeNull()
    const content = within(scroll!)
    expect(content.getByText(resource.title)).toBeOnTheScreen()
    expect(
      content.getByText('Chưa cập nhật được nội dung tài nguyên.'),
    ).toBeOnTheScreen()
    expect(
      screen.getAllByText('Chưa cập nhật được nội dung tài nguyên.'),
    ).toHaveLength(1)
    await fireEvent.press(
      content.getByRole('button', { name: 'Thử tải tài nguyên' }),
    )
    await screen.findByText(refreshed.title)
    expect(getResource).toHaveBeenLastCalledWith(resource.id, 'vi-VN')
    expect(
      screen.queryByText('Chưa cập nhật được nội dung tài nguyên.'),
    ).toBeNull()
  },
)

describe('featured mindfulness parity with web', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.useRealTimers()
    mockSession = {
      subject: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      role: 'USER',
    }
  })
  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
  })

  it('advances three phases, pauses/resumes, resets, and never saves at timer end', async () => {
    jest.useFakeTimers()
    const resource = mindfulnessDetail()
    const owner = api(resource)
    await renderDetail(screenFor(owner, resource.id))
    await screen.findByRole('button', { name: 'Bắt đầu 3 phút' })
    expect(screen.getByTestId('mindfulness-remaining')).toHaveTextContent(
      '03:00',
    )
    expect(screen.queryByRole('checkbox')).toBeNull()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Bắt đầu 3 phút' }),
    )
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60_000)
    })
    expect(screen.getByTestId('mindfulness-remaining')).toHaveTextContent(
      '02:00',
    )
    expect(
      screen.getByRole('header', { name: 'Cảm nhận điểm chạm' }),
    ).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tạm dừng bài tập' }),
    )
    await act(async () => {
      await jest.advanceTimersByTimeAsync(20_000)
    })
    expect(screen.getByTestId('mindfulness-remaining')).toHaveTextContent(
      '02:00',
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tiếp tục bài tập' }),
    )
    await act(async () => {
      await jest.advanceTimersByTimeAsync(120_000)
    })
    expect(screen.getByTestId('mindfulness-remaining')).toHaveTextContent(
      '00:00',
    )
    expect(
      screen.getByRole('header', { name: 'Quay về việc đang làm' }),
    ).toBeOnTheScreen()
    expect(owner.saveProgress).not.toHaveBeenCalled()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Bắt đầu lại bài tập' }),
    )
    expect(screen.getByTestId('mindfulness-remaining')).toHaveTextContent(
      '03:00',
    )
  })

  it('pauses on background without counting time away from the app', async () => {
    jest.useFakeTimers()
    const stateSpy = jest.spyOn(AppState, 'addEventListener')
    const resource = mindfulnessDetail()
    await renderDetail(screenFor(api(resource), resource.id))
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Bắt đầu 3 phút' }),
    )
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10_000)
    })
    const listener = stateSpy.mock.calls.find(
      ([event]) => event === 'change',
    )?.[1]
    await act(async () => {
      listener?.('background')
    })
    await act(async () => {
      await jest.advanceTimersByTimeAsync(40_000)
    })
    expect(screen.getByTestId('mindfulness-remaining')).toHaveTextContent(
      '02:50',
    )
    expect(
      screen.getByRole('button', { name: 'Tiếp tục bài tập' }),
    ).toBeOnTheScreen()
  })

  it('keeps practice usable when progress fails, then retries only that dependency', async () => {
    const resource = mindfulnessDetail()
    const owner = api(resource, {
      listProgress: jest
        .fn()
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValue([]),
    })
    await renderDetail(screenFor(owner, resource.id))
    const retry = await screen.findByRole('button', { name: 'Thử tải tiến độ' })
    await fireEvent.press(
      screen.getByRole('button', { name: 'Bắt đầu 3 phút' }),
    )
    expect(
      screen.getByRole('button', { name: 'Tạm dừng bài tập' }),
    ).toBeOnTheScreen()
    expect(owner.saveProgress).not.toHaveBeenCalled()
    await fireEvent.press(retry)
    expect(
      await screen.findByRole('button', { name: 'Đánh dấu hoàn tất' }),
    ).toBeEnabled()
    expect(owner.getResource).toHaveBeenCalledTimes(1)
  })

  it('requires confirmation, retains one repeatable session on failure and saves real IDs/version', async () => {
    const resource = mindfulnessDetail()
    const save = jest
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(
        progress(resource, {
          completedActionIds: ['see', 'hear', 'touch', 'return'],
        }),
      )
    const owner = api(resource, {
      saveProgress: save,
      listProgress: jest
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValue([
          progress(resource, {
            completedActionIds: ['see', 'hear', 'touch', 'return'],
          }),
        ]),
    })
    await renderDetail(screenFor(owner, resource.id))
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Đánh dấu hoàn tất' }),
    )
    expect(save).not.toHaveBeenCalled()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Xác nhận hoàn thành' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Chưa thể lưu tiến độ/,
    )
    expect(
      screen.getByRole('button', { name: 'Xác nhận hoàn thành' }),
    ).toBeEnabled()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Xác nhận hoàn thành' }),
    )
    expect(
      await screen.findByRole('button', { name: 'Đã ghi nhận' }),
    ).toBeDisabled()
    expect(save.mock.calls[0]?.[2]).toEqual(save.mock.calls[1]?.[2])
    expect(save).toHaveBeenLastCalledWith(resource.id, '2026-10-07', {
      status: 'COMPLETED',
      resourceVersion: resource.contentVersion,
      completedActionIds: ['see', 'hear', 'touch', 'return'],
      practiceSessionId: expect.any(String),
    })
    expect(randomUUID).toHaveBeenCalledTimes(1)
  })
})

function bookmarkApi(
  overrides: Partial<
    Pick<RewardApi, 'getBookmarks' | 'saveBookmark' | 'deleteBookmark'>
  > = {},
) {
  const saved: ResourceBookmark = {
    resourceId: '11111111-1111-4111-8111-111111111111',
    contentVersion: '4',
    savedAt: '2026-10-07T02:00:00.000Z',
    version: '1',
  }
  return {
    getBookmarks: jest.fn().mockResolvedValue([]),
    saveBookmark: jest.fn().mockResolvedValue(saved),
    deleteBookmark: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('mobile reviewed resource detail and progress', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.useRealTimers()
    mockSession = {
      subject: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      role: 'USER',
    }
  })

  it('saves progress on the Vietnam date when the device zone is UTC', async () => {
    const resolved = Intl.DateTimeFormat.prototype.resolvedOptions
    const zone = jest
      .spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
      .mockImplementation(function (this: Intl.DateTimeFormat) {
        return { ...resolved.call(this), timeZone: 'UTC' }
      })
    try {
      const resource = detail()
      const resourceApi = api(resource)
      await renderDetail(
        <ResourceDetailScreen
          api={resourceApi}
          now={() => new Date('2026-10-06T23:30:00.000Z')}
          onBack={jest.fn()}
          resourceId={resource.id}
        />,
      )
      await fireEvent.press(
        await screen.findByRole('button', { name: 'Đánh dấu hoàn thành' }),
      )
      await waitFor(() =>
        expect(resourceApi.saveProgress).toHaveBeenCalledWith(
          resource.id,
          '2026-10-07',
          { status: 'COMPLETED', completedActionIds: [] },
        ),
      )
    } finally {
      zone.mockRestore()
    }
  })

  it('renders reviewed article fields, completes it, and reloads persisted server progress', async () => {
    const resource = detail()
    const resourceApi = api(resource, {
      listProgress: jest
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValue([progress(resource)]),
    })
    const client = queryClient()
    setMamAccountId('acct-mam')
    const heard: unknown[] = []
    const stopListening = mamEventBus.subscribe((event) => heard.push(event))
    const view = await renderDetail(screenFor(resourceApi, resource.id), client)

    expect(
      await screen.findByText('Tổng quan đã được rà soát.'),
    ).toBeOnTheScreen()
    expect(screen.getByText(/Một ý chính hữu ích/)).toBeOnTheScreen()
    expect(screen.queryByText(/reviewed-v4/)).not.toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Đánh dấu hoàn thành' }),
    )
    await waitFor(() =>
      expect(resourceApi.saveProgress).toHaveBeenCalledWith(
        resource.id,
        '2026-10-07',
        { status: 'COMPLETED', completedActionIds: [] },
      ),
    )
    expect(await screen.findByText('Đã lưu tiến độ.')).toBeOnTheScreen()
    await waitFor(() => expect(heard).toHaveLength(1))
    expect(heard[0]).toMatchObject({
      type: 'resource-done',
      accountId: 'acct-mam',
    })
    stopListening()
    setMamAccountId(null)

    await view.unmount()
    await renderDetail(screenFor(resourceApi, resource.id), client)
    expect(
      await screen.findByRole('button', { name: 'Đã hoàn thành' }),
    ).toBeDisabled()
  })

  it('persists only server-provided checklist action identifiers', async () => {
    const resource = detail({
      category: 'MEDITATION',
      resourceKind: 'PRACTICE',
      interactionType: 'GROUNDING_GUIDE',
      repeatability: 'REPEATABLE',
      completionMode: 'STEPS',
      interactionConfig: {
        steps: [
          { id: 'see', label: 'Nhận biết một điều đang thấy' },
          { id: 'hear', label: 'Nhận biết một âm thanh' },
        ],
      },
    })
    const resourceApi = api(resource)
    await renderDetail(screenFor(resourceApi, resource.id))

    const complete = await screen.findByRole('button', {
      name: 'Đánh dấu hoàn thành',
    })
    expect(complete).toBeDisabled()
    await fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'Nhận biết một điều đang thấy',
      }),
    )
    await waitFor(() =>
      expect(resourceApi.saveProgress).toHaveBeenCalledWith(
        resource.id,
        '2026-10-07',
        { status: 'IN_PROGRESS', completedActionIds: ['see'] },
      ),
    )
    await fireEvent.press(
      screen.getByRole('checkbox', { name: 'Nhận biết một âm thanh' }),
    )
    await waitFor(() => expect(complete).toBeEnabled())
    await fireEvent.press(complete)
    await waitFor(() =>
      expect(resourceApi.saveProgress).toHaveBeenLastCalledWith(
        resource.id,
        '2026-10-07',
        { status: 'COMPLETED', completedActionIds: ['see', 'hear'] },
      ),
    )
  })

  it('completes a timed practice only after its reviewed duration', async () => {
    jest.useFakeTimers()
    const resource = detail({
      category: 'MEDITATION',
      resourceKind: 'PRACTICE',
      interactionType: 'PROGRESSIVE_RELAXATION',
      repeatability: 'REPEATABLE',
      completionMode: 'TIMED',
      interactionConfig: {
        durationSeconds: 2,
        steps: [{ id: 'settle', label: 'Thả lỏng vai', seconds: 2 }],
      },
    })
    const resourceApi = api(resource)
    await renderDetail(screenFor(resourceApi, resource.id))

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Bắt đầu thực hành' }),
    )
    expect(resourceApi.saveProgress).not.toHaveBeenCalled()
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000)
    })
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000)
    })
    await waitFor(() =>
      expect(resourceApi.saveProgress).toHaveBeenCalledWith(
        resource.id,
        '2026-10-07',
        { status: 'COMPLETED', completedActionIds: ['settle'] },
      ),
    )
  })

  it('pauses breathing, preserves the remaining time, and saves only after explicit confirmation', async () => {
    jest.useFakeTimers()
    const resource = detail({
      title: 'Thở chậm trong 5 phút',
      category: 'BREATHING',
      resourceKind: 'PRACTICE',
      interactionType: 'BREATHING_PACER',
      repeatability: 'REPEATABLE',
      completionMode: 'TIMED',
      expectedDurationMinutes: 5,
      interactionConfig: {
        inhaleSeconds: 4,
        holdSeconds: 0,
        exhaleSeconds: 5,
        cycles: 33,
        steps: [{ id: 'settle', label: 'Chọn tư thế được nâng đỡ' }],
      },
    })
    const resourceApi = api(resource)
    await renderDetail(screenFor(resourceApi, resource.id))
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Bắt đầu phiên thở' }),
    )
    await act(async () => {
      await jest.advanceTimersByTimeAsync(6000)
    })
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tạm dừng phiên thở' }),
    )
    expect(screen.getByTestId('breathing-remaining')).toHaveTextContent('04:54')
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10000)
    })
    expect(screen.getByTestId('breathing-remaining')).toHaveTextContent('04:54')
    await fireEvent.press(
      screen.getByRole('button', { name: 'Xác nhận hoàn thành bài thở' }),
    )
    expect(resourceApi.saveProgress).not.toHaveBeenCalled()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Lưu xác nhận hoàn thành' }),
    )
    await waitFor(() =>
      expect(resourceApi.saveProgress).toHaveBeenCalledWith(
        resource.id,
        '2026-10-07',
        expect.objectContaining({
          status: 'COMPLETED',
          resourceVersion: resource.contentVersion,
          completedActionIds: ['settle'],
          practiceDurationSeconds: 6,
          practiceSessionId: expect.any(String),
          practiceStartedAt: expect.any(String),
        }),
      ),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Đặt lại phiên thở' }),
    )
    expect(screen.getByTestId('breathing-remaining')).toHaveTextContent('05:00')
    jest.useRealTimers()
  })

  it('does not auto-complete breathing at the end and prevents saving while progress is unavailable', async () => {
    jest.useFakeTimers()
    const resource = detail({
      interactionType: 'BREATHING_PACER',
      completionMode: 'TIMED',
      expectedDurationMinutes: 5,
      interactionConfig: { inhaleSeconds: 4, exhaleSeconds: 5 },
    })
    const resourceApi = api(resource, {
      listProgress: jest.fn().mockRejectedValue(new Error('offline')),
    })
    await renderDetail(screenFor(resourceApi, resource.id))
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Bắt đầu phiên thở' }),
    )
    await act(async () => {
      await jest.advanceTimersByTimeAsync(300000)
    })
    expect(screen.getByTestId('breathing-remaining')).toHaveTextContent('00:00')
    expect(
      screen.getByRole('button', { name: 'Xác nhận hoàn thành bài thở' }),
    ).toBeDisabled()
    expect(resourceApi.saveProgress).not.toHaveBeenCalled()
    expect(
      screen.getByRole('button', { name: 'Thử tải lại tiến độ' }),
    ).toBeOnTheScreen()
    jest.useRealTimers()
  })

  it('requires an opened reviewed video before explicit confirmation', async () => {
    const canOpen = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true)
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    const resource = detail({
      category: 'VIDEO',
      interactionType: 'VIDEO_TRANSCRIPT',
      completionMode: 'VIDEO_CONFIRMATION',
      externalUrl: 'https://www.youtube.com/watch?v=reviewed',
    })
    const resourceApi = api(resource)
    await renderDetail(screenFor(resourceApi, resource.id))

    const confirm = await screen.findByRole('button', {
      name: 'Xác nhận đã xem nội dung',
    })
    expect(confirm).toBeDisabled()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Mở video đã rà soát' }),
    )
    await waitFor(() => expect(open).toHaveBeenCalledWith(resource.externalUrl))
    expect(canOpen).toHaveBeenCalledWith(resource.externalUrl)
    expect(confirm).toBeEnabled()
    await fireEvent.press(confirm)
    await waitFor(() =>
      expect(resourceApi.saveProgress).toHaveBeenCalledWith(
        resource.id,
        '2026-10-07',
        { status: 'COMPLETED', completedActionIds: [] },
      ),
    )
  })

  it('renders archived/unavailable and progress dependency failures truthfully', async () => {
    const resource = detail()
    const unavailableApi = api(resource, {
      getResource: jest
        .fn()
        .mockRejectedValue(
          new ApiError({ code: 'NOT_FOUND', message: 'Missing', status: 404 }),
        ),
    })
    const first = await renderDetail(screenFor(unavailableApi, resource.id))
    expect(
      await screen.findByText('Tài nguyên không còn khả dụng'),
    ).toBeOnTheScreen()
    await first.unmount()

    const dependencyApi = api(resource, {
      listProgress: jest.fn().mockRejectedValue(
        new ApiError({
          code: 'CONTENT_UNAVAILABLE',
          message: 'Unavailable',
          status: 503,
        }),
      ),
    })
    await renderDetail(screenFor(dependencyApi, resource.id))
    expect(await screen.findByText(resource.title)).toBeOnTheScreen()
    expect(screen.getByText(/cập nhật đang tạm dừng/)).toBeOnTheScreen()
    expect(dependencyApi.saveProgress).not.toHaveBeenCalled()
  })

  it('saves, reloads and removes an owner bookmark without changing progress', async () => {
    const resource = detail()
    const resourceApi = api(resource)
    const saved: ResourceBookmark = {
      resourceId: resource.id,
      contentVersion: resource.contentVersion,
      savedAt: '2026-10-07T02:00:00.000Z',
      version: '1',
    }
    const owner = bookmarkApi({
      getBookmarks: jest
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValue([saved]),
      saveBookmark: jest.fn().mockResolvedValue(saved),
    })
    const first = await renderDetail(
      <ResourceDetailScreen
        activityDate="2026-10-07"
        api={resourceApi}
        rewardApi={owner}
        now={() => new Date('2026-10-07T03:00:00.000Z')}
        onBack={jest.fn()}
        resourceId={resource.id}
        timezone="Asia/Ho_Chi_Minh"
      />,
    )
    await fireEvent.press(await screen.findByTestId('resource-bookmark-toggle'))
    await waitFor(() =>
      expect(owner.saveBookmark).toHaveBeenCalledWith(resource.id),
    )
    expect(
      await screen.findByRole('button', { name: 'Bỏ lưu tài nguyên' }),
    ).toBeTruthy()
    expect(resourceApi.saveProgress).not.toHaveBeenCalled()

    await first.unmount()
    await renderDetail(
      <ResourceDetailScreen
        activityDate="2026-10-07"
        api={resourceApi}
        rewardApi={owner}
        now={() => new Date('2026-10-07T03:00:00.000Z')}
        onBack={jest.fn()}
        resourceId={resource.id}
        timezone="Asia/Ho_Chi_Minh"
      />,
    )
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Bỏ lưu tài nguyên' }),
    )
    await waitFor(() =>
      expect(owner.deleteBookmark).toHaveBeenCalledWith(resource.id),
    )
    expect(
      await screen.findByRole('button', { name: 'Lưu tài nguyên' }),
    ).toBeTruthy()
  })

  it('keeps an archived resource hidden if a follow-up refresh fails offline', async () => {
    const resource = detail()
    const getResource = jest
      .fn()
      .mockResolvedValueOnce(resource)
      .mockRejectedValueOnce(
        new ApiError({ code: 'NOT_FOUND', message: 'Archived', status: 404 }),
      )
      .mockRejectedValueOnce(new Error('offline'))
    const resourceApi = api(resource, { getResource })
    const { client } = await renderDetail(screenFor(resourceApi, resource.id))
    expect(await screen.findByText(resource.title)).toBeOnTheScreen()

    await act(async () => {
      await client.invalidateQueries({
        queryKey: ['resource', resource.id, 'vi-VN', mockSession!.subject],
      })
    })
    expect(
      await screen.findByText('Tài nguyên không còn khả dụng'),
    ).toBeOnTheScreen()
    expect(screen.queryByText(resource.title)).toBeNull()

    await act(async () => {
      await client.invalidateQueries({
        queryKey: ['resource', resource.id, 'vi-VN', mockSession!.subject],
      })
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(getResource).toHaveBeenCalledTimes(3)
    expect(screen.queryByText(resource.title)).toBeNull()
  })
})
