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

import type { SupportPlanApi } from './support-plan-api'
import { PlanPreferenceRefresh } from './PlanPreferenceRefresh'
import { SupportPlanPersonalizationCard } from './SupportPlanPersonalizationCard'

const notProvided = {
  value: {
    personalizationId: null,
    schemaVersion: 'support-plan-personalization-v1',
    revision: 0,
    status: 'NOT_PROVIDED',
    preferredFocus: null,
    desiredPace: null,
    dailyTimeBudgetMinutes: null,
    preferredDaypart: null,
    preferredActivityModes: [],
    commonBarriers: [],
    submittedAt: null,
    planReview: {
      required: false,
      supportPlanId: null,
      supportPlanVersion: null,
      reasonCode: null,
    },
  },
  etag: '"0"',
} as const

function makeApi(overrides: Partial<SupportPlanApi> = {}) {
  return {
    getPersonalization: jest.fn().mockResolvedValue(notProvided),
    replacePersonalization: jest.fn(),
    ...overrides,
  } as unknown as jest.Mocked<SupportPlanApi>
}

async function renderCard(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  })
  const view = await render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  )
  return { ...view, client }
}

describe('mobile SupportPlan personalization', () => {
  it('shows the effective date from the server and applies the saved revision only after confirmation', async () => {
    const supportPlanId = '10000000-0000-4000-8000-000000000638'
    const value = {
      ...notProvided.value,
      revision: 7,
      planReview: {
        required: true,
        supportPlanId,
        supportPlanVersion: 3,
        reasonCode: 'PREFERENCES_CHANGED_AFTER_PLAN_ACTIVATION',
      },
    }
    const reviewPreferenceRefresh = jest.fn().mockResolvedValue({
      outcome: 'CHANGES_AVAILABLE',
      effectiveFrom: '2026-12-14',
      timeZone: 'Asia/Ho_Chi_Minh',
      addedActions: [{ title: 'Đọc một bài ngắn' }],
      endedActions: [],
      rescheduledActions: [],
      keptActions: [],
    })
    const applyPreferenceRefresh = jest
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(undefined)
    const applied = jest.fn().mockResolvedValue(undefined)
    const api = makeApi({
      getPersonalization: jest.fn().mockResolvedValue({ value, etag: '"7"' }),
      reviewPreferenceRefresh,
      applyPreferenceRefresh,
    })
    await renderCard(
      <SupportPlanPersonalizationCard
        api={api}
        subject="user-1"
        onReviewPlan={jest.fn()}
        renderPreferenceRefresh={(revision) => (
          <PlanPreferenceRefresh
            api={api}
            subject="user-1"
            supportPlanId={supportPlanId}
            version={3}
            revision={revision}
            disabled={false}
            onApplied={applied}
            onReload={jest.fn()}
          />
        )}
      />,
    )
    await screen.findByText('Áp dụng từ ngày mai (14/12/2026)')
    expect(screen.getByText('Thêm Đọc một bài ngắn')).toBeOnTheScreen()
    expect(reviewPreferenceRefresh).toHaveBeenCalledWith({
      supportPlanId,
      version: 3,
      revision: 7,
    })
    expect(applyPreferenceRefresh).not.toHaveBeenCalled()
    const confirm = () =>
      fireEvent.press(
        screen.getByRole('button', { name: 'Áp dụng từ ngày mai' }),
      )
    await confirm()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa áp dụng được tùy chọn. Hãy thử lại.',
    )
    expect(applied).not.toHaveBeenCalled()
    await confirm()
    expect(
      await screen.findByText('Đã áp dụng tùy chọn mới cho kế hoạch.'),
    ).toBeOnTheScreen()
    expect(applied).toHaveBeenCalledTimes(1)
    expect(applyPreferenceRefresh.mock.calls[1]).toEqual(
      applyPreferenceRefresh.mock.calls[0],
    )
  })

  it('renders the absent fallback with every field optional', async () => {
    const api = makeApi()
    await renderCard(
      <SupportPlanPersonalizationCard
        api={api}
        subject="user-1"
        onReviewPlan={jest.fn()}
      />,
    )

    expect(await screen.findByText('Tùy chọn của bạn')).toBeTruthy()
    expect(screen.queryByRole('radio', { name: 'Ngủ và nghỉ ngơi' })).toBeNull()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Chỉnh tùy chọn của bạn' }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Chỉnh điều bạn ưu tiên' }),
    )
    expect(
      screen.getByRole('radio', { name: 'Ngủ và nghỉ ngơi' }).props
        .accessibilityState,
    ).toMatchObject({ checked: false })
    expect(
      screen.getByRole('button', { name: 'Lưu lựa chọn' }).props
        .accessibilityState,
    ).toMatchObject({ disabled: true })
  })

  it('saves partial preferences with the loaded ETag', async () => {
    const api = makeApi({
      replacePersonalization: jest.fn().mockImplementation(async (request) => ({
        value: {
          ...notProvided.value,
          personalizationId: '10000000-0000-4000-8000-000000000638',
          revision: 1,
          status: 'PROVIDED',
          ...request,
          submittedAt: '2026-10-12T08:00:00Z',
        },
        etag: '"1"',
      })),
    })
    await renderCard(
      <SupportPlanPersonalizationCard
        api={api}
        subject="user-1"
        onReviewPlan={jest.fn()}
      />,
    )

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Chỉnh tùy chọn của bạn' }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Chỉnh điều bạn ưu tiên' }),
    )
    await fireEvent.press(
      screen.getByRole('radio', { name: 'Tìm lại động lực' }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Chỉnh cách thực hành' }),
    )
    await fireEvent.press(
      screen.getByRole('checkbox', { name: 'Thói quen nhỏ' }),
    )
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Lưu lựa chọn' }).props
          .accessibilityState,
      ).toMatchObject({ disabled: false }),
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Lưu lựa chọn' }))

    await waitFor(() =>
      expect(api.replacePersonalization).toHaveBeenCalledWith(
        expect.objectContaining({
          preferredFocus: 'MOTIVATION',
          preferredActivityModes: ['ROUTINE'],
          commonBarriers: [],
        }),
        '"0"',
      ),
    )
    expect(
      await screen.findByText('Đã lưu cách bạn muốn kế hoạch đồng hành.'),
    ).toBeTruthy()
  })

  it('explains that a stale draft must be reviewed and regenerated explicitly', async () => {
    const onReviewPlan = jest.fn()
    const api = makeApi({
      getPersonalization: jest.fn().mockResolvedValue({
        value: {
          ...notProvided.value,
          personalizationId: '10000000-0000-4000-8000-000000000638',
          revision: 2,
          status: 'PROVIDED',
          preferredFocus: 'MOTIVATION',
          submittedAt: '2026-10-12T08:00:00Z',
          planReview: {
            required: true,
            supportPlanId: '20000000-0000-4000-8000-000000000638',
            supportPlanVersion: 1,
            reasonCode: 'PREFERENCES_CHANGED_AFTER_DRAFT_CREATION',
          },
        },
        etag: '"2"',
      }),
    })
    await renderCard(
      <SupportPlanPersonalizationCard
        api={api}
        subject="user-1"
        onReviewPlan={onReviewPlan}
      />,
    )

    expect(
      await screen.findByText('Bản đề xuất hiện tại cần được tạo lại'),
    ).toBeTruthy()
    expect(screen.getByText(/bỏ bản cũ rồi tạo lại/i)).toBeTruthy()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Xem bản đề xuất bên dưới' }),
    )
    expect(onReviewPlan).toHaveBeenCalledTimes(1)
  })

  it('keeps local selections after a stale write and offers recovery', async () => {
    const api = makeApi({
      replacePersonalization: jest.fn().mockRejectedValue(
        new ApiError({
          message: 'stale',
          code: 'SUPPORT_PLAN_PERSONALIZATION_VERSION_MISMATCH',
          status: 412,
        }),
      ),
    })
    await renderCard(
      <SupportPlanPersonalizationCard
        api={api}
        subject="user-1"
        onReviewPlan={jest.fn()}
      />,
    )

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Chỉnh tùy chọn của bạn' }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Chỉnh điều cần hỗ trợ thêm' }),
    )
    await fireEvent.press(
      screen.getByRole('checkbox', { name: 'Ít năng lượng' }),
    )
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Lưu lựa chọn' }).props
          .accessibilityState,
      ).toMatchObject({ disabled: false }),
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Lưu lựa chọn' }))

    expect(await screen.findByText(/đã được cập nhật ở nơi khác/i)).toBeTruthy()
    expect(
      screen.getByRole('checkbox', { name: 'Ít năng lượng' }).props
        .accessibilityState,
    ).toMatchObject({ checked: true })
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tải lựa chọn mới nhất' }),
    )
    await waitFor(() => expect(api.getPersonalization).toHaveBeenCalledTimes(2))
  })

  it('keeps revoked personalization preferences hidden after follow-up network retry failure', async () => {
    const getPersonalization = jest
      .fn()
      .mockResolvedValueOnce(notProvided)
      .mockRejectedValueOnce(
        new ApiError({ code: 'FORBIDDEN', message: 'Denied', status: 403 }),
      )
      .mockRejectedValueOnce(new Error('offline'))
    const api = makeApi({ getPersonalization })
    const { client } = await renderCard(
      <SupportPlanPersonalizationCard
        api={api}
        subject="user-1"
        onReviewPlan={jest.fn()}
      />,
    )
    await screen.findByRole('button', { name: 'Chỉnh tùy chọn của bạn' })
    await act(async () => {
      await client.invalidateQueries({
        queryKey: ['support-plan', 'user-1', 'personalization'],
      })
    })
    await screen.findByText('Bạn chưa có quyền xem tùy chọn này.')
    expect(
      screen.queryByRole('button', { name: 'Chỉnh tùy chọn của bạn' }),
    ).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: 'Thử tải lại' }))
    await waitFor(() => expect(getPersonalization).toHaveBeenCalledTimes(3))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(
      screen.queryByRole('button', { name: 'Chỉnh tùy chọn của bạn' }),
    ).toBeNull()
  })
})
