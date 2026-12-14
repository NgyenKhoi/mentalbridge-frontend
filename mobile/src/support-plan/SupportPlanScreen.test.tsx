import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import type { ReactElement } from 'react'
import { Linking } from 'react-native'

import { ApiError } from '@/api/api-error'
import { mamGuideBus } from '@/mam/core/mam-guide'
import { setMamAccountId } from '@/mam/mam-account'
import { appointment } from '@/appointments/appointment-fixtures'

import type { SupportPlanApi } from './support-plan-api'
import type { SupportPlanActions } from './support-plan-contract'
import { SupportPlanScreen } from './SupportPlanScreen'
import {
  makeOccurrence,
  makeOccurrenceList,
  makePlan,
  makePlanChangeRequest,
  makeReassessmentSummary,
} from './support-plan-test-fixtures'

const mockBack = jest.fn()
const mockPush = jest.fn()
const mockSignOut = jest.fn()

jest.mock('expo-router', () => ({
  router: {
    back: () => mockBack(),
    push: (path: string) => mockPush(path),
  },
  useFocusEffect: (callback: () => void) => {
    jest.requireActual('react').useEffect(callback, [callback])
  },
}))

jest.mock('@/auth/session-context', () => ({
  useSession: () => ({
    session: { subject: 'user-1', role: 'USER' },
    signOut: mockSignOut,
  }),
}))

function missing(code: string) {
  return new ApiError({ message: 'missing', code, status: 404 })
}

function makeApi(
  overrides: Partial<jest.Mocked<SupportPlanApi>> = {},
): jest.Mocked<SupportPlanApi> {
  return {
    getCurrent: jest.fn().mockRejectedValue(missing('SUPPORT_PLAN_NOT_FOUND')),
    getCurrentDraft: jest
      .fn()
      .mockRejectedValue(missing('SUPPORT_PLAN_DRAFT_NOT_FOUND')),
    getHistory: jest.fn().mockResolvedValue({
      items: [],
      nextCursor: null,
      hasMore: false,
    }),
    getActions: jest.fn().mockResolvedValue({
      supportPlanId: '10000000-0000-4000-8000-000000000001',
      modelVersion: 3,
      representationMode: 'V2_RESOURCE_ADAPTER',
      focuses: [],
    }),
    getCurrentDraftActions: jest.fn().mockResolvedValue({
      supportPlanId: '10000000-0000-4000-8000-000000000001',
      modelVersion: 3,
      representationMode: 'V2_RESOURCE_ADAPTER',
      focuses: [],
    }),
    reviewPreferenceRefresh: jest.fn(),
    applyPreferenceRefresh: jest.fn(),
    replaceSchedule: jest.fn(),
    getAppointments: jest.fn().mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2026-10-10T09:00:00Z',
    }),
    getPersonalization: jest.fn().mockResolvedValue({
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
    }),
    replacePersonalization: jest.fn(),
    replaceChoices: jest.fn(),
    activate: jest.fn(),
    changeStatus: jest.fn(),
    getOccurrences: jest.fn().mockResolvedValue(makeOccurrenceList([])),
    replaceOccurrenceEngagement: jest.fn(),
    getPlanChangeRequest: jest.fn(),
    reviewPlanChangeRequest: jest.fn(),
    decidePlanChangeRequest: jest.fn(),
    reviewReplacement: jest.fn(),
    replaceCurrent: jest.fn(),
    ...overrides,
  }
}

function makeScheduleProjection(
  plan: ReturnType<typeof makePlan>,
  firstDuration = 15,
  secondDuration = 20,
): SupportPlanActions {
  const action = (ordinal: number, duration: number) => ({
    actionId: `action-${ordinal}`,
    actionType: 'ROUTINE_SELF_MANAGEMENT' as const,
    actionVersion: 1,
    representationMode: 'NATIVE_V3' as const,
    status: 'DRAFT' as const,
    pathRole: 'PRIMARY' as const,
    purposeCode: 'WELLBEING_ROUTINE',
    rationale: null,
    ordinal,
    presentation: { title: `Hoạt động ${ordinal}`, summary: null },
    schedules: [
      {
        scheduleId: `30000000-0000-4000-8000-00000000064${ordinal}`,
        version: 1,
        schedulePolicyVersion: 'support-plan-activity-schedule-v2',
        recurrenceType: 'WEEKLY' as const,
        recurrenceDayOfWeek: null,
        daysOfWeek: [ordinal],
        preferredDaypart: 'MORNING' as const,
        estimatedDurationMinutes: duration,
        localTime: `0${7 + ordinal}:00:00`,
        timezone: 'Asia/Ho_Chi_Minh',
        effectiveFrom: '2099-01-01',
        effectiveUntil: null,
        reminderEnabled: true,
        status: 'DRAFT' as const,
      },
    ],
  })
  return {
    supportPlanId: plan.supportPlanId,
    modelVersion: 3,
    planPolicyVersion: 'support-plan-selection-v2',
    representationMode: 'NATIVE_V3',
    status: plan.status,
    version: plan.version,
    updatedAt: plan.updatedAt,
    focuses: [
      {
        focusId: 'focus-1',
        title: 'Hỗ trợ nhịp hoạt động',
        rationale: null,
        personalizationProvenance: null,
        actions: [action(1, firstDuration), action(2, secondDuration)],
      },
    ],
  }
}

function makeLegacyResourceActions(
  plan: ReturnType<typeof makePlan>,
): SupportPlanActions {
  return {
    supportPlanId: plan.supportPlanId,
    modelVersion: 3,
    planPolicyVersion: 'mb-support-plan-selection-v1',
    representationMode: 'V2_RESOURCE_ADAPTER',
    status: plan.status,
    version: plan.version,
    updatedAt: plan.updatedAt,
    focuses: [
      {
        focusId: 'resources',
        title: 'Tài nguyên',
        rationale: null,
        personalizationProvenance: null,
        actions: [
          {
            actionId: 'breathing-core',
            actionType: 'RESOURCE',
            actionVersion: 1,
            representationMode: 'V2_RESOURCE_ADAPTER',
            status: 'ACTIVE',
            pathRole: 'PRIMARY',
            purposeCode: 'GROUNDING',
            rationale: null,
            ordinal: 1,
            presentation: {
              title: 'Thở chậm trong 3 phút',
              summary: 'Một bài thở ngắn.',
            },
            schedules: [],
          },
        ],
      },
    ],
  }
}

async function renderScreen(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: 30_000 },
      mutations: { gcTime: Infinity, retry: false },
    },
  })
  const view = await render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  )
  return { ...view, client }
}

describe('mobile SupportPlan journey', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('renders the source-empty state without inventing a local plan', async () => {
    const api = makeApi()
    await renderScreen(<SupportPlanScreen api={api} />)

    expect(await screen.findByText('Chưa có kế hoạch hỗ trợ')).toBeTruthy()
    expect(api.activate).not.toHaveBeenCalled()
    expect(api.changeStatus).not.toHaveBeenCalled()
  })

  it('never says there is no activity while occurrences load or after they fail', async () => {
    const plan = makePlan('ACTIVE')
    const api = makeApi({
      getCurrent: jest.fn().mockResolvedValue(plan),
      getOccurrences: jest.fn().mockRejectedValue(new Error('offline')),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    expect(
      await screen.findByText(
        'Chưa thể tải hoạt động. Trạng thái kế hoạch vẫn được giữ nguyên.',
      ),
    ).toBeTruthy()
    expect(
      screen.queryByText('Chưa có hoạt động trong khoảng thời gian này.'),
    ).toBeNull()
  })

  it('focuses a non-UUID v2 Resource slot opened from Home', async () => {
    const plan = makePlan()
    const occurrence = makeOccurrence()
    const api = makeApi({
      getCurrent: jest.fn().mockResolvedValue(plan),
      getActions: jest.fn().mockResolvedValue(makeLegacyResourceActions(plan)),
      getOccurrences: jest
        .fn()
        .mockResolvedValue(makeOccurrenceList([occurrence])),
    })
    await renderScreen(
      <SupportPlanScreen
        api={api}
        homeOrigin={{
          state: 'valid',
          value: {
            source: 'home',
            occurrenceId: occurrence.occurrenceId,
            actionId: 'breathing-core',
            actionType: 'RESOURCE',
            localDate: occurrence.localDate,
          },
        }}
      />,
    )

    await screen.findByText('Hoạt động bạn vừa mở từ Trang chủ')
    expect(
      screen.getByTestId(`plan-activity-${occurrence.occurrenceId}`),
    ).toBeTruthy()
    expect(api.getOccurrences).toHaveBeenCalledWith(
      occurrence.localDate,
      occurrence.localDate,
    )
  })

  it.each([
    {
      name: 'personalized',
      title: 'Bắt đầu bằng bước nhỏ',
      rationale:
        'Bạn đã chọn trọng tâm này. Care chỉ dùng lựa chọn đó trong hoạt động đã được chính sách cho phép.',
      provenance: {
        personalizationId: '10000000-0000-4000-8000-000000000638',
        revision: 2,
        schemaVersion: 'support-plan-personalization-v1' as const,
        reasonCode: 'USER_PREFERENCE_AND_CARE_POLICY' as const,
      },
      badge: true,
    },
    {
      name: 'fallback',
      title: 'Hỗ trợ tâm trạng',
      rationale: 'Trọng tâm này dựa trên nội dung đã được chính sách cho phép.',
      provenance: null,
      badge: false,
    },
  ])('shows the admitted $name focus explanation', async (example) => {
    const plan = makePlan('ACTIVE')
    const api = makeApi({
      getCurrent: jest.fn().mockResolvedValue(plan),
      getActions: jest.fn().mockResolvedValue({
        supportPlanId: plan.supportPlanId,
        modelVersion: 3,
        representationMode: 'V2_RESOURCE_ADAPTER',
        focuses: [
          {
            focusId: 'focus-1',
            title: example.title,
            rationale: example.rationale,
            personalizationProvenance: example.provenance,
            actions: [
              {
                actionId: 'action-1',
                actionType: 'RESOURCE',
                status: 'ACTIVE',
                pathRole: 'PRIMARY',
                purposeCode: 'DEPRESSION_MAINTENANCE',
                presentation: {
                  title: 'Hoạt động đã kiểm tra',
                  summary: 'Một bước hỗ trợ sức khỏe tổng quát.',
                },
              },
            ],
          },
        ],
      }),
    })

    await renderScreen(<SupportPlanScreen api={api} />)

    expect(await screen.findByText(example.title)).toBeTruthy()
    expect(screen.getByText(example.rationale)).toBeTruthy()
    if (example.badge) {
      expect(screen.getByText('Theo lựa chọn của bạn')).toBeTruthy()
    } else {
      expect(screen.queryByText('Theo lựa chọn của bạn')).toBeNull()
    }
  })

  it('presents professional support as the primary path and reflects only its appointment', async () => {
    const plan = makePlan('ACTIVE')
    const actionId = '11111111-1111-4111-8111-111111111111'
    const api = makeApi({
      getCurrent: jest.fn().mockResolvedValue(plan),
      getActions: jest.fn().mockResolvedValue({
        supportPlanId: plan.supportPlanId,
        modelVersion: 3,
        representationMode: 'V2_RESOURCE_ADAPTER',
        focuses: [
          {
            focusId: 'professional-support',
            title: 'Kết nối với hỗ trợ phù hợp',
            rationale: 'Hỗ trợ chuyên môn là hướng hỗ trợ chính.',
            personalizationProvenance: null,
            actions: [
              {
                actionId,
                actionType: 'PROFESSIONAL_SUPPORT',
                status: 'ACTIVE',
                pathRole: 'PRIMARY',
                purposeCode: 'CONNECT_WITH_PROFESSIONAL_SUPPORT',
                presentation: {
                  title: 'Kết nối với chuyên gia',
                  summary: 'Hỗ trợ chuyên môn là hướng hỗ trợ chính.',
                },
              },
            ],
          },
        ],
      }),
      getAppointments: jest.fn().mockResolvedValue({
        items: [
          {
            ...appointment,
            status: 'CONFIRMED',
            originatingPlanActionId: actionId,
          },
        ],
        count: 1,
        generatedAt: '2026-10-10T09:00:00Z',
      }),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    expect(await screen.findByText('HƯỚNG HỖ TRỢ CHÍNH')).toBeTruthy()
    expect(
      await screen.findByText(
        'Trạng thái lịch hẹn: Chuyên gia đã xác nhận lịch hẹn',
      ),
    ).toBeTruthy()
    expect(
      screen.getByText(/không tự đặt lịch hoặc chia sẻ dữ liệu/),
    ).toBeTruthy()
    expect(api.getAppointments).toHaveBeenCalledWith(actionId)

    await fireEvent.press(
      screen.getByRole('button', { name: 'Tìm chuyên gia phù hợp' }),
    )
    expect(mockPush).toHaveBeenCalledWith({
      pathname: './specialists',
      params: {
        planActionId: actionId,
        supportEvaluationId: plan.source.supportEvaluationId,
      },
    })
  })

  it('keeps a professional-routing fallback visible and retries an unavailable action projection', async () => {
    const plan = makePlan('ACTIVE', {
      templateFamilies: [
        {
          family: 'DEPRESSIVE_PROFESSIONAL_ADJUNCT',
          templateVersion: 1,
          targetDomain: 'DEPRESSIVE_SYMPTOMS',
        },
      ],
    })
    const actionId = '11111111-1111-4111-8111-111111111111'
    const api = makeApi({
      getCurrent: jest.fn().mockResolvedValue(plan),
      getActions: jest
        .fn()
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce({
          supportPlanId: plan.supportPlanId,
          modelVersion: 3,
          representationMode: 'V2_RESOURCE_ADAPTER',
          focuses: [
            {
              focusId: 'professional-support',
              title: 'Kết nối với hỗ trợ phù hợp',
              rationale: 'Hỗ trợ chuyên môn là hướng hỗ trợ chính.',
              personalizationProvenance: null,
              actions: [
                {
                  actionId,
                  actionType: 'PROFESSIONAL_SUPPORT',
                  status: 'ACTIVE',
                  pathRole: 'PRIMARY',
                  purposeCode: 'CONNECT_WITH_PROFESSIONAL_SUPPORT',
                  presentation: {
                    title: 'Kết nối với chuyên gia',
                    summary: 'Hỗ trợ chuyên môn là hướng hỗ trợ chính.',
                  },
                },
              ],
            },
          ],
        }),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    expect(
      await screen.findByText(/Chưa thể tải chi tiết hướng hỗ trợ chính/),
    ).toBeTruthy()
    expect(screen.queryByText('Tìm chuyên gia phù hợp')).toBeNull()
    expect(api.getAppointments).not.toHaveBeenCalled()

    await fireEvent.press(
      screen.getByRole('button', { name: 'Thử tải lại hướng hỗ trợ' }),
    )

    expect(
      await screen.findByRole('button', { name: 'Tìm chuyên gia phù hợp' }),
    ).toBeTruthy()
    expect(api.getAppointments).toHaveBeenCalledWith(actionId)
  })

  it('does not infer an appointment state when the filtered lookup is unavailable', async () => {
    const plan = makePlan('ACTIVE')
    const actionId = '11111111-1111-4111-8111-111111111111'
    const api = makeApi({
      getCurrent: jest.fn().mockResolvedValue(plan),
      getActions: jest.fn().mockResolvedValue({
        supportPlanId: plan.supportPlanId,
        modelVersion: 3,
        representationMode: 'V2_RESOURCE_ADAPTER',
        focuses: [
          {
            focusId: 'professional-support',
            title: 'Kết nối với hỗ trợ phù hợp',
            rationale: 'Hỗ trợ chuyên môn là hướng hỗ trợ chính.',
            personalizationProvenance: null,
            actions: [
              {
                actionId,
                actionType: 'PROFESSIONAL_SUPPORT',
                status: 'ACTIVE',
                pathRole: 'PRIMARY',
                purposeCode: 'CONNECT_WITH_PROFESSIONAL_SUPPORT',
                presentation: {
                  title: 'Kết nối với chuyên gia',
                  summary: 'Hỗ trợ chuyên môn là hướng hỗ trợ chính.',
                },
              },
            ],
          },
        ],
      }),
      getAppointments: jest.fn().mockRejectedValue(new Error('offline')),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    expect(
      await screen.findByText(/MentalBridge không tự suy đoán trạng thái/),
    ).toBeTruthy()
    expect(screen.queryByText(/Trạng thái lịch hẹn:/)).toBeNull()
  })

  it('tells the Mầm guide when the plan starts', async () => {
    const api = makeApi({
      getCurrentDraft: jest.fn().mockResolvedValue(makePlan('DRAFT')),
      activate: jest.fn().mockResolvedValue(makePlan('ACTIVE')),
    })
    setMamAccountId('acc-plan')
    const heard: unknown[] = []
    const stop = mamGuideBus.subscribe((event) => heard.push(event))
    await renderScreen(<SupportPlanScreen api={api} />)
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Bắt đầu kế hoạch' }),
    )
    await waitFor(() => expect(heard).toMatchObject([{ type: 'plan-created' }]))
    stop()
    setMamAccountId(null)
  })

  it('keeps one activation command across an ambiguous retry', async () => {
    const draft = makePlan('DRAFT')
    const active = makePlan('ACTIVE')
    const api = makeApi({
      getCurrentDraft: jest.fn().mockResolvedValue(draft),
      activate: jest
        .fn()
        .mockRejectedValueOnce(
          new ApiError({ message: 'timeout', code: 'REQUEST_TIMEOUT' }),
        )
        .mockResolvedValueOnce(active),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    const activate = await screen.findByRole('button', {
      name: 'Bắt đầu kế hoạch',
    })
    await fireEvent.press(activate)
    expect(
      await screen.findByText(/Không có thay đổi nào được xác nhận/),
    ).toBeTruthy()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Bắt đầu kế hoạch' }),
    )

    await waitFor(() => expect(api.activate).toHaveBeenCalledTimes(2))
    expect(api.activate.mock.calls[0]?.[1]).toBe(
      api.activate.mock.calls[1]?.[1],
    )
  })

  it('sends a complete server-admitted selection and opening a resource does not mutate the plan', async () => {
    const draft = makePlan('DRAFT')
    const saved = makePlan('DRAFT', {
      version: 4,
      slots: [
        {
          ...draft.slots[0]!,
          selectedResource: draft.slots[0]!.allowedAlternatives[1]!,
        },
      ],
    })
    const api = makeApi({
      getCurrentDraft: jest.fn().mockResolvedValue(draft),
      replaceChoices: jest.fn().mockResolvedValue(saved),
    })
    const openUrl = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    await renderScreen(<SupportPlanScreen api={api} />)

    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Mở Thở chậm trong 3 phút',
      }),
    )
    expect(openUrl).toHaveBeenCalledWith(
      'https://example.test/resources/breathing',
    )
    expect(api.activate).not.toHaveBeenCalled()
    expect(api.changeStatus).not.toHaveBeenCalled()

    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Thư giãn có hướng dẫn' }),
    )
    await waitFor(() =>
      expect(api.replaceChoices).toHaveBeenCalledWith(draft, [
        expect.objectContaining({
          slotId: 'breathing-core',
          resourceId: draft.slots[0]!.allowedAlternatives[1]!.resourceId,
          contentVersion: '2',
        }),
      ]),
    )

    openUrl.mockRestore()
  })

  it('uses the governed replacement action instead of activating a draft over a current plan', async () => {
    const current = makePlan('ACTIVE')
    const draft = makePlan('DRAFT')
    const replaced = makePlan('ACTIVE', {
      supportPlanId: draft.supportPlanId,
      version: 4,
    })
    const review = {
      outcome: 'CURRENT_PLAN_VALID_ALTERNATIVES_AVAILABLE' as const,
      rationaleCodes: [
        'CURRENT_PLAN_ADMISSIBLE' as const,
        'PROPOSED_PLAN_ADMISSIBLE' as const,
      ],
      currentPlan: current,
      proposedPlan: draft,
      comparison: [
        {
          change: 'UNCHANGED' as const,
          currentSlotId: current.slots[0]!.slotId,
          currentResource: current.slots[0]!.selectedResource,
          proposedSlotId: draft.slots[0]!.slotId,
          proposedResource: draft.slots[0]!.selectedResource,
        },
      ],
      reassessmentSummary: makeReassessmentSummary(),
      reviewedAt: '2026-10-07T02:00:00.000Z',
    }
    const api = makeApi({
      getCurrent: jest.fn().mockResolvedValue(current),
      getCurrentDraft: jest.fn().mockResolvedValue(draft),
      reviewReplacement: jest.fn().mockResolvedValue(review),
      replaceCurrent: jest.fn().mockResolvedValue(replaced),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    expect(
      await screen.findByRole('button', { name: 'Dùng phương án mới' }),
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Bắt đầu kế hoạch' }),
    ).toBeNull()

    await fireEvent.press(
      screen.getByRole('button', { name: 'Dùng phương án mới' }),
    )
    await waitFor(() =>
      expect(api.replaceCurrent).toHaveBeenCalledWith(
        current,
        draft,
        review,
        expect.any(String),
      ),
    )
    expect(api.activate).not.toHaveBeenCalled()
  })

  it('does not reuse fresh occurrences from a replaced current plan', async () => {
    const current = makePlan('ACTIVE')
    const draft = makePlan('DRAFT')
    const replaced = makePlan('ACTIVE', {
      supportPlanId: draft.supportPlanId,
      version: 4,
    })
    const oldOccurrence = makeOccurrence({
      source: {
        ...makeOccurrence().source,
        title: 'Hoạt động của kế hoạch cũ',
      },
    })
    const newOccurrence = makeOccurrence({
      occurrenceId: '50000000-0000-4000-8000-000000000099',
      supportPlanId: replaced.supportPlanId,
      version: 1,
      source: {
        ...makeOccurrence().source,
        supportPlanVersion: replaced.version,
        title: 'Hoạt động của kế hoạch mới',
      },
    })
    const review = {
      outcome: 'CURRENT_PLAN_VALID_ALTERNATIVES_AVAILABLE' as const,
      rationaleCodes: [
        'CURRENT_PLAN_ADMISSIBLE' as const,
        'PROPOSED_PLAN_ADMISSIBLE' as const,
      ],
      currentPlan: current,
      proposedPlan: draft,
      comparison: [
        {
          change: 'UNCHANGED' as const,
          currentSlotId: current.slots[0]!.slotId,
          currentResource: current.slots[0]!.selectedResource,
          proposedSlotId: draft.slots[0]!.slotId,
          proposedResource: draft.slots[0]!.selectedResource,
        },
      ],
      reassessmentSummary: makeReassessmentSummary(),
      reviewedAt: '2026-10-07T02:00:00.000Z',
    }
    const api = makeApi({
      getCurrent: jest
        .fn()
        .mockResolvedValueOnce(current)
        .mockResolvedValueOnce(replaced),
      getCurrentDraft: jest
        .fn()
        .mockResolvedValueOnce(draft)
        .mockRejectedValueOnce(missing('SUPPORT_PLAN_DRAFT_NOT_FOUND')),
      getOccurrences: jest
        .fn()
        .mockResolvedValueOnce(makeOccurrenceList([oldOccurrence]))
        .mockResolvedValueOnce({
          ...makeOccurrenceList([newOccurrence]),
          supportPlanId: replaced.supportPlanId,
          occurrences: [newOccurrence],
        }),
      reviewReplacement: jest.fn().mockResolvedValue(review),
      replaceCurrent: jest.fn().mockResolvedValue(replaced),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    expect(await screen.findByText('Hoạt động của kế hoạch cũ')).toBeTruthy()
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Dùng phương án mới' }),
    )

    expect(await screen.findByText('Hoạt động của kế hoạch mới')).toBeTruthy()
    expect(screen.queryByText('Hoạt động của kế hoạch cũ')).toBeNull()
    expect(api.getOccurrences).toHaveBeenCalledTimes(2)
    expect(
      screen.getByRole('button', { name: 'Đã hoàn thành' }),
    ).not.toBeDisabled()
  })

  it('fails closed when occurrence authority does not match the current plan', async () => {
    const current = makePlan('ACTIVE')
    const wrongPlanOccurrence = makeOccurrence({
      supportPlanId: '10000000-0000-4000-8000-000000000099',
    })
    const api = makeApi({
      getCurrent: jest.fn().mockResolvedValue(current),
      getOccurrences: jest.fn().mockResolvedValue({
        ...makeOccurrenceList([wrongPlanOccurrence]),
        supportPlanId: wrongPlanOccurrence.supportPlanId,
        occurrences: [wrongPlanOccurrence],
      }),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    expect(
      await screen.findByText(/Hoạt động vừa thay đổi theo kế hoạch mới/),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Đã hoàn thành' })).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Tạm dừng kế hoạch' }),
    ).toBeDisabled()
    expect(api.replaceOccurrenceEngagement).not.toHaveBeenCalled()
  })

  it('shows only server-valid lifecycle actions for active, paused and completed states', async () => {
    const paused = makePlan('PAUSED')
    const api = makeApi({ getCurrent: jest.fn().mockResolvedValue(paused) })
    const rendered = await renderScreen(<SupportPlanScreen api={api} />)

    expect(
      await screen.findByRole('button', { name: 'Tiếp tục kế hoạch' }),
    ).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Tạm dừng kế hoạch' }),
    ).toBeNull()

    await rendered.unmount()
    const completedApi = makeApi({
      getHistory: jest.fn().mockResolvedValue({
        items: [makePlan('COMPLETED')],
        nextCursor: null,
        hasMore: false,
      }),
    })
    await renderScreen(<SupportPlanScreen api={completedApi} />)
    expect(await screen.findByText('Đã kết thúc')).toBeTruthy()
  })

  it('keeps persisted occurrences read-only while the authoritative plan is paused', async () => {
    const paused = makePlan('PAUSED')
    const scheduled = makeOccurrence()
    const completed = makeOccurrence({
      occurrenceId: '50000000-0000-4000-8000-000000000002',
      state: 'COMPLETED',
      displayState: 'COMPLETED',
      completedAt: '2026-10-07T02:05:00.000Z',
    })
    const api = makeApi({
      getCurrent: jest.fn().mockResolvedValue(paused),
      getOccurrences: jest.fn().mockResolvedValue({
        ...makeOccurrenceList([scheduled, completed]),
        supportPlanStatus: 'PAUSED',
      }),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    expect(
      await screen.findAllByText(
        'Tiếp tục kế hoạch để ghi nhận hoạt động này.',
      ),
    ).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Đã hoàn thành' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Bỏ qua lần này' })).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Mở lại hoạt động' }),
    ).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hữu ích' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Lưu ghi chú' })).toBeNull()
    expect(
      screen.queryByLabelText(`Ghi chú cho ${completed.source.title}`),
    ).toBeNull()
    expect(api.replaceOccurrenceEngagement).not.toHaveBeenCalled()
  })

  it('records occurrence completion and helpfulness without creating a score', async () => {
    const current = makePlan('ACTIVE')
    const scheduled = makeOccurrence()
    const completed = makeOccurrence({
      state: 'COMPLETED',
      displayState: 'COMPLETED',
      version: 3,
      completedAt: '2026-10-07T02:05:00.000Z',
    })
    const helpful = makeOccurrence({
      ...completed,
      version: 4,
      helpfulness: 'HELPFUL',
    })
    const api = makeApi({
      getCurrent: jest.fn().mockResolvedValue(current),
      getOccurrences: jest
        .fn()
        .mockResolvedValue(makeOccurrenceList([scheduled])),
      replaceOccurrenceEngagement: jest
        .fn()
        .mockResolvedValueOnce(completed)
        .mockResolvedValueOnce(helpful),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Đã hoàn thành' }),
    )
    expect(
      await screen.findByText('Đã lưu ghi nhận cho hoạt động.'),
    ).toBeTruthy()
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Hữu ích' }),
    )

    await waitFor(() =>
      expect(api.replaceOccurrenceEngagement).toHaveBeenLastCalledWith(
        expect.objectContaining({ version: 3 }),
        expect.objectContaining({
          state: 'COMPLETED',
          helpfulness: 'HELPFUL',
        }),
      ),
    )
    expect(screen.queryByText(/điểm tuân thủ/i)).toBeTruthy()
  })

  it('keeps commands locked after a successful pause until refreshed authority resolves', async () => {
    const active = makePlan('ACTIVE')
    const paused = makePlan('PAUSED', { version: 4 })
    const scheduled = makeOccurrence()
    let resolveRefresh: (plan: typeof paused) => void = () => undefined
    const pendingRefresh = new Promise<typeof paused>((resolve) => {
      resolveRefresh = resolve
    })
    const api = makeApi({
      getCurrent: jest
        .fn()
        .mockResolvedValueOnce(active)
        .mockReturnValueOnce(pendingRefresh),
      getOccurrences: jest
        .fn()
        .mockResolvedValueOnce(makeOccurrenceList([scheduled]))
        .mockResolvedValue({
          ...makeOccurrenceList([scheduled]),
          supportPlanStatus: 'PAUSED',
        }),
      changeStatus: jest.fn().mockResolvedValue(paused),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    const complete = await screen.findByRole('button', {
      name: 'Đã hoàn thành',
    })
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tạm dừng kế hoạch' }),
    )

    expect(
      await screen.findByText('Đang tải lại trạng thái có thẩm quyền…'),
    ).toBeTruthy()
    const stalePause = screen.getByRole('button', {
      name: 'Tạm dừng kế hoạch',
    })
    expect(stalePause).toBeDisabled()
    expect(complete).toBeDisabled()
    await fireEvent.press(stalePause)
    await fireEvent.press(complete)
    expect(api.changeStatus).toHaveBeenCalledTimes(1)
    expect(api.replaceOccurrenceEngagement).not.toHaveBeenCalled()

    await act(async () => resolveRefresh(paused))

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Tiếp tục kế hoạch' }),
      ).not.toBeDisabled(),
    )
    expect(
      screen.queryByRole('button', { name: 'Tạm dừng kế hoạch' }),
    ).toBeNull()
    expect(
      await screen.findByText('Tiếp tục kế hoạch để ghi nhận hoạt động này.'),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Đã hoàn thành' })).toBeNull()
  })

  it('stays fail-closed when authority refresh fails after a successful lifecycle command', async () => {
    const active = makePlan('ACTIVE')
    const paused = makePlan('PAUSED', { version: 4 })
    const api = makeApi({
      getCurrent: jest
        .fn()
        .mockResolvedValueOnce(active)
        .mockRejectedValueOnce(
          new ApiError({
            message: 'offline',
            code: 'CARE_UNAVAILABLE',
            status: 503,
          }),
        )
        .mockResolvedValueOnce(paused),
      getOccurrences: jest
        .fn()
        .mockResolvedValueOnce(makeOccurrenceList([]))
        .mockResolvedValue({
          ...makeOccurrenceList([]),
          supportPlanStatus: 'PAUSED',
        }),
      changeStatus: jest.fn().mockResolvedValue(paused),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Tạm dừng kế hoạch' }),
    )

    expect(await screen.findByText(/Các thay đổi đang bị khóa/)).toBeTruthy()
    const stalePause = screen.getByRole('button', {
      name: 'Tạm dừng kế hoạch',
    })
    expect(stalePause).toBeDisabled()
    await fireEvent.press(stalePause)
    expect(api.changeStatus).toHaveBeenCalledTimes(1)

    await fireEvent.press(
      screen.getByRole('button', { name: 'Tải lại trạng thái an toàn' }),
    )
    expect(
      await screen.findByRole('button', { name: 'Tiếp tục kế hoạch' }),
    ).not.toBeDisabled()
    expect(api.getCurrent).toHaveBeenCalledTimes(3)
  })

  it('blocks governed actions until stale recovery resolves with new authority', async () => {
    const active = makePlan('ACTIVE')
    const paused = makePlan('PAUSED', { version: 4 })
    let resolveRefresh: (plan: typeof paused) => void = () => undefined
    const pendingRefresh = new Promise<typeof paused>((resolve) => {
      resolveRefresh = resolve
    })
    const api = makeApi({
      getCurrent: jest
        .fn()
        .mockResolvedValueOnce(active)
        .mockReturnValueOnce(pendingRefresh),
      getOccurrences: jest
        .fn()
        .mockResolvedValueOnce(makeOccurrenceList([]))
        .mockResolvedValue({
          ...makeOccurrenceList([]),
          supportPlanStatus: 'PAUSED',
        }),
      changeStatus: jest.fn().mockRejectedValue(
        new ApiError({
          message: 'stale',
          code: 'SUPPORT_PLAN_VERSION_MISMATCH',
          status: 412,
        }),
      ),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Tạm dừng kế hoạch' }),
    )

    expect(await screen.findByText(/vừa thay đổi ở nơi khác/)).toBeTruthy()
    const blockedPause = screen.getByRole('button', {
      name: 'Tạm dừng kế hoạch',
    })
    expect(blockedPause).toBeDisabled()
    await fireEvent.press(blockedPause)
    expect(api.changeStatus).toHaveBeenCalledTimes(1)

    await act(async () => resolveRefresh(paused))

    expect(
      await screen.findByRole('button', { name: 'Tiếp tục kế hoạch' }),
    ).not.toBeDisabled()
    expect(
      screen.queryByRole('button', { name: 'Tạm dừng kế hoạch' }),
    ).toBeNull()
    expect(api.getCurrent).toHaveBeenCalledTimes(2)
  })

  it('stays fail-closed after recovery failure until an explicit reload succeeds', async () => {
    const active = makePlan('ACTIVE')
    const paused = makePlan('PAUSED', { version: 4 })
    const api = makeApi({
      getCurrent: jest
        .fn()
        .mockResolvedValueOnce(active)
        .mockRejectedValueOnce(
          new ApiError({
            message: 'offline',
            code: 'CARE_UNAVAILABLE',
            status: 503,
          }),
        )
        .mockResolvedValueOnce(paused),
      getOccurrences: jest
        .fn()
        .mockResolvedValueOnce(makeOccurrenceList([]))
        .mockResolvedValue({
          ...makeOccurrenceList([]),
          supportPlanStatus: 'PAUSED',
        }),
      changeStatus: jest.fn().mockRejectedValueOnce(
        new ApiError({
          message: 'stale',
          code: 'SUPPORT_PLAN_VERSION_MISMATCH',
          status: 412,
        }),
      ),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Tạm dừng kế hoạch' }),
    )

    expect(await screen.findByText(/Các thay đổi đang bị khóa/)).toBeTruthy()
    const blockedPause = screen.getByRole('button', {
      name: 'Tạm dừng kế hoạch',
    })
    expect(blockedPause).toBeDisabled()
    await fireEvent.press(blockedPause)
    expect(api.changeStatus).toHaveBeenCalledTimes(1)

    await fireEvent.press(
      screen.getByRole('button', { name: 'Tải lại trạng thái an toàn' }),
    )
    expect(
      await screen.findByRole('button', { name: 'Tiếp tục kế hoạch' }),
    ).not.toBeDisabled()
    expect(api.getCurrent).toHaveBeenCalledTimes(3)
  })

  it('reviews and explicitly accepts a specialist proposal from its deep link', async () => {
    const pending = makePlanChangeRequest()
    const accepted = makePlanChangeRequest({
      status: 'ACCEPTED',
      outcomeCode: 'PROPOSAL_APPLIED',
      version: 1,
      decidedAt: '2026-10-07T02:00:00.000Z',
      replacementSupportPlanId: '10000000-0000-4000-8000-000000000003',
      replacementSupportPlanVersion: 1,
    })
    const api = makeApi({
      getPlanChangeRequest: jest.fn().mockResolvedValue(pending),
      decidePlanChangeRequest: jest.fn().mockResolvedValue(accepted),
    })
    await renderScreen(
      <SupportPlanScreen api={api} proposalId={pending.sourceProposalId} />,
    )

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Chấp nhận đề xuất' }),
    )

    await waitFor(() =>
      expect(api.decidePlanChangeRequest).toHaveBeenCalledWith(
        pending,
        'ACCEPT',
        expect.any(String),
      ),
    )
    expect(await screen.findByText(/Đã áp dụng đề xuất/)).toBeTruthy()
  })

  it('keeps the active plan during draft failure and unlocks it after retry', async () => {
    const active = makePlan('ACTIVE')
    const draft = makePlan('DRAFT')
    const getCurrentDraft = jest
      .fn()
      .mockRejectedValueOnce(
        new ApiError({
          code: 'CARE_UNAVAILABLE',
          message: 'failed',
          status: 503,
        }),
      )
      .mockResolvedValue(draft)
    const api = makeApi({
      getCurrent: jest.fn().mockResolvedValue(active),
      getCurrentDraft,
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    expect(await screen.findByText('Kế hoạch hiện tại')).toBeOnTheScreen()
    const pause = screen.getByRole('button', { name: 'Tạm dừng kế hoạch' })
    expect(pause).toBeDisabled()
    await fireEvent.press(pause)
    expect(api.changeStatus).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByRole('button', { name: 'Thử tải lại' }))
    expect(await screen.findByText('Phương án thay thế')).toBeOnTheScreen()
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Tạm dừng kế hoạch' }),
      ).toBeEnabled(),
    )
    expect(screen.queryByRole('button', { name: 'Thử tải lại' })).toBeNull()
    expect(getCurrentDraft).toHaveBeenCalledTimes(2)
  })

  it('keeps a draft visible but blocks activation when current plan authority is unavailable', async () => {
    const api = makeApi({
      getCurrent: jest.fn().mockRejectedValue(
        new ApiError({
          code: 'CARE_UNAVAILABLE',
          message: 'failed',
          status: 503,
        }),
      ),
      getCurrentDraft: jest.fn().mockResolvedValue(makePlan('DRAFT')),
    })
    await renderScreen(<SupportPlanScreen api={api} />)

    expect(await screen.findByText('Kế hoạch đề xuất')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Thử tải lại' }),
    ).toBeOnTheScreen()
    const activate = screen.queryByRole('button', { name: 'Bắt đầu kế hoạch' })
    if (activate) {
      expect(activate).toBeDisabled()
      await fireEvent.press(activate)
    }
    expect(api.activate).not.toHaveBeenCalled()
  })

  it.each([401, 403])(
    'hides cached plans when the other query loses access with %s',
    async (status) => {
      const getCurrentDraft = jest
        .fn()
        .mockRejectedValueOnce(missing('SUPPORT_PLAN_DRAFT_NOT_FOUND'))
        .mockRejectedValue(
          new ApiError({ code: 'ACCESS_DENIED', message: 'Denied', status }),
        )
      const api = makeApi({
        getCurrent: jest.fn().mockResolvedValue(makePlan('ACTIVE')),
        getCurrentDraft,
      })
      const { client } = await renderScreen(<SupportPlanScreen api={api} />)
      await screen.findByText('Kế hoạch hiện tại')
      await act(async () => {
        await client.invalidateQueries({
          queryKey: ['support-plan', 'user-1', 'draft'],
        })
      })
      await waitFor(() =>
        expect(screen.queryByText('Kế hoạch hiện tại')).toBeNull(),
      )
    },
  )

  it.each([
    [401, 'Phiên đăng nhập đã hết hạn'],
    [403, 'không có quyền'],
    [503, 'Chưa thể tải kế hoạch hỗ trợ lúc này'],
  ])(
    'fails closed when the owner query returns %s',
    async (status, message) => {
      const error = new ApiError({
        message: 'failed',
        code: status === 401 ? 'UNAUTHORIZED' : 'CARE_UNAVAILABLE',
        status,
      })
      const api = makeApi({
        getCurrent: jest.fn().mockRejectedValue(error),
        getCurrentDraft: jest.fn().mockRejectedValue(error),
      })
      await renderScreen(<SupportPlanScreen api={api} />)

      expect(await screen.findByText(new RegExp(message))).toBeTruthy()
      expect(api.activate).not.toHaveBeenCalled()
      expect(api.changeStatus).not.toHaveBeenCalled()
    },
  )

  it('reloads one stale schedule without losing another unsaved action draft', async () => {
    const draft = makePlan('DRAFT', { version: 3 })
    const refreshedDraft = makePlan('DRAFT', {
      version: 4,
      updatedAt: '2026-10-12T02:00:00.000Z',
    })
    const api = makeApi({
      getCurrentDraft: jest
        .fn()
        .mockResolvedValueOnce(draft)
        .mockResolvedValue(refreshedDraft),
      getCurrentDraftActions: jest
        .fn()
        .mockResolvedValueOnce(makeScheduleProjection(draft))
        .mockResolvedValue(makeScheduleProjection(refreshedDraft, 30, 20)),
      replaceSchedule: jest.fn().mockRejectedValue(
        new ApiError({
          message: 'stale',
          code: 'SUPPORT_PLAN_VERSION_MISMATCH',
          status: 412,
        }),
      ),
    })

    await renderScreen(<SupportPlanScreen api={api} />)

    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Chỉnh hoạt động: Hoạt động 1',
      }),
    )
    await fireEvent.changeText(
      screen.getByLabelText('Thời lượng dự kiến (phút)'),
      '25',
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Chỉnh hoạt động: Hoạt động 2' }),
    )
    await fireEvent.changeText(
      screen.getByLabelText('Thời lượng dự kiến (phút)'),
      '35',
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Chỉnh hoạt động: Hoạt động 1' }),
    )
    expect(screen.getByLabelText('Thời lượng dự kiến (phút)').props.value).toBe(
      '25',
    )
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Lưu lịch' }).props
          .accessibilityState.disabled,
      ).toBe(false),
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Lưu lịch' }))
    await waitFor(() => expect(api.replaceSchedule).toHaveBeenCalledTimes(1))

    const reload = await screen.findByRole('button', {
      name: 'Tải lịch mới',
    })
    await act(async () => {
      await fireEvent.press(reload)
    })

    await screen.findByText(
      'Đã tải trạng thái mới nhất. Hãy kiểm tra lại trước khi tiếp tục.',
    )
    await waitFor(() =>
      expect(
        screen.getByLabelText('Thời lượng dự kiến (phút)').props.value,
      ).toBe('30'),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Chỉnh hoạt động: Hoạt động 2' }),
    )
    expect(screen.getByLabelText('Thời lượng dự kiến (phút)').props.value).toBe(
      '35',
    )
  })

  it('keeps a revoked support plan hidden when a follow-up retry fails offline', async () => {
    const active = makePlan('ACTIVE')
    const getCurrent = jest
      .fn()
      .mockResolvedValueOnce(active)
      .mockRejectedValueOnce(
        new ApiError({ code: 'FORBIDDEN', message: 'Denied', status: 403 }),
      )
      .mockRejectedValueOnce(new Error('offline'))
    const getCurrentDraft = jest
      .fn()
      .mockRejectedValueOnce(missing('SUPPORT_PLAN_DRAFT_NOT_FOUND'))
      .mockRejectedValueOnce(
        new ApiError({ code: 'FORBIDDEN', message: 'Denied', status: 403 }),
      )
      .mockRejectedValueOnce(new Error('offline'))
    const api = makeApi({ getCurrent, getCurrentDraft })
    const { client } = await renderScreen(<SupportPlanScreen api={api} />)
    await screen.findByText('Kế hoạch hiện tại')

    await act(async () => {
      await client.invalidateQueries({
        queryKey: ['support-plan'],
      })
    })
    await screen.findByText(/không có quyền/)
    expect(screen.queryByText('Kế hoạch hiện tại')).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }))
    await waitFor(() => expect(getCurrent).toHaveBeenCalledTimes(3))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(screen.queryByText('Kế hoạch hiện tại')).toBeNull()
  })
})
