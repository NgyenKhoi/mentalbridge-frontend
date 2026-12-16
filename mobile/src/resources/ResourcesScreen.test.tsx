import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import type { ReactElement } from 'react'

import { ApiError } from '@/api/api-error'
import type { AppSession } from '@/auth/session'

import type { ResourceApi } from './resource-api'
import type {
  ResourceCatalogue,
  ResourceProgressItem,
  ResourceSummary,
} from './resource-contract'
import type { PlanResourceActions, ResourceHubApi } from './resource-hub-api'
import { ResourcesScreen } from './ResourcesScreen'

let mockSession: AppSession | null = {
  subject: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  role: 'USER',
}
const mockSignOut = jest.fn()
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useFocusEffect: (callback: () => void) => {
    jest.requireActual('react').useEffect(callback, [callback])
  },
}))

jest.mock('@/auth/session-context', () => ({
  useSession: () => ({ session: mockSession, signOut: mockSignOut }),
}))

const article: ResourceSummary = {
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
  title: 'Hiểu các dấu hiệu thường gặp',
  summary: 'Một bài đọc đã được rà soát.',
  externalUrl: null,
  sourceOrganization: 'MentalBridge',
  status: 'PUBLISHED',
  reviewedAt: '2026-10-01T00:00:00.000Z',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
}
const video: ResourceSummary = {
  ...article,
  id: '22222222-2222-4222-8222-222222222222',
  category: 'VIDEO',
  interactionType: 'VIDEO_TRANSCRIPT',
  completionMode: 'VIDEO_CONFIRMATION',
  title: 'Video thở nhẹ',
}
const saved: ResourceProgressItem = {
  resourceId: article.id,
  localDate: '2026-10-07',
  contentVersion: '4',
  status: 'COMPLETED',
  completedActionIds: [],
  completedAt: '2026-10-07T01:00:00.000Z',
  updatedAt: '2026-10-07T01:00:00.000Z',
  version: '1',
}

function page(
  data: ResourceSummary[],
  overrides: Partial<ResourceCatalogue> = {},
): ResourceCatalogue {
  return { data, count: data.length, ...overrides }
}

function api(overrides: Partial<ResourceApi> = {}): ResourceApi {
  return {
    listResources: jest.fn().mockResolvedValue(page([article])),
    getResource: jest.fn(),
    listProgress: jest.fn().mockResolvedValue([saved]),
    saveProgress: jest.fn(),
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

async function renderResources(ui: ReactElement, client = queryClient()) {
  const view = await render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  )
  return { ...view, client }
}

const props = (
  resourceApi: ResourceApi,
  onOpenResource = jest.fn(),
  hubApi?: ResourceHubApi,
) => ({
  api: resourceApi,
  ...(hubApi ? { hubApi } : {}),
  now: () => new Date('2026-10-07T03:00:00.000Z'),
  timezone: 'Asia/Ho_Chi_Minh',
  onBack: jest.fn(),
  onOpenResource,
})

const many = Array.from({ length: 7 }, (_, index) => ({
  ...article,
  id: `0000000${index}-0000-4000-8000-000000000000`,
  title: `Tài nguyên số ${index}`,
}))
const activePlan: PlanResourceActions = {
  planState: 'ACTIVE',
  supportPlanId: '44444444-4444-4444-8444-444444444444',
  supportPlanVersion: 3,
  timeZone: 'Asia/Ho_Chi_Minh',
  targetDomains: ['DEPRESSIVE_SYMPTOMS'],
  activatedAt: '2026-10-01T00:00:00.000Z',
  localDate: '2026-10-07',
  actions: [
    {
      actionId: 'action-1',
      title: 'Thở chậm buổi sáng',
      resource: { resourceId: article.id, resourceVersion: '4' },
      schedule: null,
      today: {
        occurrenceId: '55555555-5555-4555-8555-555555555555',
        displayState: 'SCHEDULED',
      },
    },
  ],
}
function hub(plan: PlanResourceActions = activePlan): ResourceHubApi {
  return {
    getPlanActions: jest.fn().mockResolvedValue(plan),
    getJourney: jest.fn(async (localDate: string) => ({
      localDate,
      progress: {
        dailyCompleted: localDate === '2026-10-07' ? 1 : 0,
        practiceStreakDays: 3,
      },
    })),
  }
}

describe('mobile resources hub', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockSession = {
      subject: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      role: 'USER',
    }
  })

  it('shows the web hero and catalogue copy, status pill and opens a card with day context', async () => {
    const onOpenResource = jest.fn()
    await renderResources(<ResourcesScreen {...props(api(), onOpenResource)} />)

    expect(
      await screen.findByText('● Hoạt động gợi ý hôm nay'),
    ).toBeOnTheScreen()
    expect(screen.getByText(/NUÔI DƯỠNG TÂM TRÍ/)).toBeOnTheScreen()
    expect(screen.getByText('Hộp Quà Nuôi Dưỡng Tâm Trí')).toBeOnTheScreen()
    expect(await screen.findByText('Đã hoàn thành')).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Bắt đầu bài tập hôm nay · 7 phút',
      }),
    )
    expect(onOpenResource).toHaveBeenLastCalledWith(
      article.id,
      '2026-10-07',
      'ALL',
    )
    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Khám phá Hiểu các dấu hiệu thường gặp',
      }),
    )
    expect(onOpenResource).toHaveBeenCalledTimes(2)
  })

  it('loads every page and filters by difficulty, keeping the choice for the session', async () => {
    const listResources = jest.fn(async (request) =>
      request.cursor
        ? page([video])
        : page([article], {
            nextCursor: '33333333-3333-4333-8333-333333333333',
          }),
    )
    const client = queryClient()
    const first = await renderResources(
      <ResourcesScreen {...props(api({ listResources }))} />,
      client,
    )
    expect(
      await screen.findByRole('button', { name: 'Khám phá Video thở nhẹ' }),
    ).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('radio', { name: 'Thử thách nhẹ' }))
    expect(
      await screen.findByText(
        'Nhóm này chưa có hoạt động. Hãy thử bộ lọc khác nhé.',
      ),
    ).toBeOnTheScreen()
    await first.unmount()

    await renderResources(
      <ResourcesScreen {...props(api({ listResources }))} />,
      client,
    )
    expect(
      await screen.findByText(
        'Nhóm này chưa có hoạt động. Hãy thử bộ lọc khác nhé.',
      ),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('radio', { name: 'Thử thách nhẹ', checked: true }),
    ).toBeOnTheScreen()
  })

  it('shows five cards then expands to all', async () => {
    const resourceApi = api({
      listResources: jest.fn().mockResolvedValue(page(many)),
    })
    await renderResources(<ResourcesScreen {...props(resourceApi)} />)

    const more = await screen.findByRole('button', {
      name: /Xem tất cả 7 tài nguyên/,
    })
    expect(screen.queryByTestId(`resource-card-${many[5]!.id}`)).toBeNull()
    await fireEvent.press(more)
    expect(screen.getByTestId(`resource-card-${many[6]!.id}`)).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: /Thu gọn kho tài nguyên/ }),
    ).toBeOnTheScreen()
  })

  it('stacks the plan section, streak and today progress for an ACTIVE plan', async () => {
    const hubApi = hub()
    await renderResources(
      <ResourcesScreen {...props(api(), jest.fn(), hubApi)} />,
    )

    expect(await screen.findByText('Trong kế hoạch của tôi')).toBeOnTheScreen()
    expect(await screen.findByText('Thở chậm buổi sáng')).toBeOnTheScreen()
    expect(
      await screen.findByText('0/1 hoạt động hôm nay đã ghi nhận'),
    ).toBeOnTheScreen()
    expect(await screen.findByText('3 ngày đã lưu')).toBeOnTheScreen()
    expect(hubApi.getJourney).toHaveBeenCalledTimes(7)
    expect(screen.getByLabelText('Hôm nay: đã ghi nhận')).toBeOnTheScreen()
  })

  it('does not ask for a journey without an ACTIVE plan and says so in the plan section', async () => {
    const hubApi = hub({
      planState: 'NONE',
      localDate: '2026-10-07',
      actions: [],
    })
    await renderResources(
      <ResourcesScreen {...props(api(), jest.fn(), hubApi)} />,
    )

    expect(
      await screen.findByText('Bạn chưa có kế hoạch hỗ trợ.'),
    ).toBeOnTheScreen()
    expect(hubApi.getJourney).not.toHaveBeenCalled()
  })

  it('keeps the catalogue usable when the plan request fails', async () => {
    const hubApi: ResourceHubApi = {
      getPlanActions: jest.fn().mockRejectedValue(new Error('offline')),
      getJourney: jest.fn(),
    }
    await renderResources(
      <ResourcesScreen {...props(api(), jest.fn(), hubApi)} />,
    )

    expect(
      await screen.findByText(
        'Chưa tải được kế hoạch của bạn. Danh mục bên dưới vẫn dùng được.',
      ),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('button', {
        name: 'Khám phá Hiểu các dấu hiệu thường gặp',
      }),
    ).toBeOnTheScreen()
  })

  it('shows the sticker error state for an unavailable catalogue and retries', async () => {
    const listResources = jest
      .fn()
      .mockResolvedValueOnce(page([], { fallback: 'unavailable' }))
      .mockResolvedValue(page([article]))
    await renderResources(
      <ResourcesScreen {...props(api({ listResources }))} />,
    )

    expect(
      await screen.findByText('Góc tài nguyên đang nghỉ một chút'),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Thử tải lại' }))
    expect(
      await screen.findByRole('button', {
        name: 'Khám phá Hiểu các dấu hiệu thường gặp',
      }),
    ).toBeOnTheScreen()
  })

  it('shows the empty sticker state when nothing is published', async () => {
    await renderResources(
      <ResourcesScreen
        {...props(
          api({ listResources: jest.fn().mockResolvedValue(page([])) }),
        )}
      />,
    )
    expect(await screen.findByText('Chưa có tài nguyên')).toBeOnTheScreen()
  })

  it('keeps the catalogue usable when the progress dependency fails and offers a retry', async () => {
    const resourceApi = api({
      listProgress: jest.fn().mockRejectedValue(
        new ApiError({
          code: 'CONTENT_UNAVAILABLE',
          message: 'Unavailable',
          status: 503,
        }),
      ),
    })
    await renderResources(<ResourcesScreen {...props(resourceApi)} />)

    expect(
      await screen.findByRole('button', {
        name: 'Khám phá Hiểu các dấu hiệu thường gặp',
      }),
    ).toBeOnTheScreen()
    expect(
      await screen.findByText('Chưa tải được lịch sử hoạt động.'),
    ).toBeOnTheScreen()
  })

  it('lists recent saved activities from the last 14 days', async () => {
    const resourceApi = api()
    await renderResources(<ResourcesScreen {...props(resourceApi)} />)
    await screen.findByText('Hoạt động đã lưu gần đây')
    expect(resourceApi.listProgress).toHaveBeenCalledWith(
      '2026-09-23',
      '2026-10-07',
    )
    expect(await screen.findByText('Đã lưu · bản 4')).toBeOnTheScreen()
  })

  it('returns directly home through the provided action', async () => {
    const onHome = jest.fn()
    await renderResources(<ResourcesScreen {...props(api())} onHome={onHome} />)
    await fireEvent.press(screen.getByRole('button', { name: 'Về trang chủ' }))
    expect(onHome).toHaveBeenCalledTimes(1)
  })

  it('does not call owner APIs or expose resources to the wrong actor', async () => {
    mockSession = {
      subject: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      role: 'SPECIALIST',
    }
    const resourceApi = api()
    const hubApi = hub()
    await renderResources(
      <ResourcesScreen {...props(resourceApi, jest.fn(), hubApi)} />,
    )

    expect(
      screen.getByText(
        'Tài khoản này không có quyền xem tài nguyên dành cho người dùng.',
      ),
    ).toBeOnTheScreen()
    expect(resourceApi.listResources).not.toHaveBeenCalled()
    expect(resourceApi.listProgress).not.toHaveBeenCalled()
    expect(hubApi.getPlanActions).not.toHaveBeenCalled()
  })

  it('keeps revoked resources hidden after follow-up network retry failure', async () => {
    const listResources = jest
      .fn()
      .mockResolvedValueOnce(page([article]))
      .mockRejectedValueOnce(
        new ApiError({ code: 'FORBIDDEN', message: 'Denied', status: 403 }),
      )
      .mockRejectedValueOnce(new Error('offline'))
    const { client } = await renderResources(
      <ResourcesScreen {...props(api({ listResources }))} />,
    )
    expect(
      await screen.findByRole('button', {
        name: 'Khám phá Hiểu các dấu hiệu thường gặp',
      }),
    ).toBeOnTheScreen()

    await act(async () => {
      await client.invalidateQueries({
        queryKey: ['resources', mockSession!.subject],
      })
    })
    await waitFor(() =>
      expect(
        screen.queryByRole('button', {
          name: 'Khám phá Hiểu các dấu hiệu thường gặp',
        }),
      ).toBeNull(),
    )

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Thử tải lại' }),
    )
    await waitFor(() => expect(listResources).toHaveBeenCalledTimes(3))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(
      screen.queryByRole('button', {
        name: 'Khám phá Hiểu các dấu hiệu thường gặp',
      }),
    ).toBeNull()
  })
})
