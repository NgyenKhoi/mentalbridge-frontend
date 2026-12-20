import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest'

import { getCurrentConsents } from '@/features/assessment/api/browser-care'
import {
  ensureCurrentSupportGuide,
  getGuidedJourney,
} from '@/features/support-guide/api/browser-support-guide'
import {
  activateSupportPlan,
  proposeSupportPlanDraft,
} from '@/features/support-plan/api/browser-support-plan'
import { getHomeNextStep } from '@/features/home/browser-home-next-step'
import {
  createInitialCheckEvaluation,
  getCurrentQuestionnaire,
  getInitialCheckState,
  saveCareProfile,
  submitInitialCheckAssessment,
} from '@/features/assessment/api/browser-care'
import { useMamSuppress } from '@/features/mam/mam-suppression'
import OnboardingAssessmentJourney, {
  PHQ9_QUESTIONS,
  GAD7_QUESTIONS,
} from './OnboardingAssessmentJourney'

const mockPush = vi.fn()
const mockReplace = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
}))

const mockShowActionToast = vi.fn()
vi.mock('@/components/ui/FeedbackProvider', () => ({
  useFeedback: () => ({
    showActionToast: mockShowActionToast,
  }),
}))

vi.mock('@/features/assessment/api/browser-care', () => ({
  getCareProfile: vi.fn().mockResolvedValue({
    displayName: 'Minh Khôi',
    dateOfBirth: '1998-05-12',
    gender: 'MALE',
    version: 1,
  }),
  saveCareProfile: vi.fn().mockResolvedValue({
    displayName: 'Minh Khôi',
    dateOfBirth: '1998-01-01',
    gender: 'MALE',
    version: 2,
  }),
  getCurrentQuestionnaire: vi.fn().mockImplementation((instrument: string) =>
    Promise.resolve({
      definitionId: `${instrument.toLowerCase()}-def-1`,
      title: instrument === 'PHQ9' ? 'PHQ-9' : 'GAD-7',
      referencePeriodDays: 14,
      questions:
        instrument === 'PHQ9'
          ? PHQ9_QUESTIONS.map((q) => ({
              questionId: q.id,
              itemNumber: q.itemNumber,
              prompt: q.prompt,
            }))
          : GAD7_QUESTIONS.map((q) => ({
              questionId: q.id,
              itemNumber: q.itemNumber,
              prompt: q.prompt,
            })),
    }),
  ),
  getPrivacyDisclosure: vi.fn().mockResolvedValue({
    version: 'privacy-capstone-v3',
    title: 'Privacy Policy',
    content: 'Content',
  }),
  getCurrentConsents: vi.fn().mockResolvedValue({ decisions: [] }),
  recordPrivacyDecision: vi.fn().mockResolvedValue({}),
  submitInitialCheckAssessment: vi.fn().mockResolvedValue({}),
  createInitialCheckEvaluation: vi.fn().mockResolvedValue({}),
  getInitialCheckState: vi.fn().mockResolvedValue({ phase: 'PHQ9' }),
}))

vi.mock('@/features/mam/mam-suppression', () => ({ useMamSuppress: vi.fn() }))

// framer-motion keeps its own frame loop on the real clock; here entrances and exits are plain elements.
vi.mock('framer-motion', async () => {
  const { createElement } = await import('react')
  const MOTION_PROPS = ['initial', 'animate', 'exit', 'transition']
  const plain = (tag: string) => (props: Record<string, unknown>) =>
    createElement(
      tag,
      Object.fromEntries(
        Object.entries(props).filter(([key]) => !MOTION_PROPS.includes(key)),
      ),
    )
  return {
    AnimatePresence: ({ children }: { children?: React.ReactNode }) => children,
    motion: {
      section: plain('section'),
      div: plain('div'),
      circle: plain('circle'),
      path: plain('path'),
    },
  }
})

// jsdom has no 2D canvas: the river scene falls back to its plain gradient.
HTMLCanvasElement.prototype.getContext = (() =>
  null) as unknown as HTMLCanvasElement['getContext']

// The boat Mầm of the river scene: record what the step asks of her.
const boatMam = vi.hoisted(() => ({
  props: [] as Array<{
    behavior?: string
    oneShot?: { kind: string; key: string | number } | null
  }>,
}))
vi.mock('@/features/mam/MamCharacter', () => ({
  MamCharacter: (props: (typeof boatMam.props)[number]) => {
    boatMam.props.push(props)
    return <div data-testid="boat-mam" />
  },
}))

vi.mock('@/features/assessment/components/ReassessmentReview', () => ({
  ReassessmentReview: ({
    footer,
    withPlan,
  }: {
    footer?: React.ReactNode
    withPlan?: boolean
  }) => (
    <div>
      {withPlan === false ? 'Nhìn lại 14 ngày qua' : 'Chặng vừa khép lại'}
      {footer}
    </div>
  ),
}))

vi.mock('@/features/home/browser-home-next-step', () => ({
  getHomeNextStep: vi.fn().mockResolvedValue({ plan: null }),
}))

vi.mock('@/features/support-plan/api/browser-support-plan', () => ({
  proposeSupportPlanDraft: vi.fn().mockResolvedValue({
    supportPlanId: 'plan-123',
    version: 1,
  }),
  activateSupportPlan: vi.fn().mockResolvedValue({}),
  getCurrentSupportPlanDraft: vi.fn().mockResolvedValue(null),
}))

vi.mock('@/features/support-guide/api/browser-support-guide', () => ({
  ensureCurrentSupportGuide: vi
    .fn()
    .mockResolvedValue({ supportGuideId: 'guide-123' }),
  getGuidedJourney: vi
    .fn()
    .mockResolvedValue({ episodeId: null, assessmentInProgress: false }),
}))

describe('OnboardingAssessmentJourney', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.scrollTo = vi.fn()
  })

  it('turns a retake after a completed initial check into a reassessment', async () => {
    vi.mocked(getGuidedJourney).mockResolvedValueOnce({
      episodeId: 'episode-1',
      assessmentInProgress: false,
    } as never)
    render(<OnboardingAssessmentJourney />)
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith(
        '/initial-check?purpose=reassessment',
      ),
    )
    expect(screen.queryByLabelText(/Tên gọi thân mật/i)).not.toBeInTheDocument()
  })

  it('keeps an unfinished initial check on its own journey', async () => {
    vi.mocked(getGuidedJourney).mockResolvedValueOnce({
      episodeId: 'episode-1',
      assessmentInProgress: true,
    } as never)
    render(<OnboardingAssessmentJourney />)
    expect(
      await screen.findByLabelText(/Tên gọi thân mật/i),
    ).toBeInTheDocument()
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('renders Step 1 (Hoàn thiện hồ sơ) with profile inputs and priority goals', async () => {
    render(<OnboardingAssessmentJourney />)

    expect(
      await screen.findByText(
        'Chào mừng bạn đến với MentalBridge. Hãy hoàn thiện hồ sơ của bạn.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/Tên gọi thân mật/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Năm sinh/i)).toBeInTheDocument()
    expect(screen.queryByText('Cải thiện giấc ngủ')).not.toBeInTheDocument()
    expect(
      screen.queryByLabelText(/Môi trường làm việc/i),
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(/Lưu thông tin & Bắt đầu bài sàng lọc đầu tiên/i),
    ).toBeInTheDocument()
  })

  it('starts at the questionnaire when the profile and screening consent already exist', async () => {
    vi.mocked(getCurrentConsents).mockResolvedValueOnce({
      decisions: [{ policyVersion: 'privacy-capstone-v3', granted: true }],
    } as unknown as Awaited<ReturnType<typeof getCurrentConsents>>)
    render(<OnboardingAssessmentJourney />)

    expect(
      await screen.findByText('PHQ-9 — Sàng lọc triệu chứng'),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText(/Tên gọi thân mật/i)).toBeNull()
  })

  it('keeps Step 1 when the profile exists but screening consent does not', async () => {
    render(<OnboardingAssessmentJourney />)

    expect(await screen.findByLabelText(/Tên gọi thân mật/i)).toHaveValue(
      'Minh Khôi',
    )
  })

  it('says the user must be 18 when the birth year is too recent', async () => {
    render(<OnboardingAssessmentJourney />)
    const yearInput = await screen.findByLabelText(/Năm sinh/i)
    fireEvent.change(yearInput, {
      target: { value: String(new Date().getFullYear() - 1) },
    })
    fireEvent.click(
      screen.getByText(/Lưu thông tin & Bắt đầu bài sàng lọc đầu tiên/i),
    )

    expect(
      await screen.findByText('Bạn cần đủ 18 tuổi để tạo hồ sơ.'),
    ).toBeInTheDocument()
    expect(saveCareProfile).not.toHaveBeenCalled()
  })

  it('allows filling Step 1 and progressing to Step 2 (PHQ-9 & GAD-7)', async () => {
    render(<OnboardingAssessmentJourney />)

    const nameInput = await screen.findByLabelText(/Tên gọi thân mật/i)
    fireEvent.change(nameInput, { target: { value: 'Minh Khôi' } })

    const yearInput = screen.getByLabelText(/Năm sinh/i)
    fireEvent.change(yearInput, { target: { value: '1998' } })

    const submitBtn = screen.getByText(
      /Lưu thông tin & Bắt đầu bài sàng lọc đầu tiên/i,
    )
    fireEvent.click(submitBtn)

    expect(
      await screen.findByText('PHQ-9 — Sàng lọc triệu chứng'),
    ).toBeInTheDocument()
    expect(screen.getByText(/Câu 1\/9/i)).toBeInTheDocument()
  })

  it('says a screening done before sign-up waits and saves the profile straight into that result', async () => {
    window.localStorage.setItem(
      'mentalbridge.anonymous-claim',
      JSON.stringify({
        expiresAt: Date.now() + 60_000,
        email: 'member@example.com',
      }),
    )
    render(<OnboardingAssessmentJourney />)

    expect(
      await screen.findByRole('heading', {
        name: 'Hoàn thiện hồ sơ để xem kết quả bạn vừa làm.',
      }),
    ).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Tên gọi thân mật/i), {
      target: { value: 'Minh Khôi' },
    })
    fireEvent.change(screen.getByLabelText(/Năm sinh/i), {
      target: { value: '1998' },
    })
    fireEvent.click(screen.getByRole('button', { name: /xem kết quả/i }))

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith('/assessment/anonymous/claim'),
    )
    expect(screen.queryByText(/Câu 1\/9/i)).toBeNull()
    window.localStorage.removeItem('mentalbridge.anonymous-claim')
  })

  it('stays on the profile step with an error when saving the profile fails', async () => {
    vi.mocked(saveCareProfile).mockRejectedValueOnce(new Error('down'))
    render(<OnboardingAssessmentJourney />)

    fireEvent.click(
      await screen.findByText(/Lưu thông tin & Bắt đầu bài sàng lọc đầu tiên/i),
    )

    await waitFor(() =>
      expect(mockShowActionToast).toHaveBeenCalledWith(
        expect.objectContaining({ tone: 'error' }),
      ),
    )
    expect(screen.queryByText('PHQ-9 — Sàng lọc triệu chứng')).toBeNull()
    expect(screen.getByLabelText(/Tên gọi thân mật/i)).toBeInTheDocument()
  })

  it('allows answering PHQ-9 (9 questions) and transitioning smoothly to GAD-7 (7 questions)', async () => {
    render(<OnboardingAssessmentJourney />)

    // Move to step 2
    const submitStep1 = await screen.findByText(
      /Lưu thông tin & Bắt đầu bài sàng lọc đầu tiên/i,
    )
    fireEvent.click(submitStep1)

    expect(
      await screen.findByText('PHQ-9 — Sàng lọc triệu chứng'),
    ).toBeInTheDocument()

    // Answer all 9 questions of PHQ-9
    for (let i = 0; i < 9; i++) {
      expect(
        screen.getByText(new RegExp(`Câu ${i + 1}/9`, 'i')),
      ).toBeInTheDocument()

      // Click option "Vài ngày"
      const optionLabel = screen.getByText('Vài ngày')
      fireEvent.click(optionLabel)

      if (i < 8) {
        const nextBtn = screen.getByText('Câu tiếp theo →')
        fireEvent.click(nextBtn)
      } else {
        // Last question of PHQ-9
        const saveAndNextBtn = screen.getByText(
          'Lưu PHQ-9 và tiếp tục sang GAD-7 →',
        )
        fireEvent.click(saveAndNextBtn)
      }
    }

    // Now should be on GAD-7
    expect(
      await screen.findByText('GAD-7 — Sàng lọc triệu chứng lo âu'),
    ).toBeInTheDocument()
    expect(screen.getByText(/Câu 1\/7/i)).toBeInTheDocument()

    // Verify user can go back to PHQ-9 if needed
    const prevBtn = screen.getByText('← Câu trước')
    fireEvent.click(prevBtn)
    expect(
      await screen.findByText('PHQ-9 — Sàng lọc triệu chứng'),
    ).toBeInTheDocument()
    expect(screen.getByText(/Câu 9\/9/i)).toBeInTheDocument()

    // Return to GAD-7
    const backToGad7Btn = screen.getByText('Lưu PHQ-9 và tiếp tục sang GAD-7 →')
    fireEvent.click(backToGad7Btn)
    expect(
      await screen.findByText('GAD-7 — Sàng lọc triệu chứng lo âu'),
    ).toBeInTheDocument()

    // Answer all 7 questions of GAD-7
    for (let j = 0; j < 7; j++) {
      expect(
        screen.getByText(new RegExp(`Câu ${j + 1}/7`, 'i')),
      ).toBeInTheDocument()
      const optionLabel = screen.getByText('Vài ngày')
      fireEvent.click(optionLabel)

      if (j < 6) {
        const nextBtn = screen.getByText('Câu tiếp theo →')
        fireEvent.click(nextBtn)
      } else {
        const submitAllBtn = screen.getByText(
          'Nộp bài & Xem phân tích ý nghĩa kết quả →',
        )
        fireEvent.click(submitAllBtn)
      }
    }

    // Should now reach Step 3: Ý nghĩa kết quả with BOTH PHQ-9 and GAD-7
    expect(await screen.findByText(/Tâm trạng · PHQ-9/i)).toBeInTheDocument()
    expect(screen.getByText(/Lo âu · GAD-7/i)).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Ý nghĩa kết quả' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Cơ chế giao cảm cảnh giác cao'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Xem gợi ý hỗ trợ' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/gợi ý hỗ trợ sẽ chỉ ra/)).toBeInTheDocument()
    expect(screen.queryByText(/lộ trình 14 ngày/)).not.toBeInTheDocument()
    // The resource cards and the link that scrolled to them are gone.
    expect(
      screen.queryByText(/Tài nguyên gợi ý tức thì/),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText(/tài nguyên hỗ trợ gợi ý/),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/Kỹ thuật thở cơ hoành/)).not.toBeInTheDocument()
    expect(screen.getByText('4. Gợi ý hỗ trợ')).toBeInTheDocument()
  })

  it('keeps the answers and stays on PHQ-9 when sending fails, then resends with the same key', async () => {
    vi.mocked(submitInitialCheckAssessment).mockRejectedValueOnce(
      new Error('down'),
    )
    render(<OnboardingAssessmentJourney />)
    fireEvent.click(
      await screen.findByText(/Lưu thông tin & Bắt đầu bài sàng lọc đầu tiên/i),
    )
    await screen.findByText('PHQ-9 — Sàng lọc triệu chứng')
    for (let i = 0; i < 8; i++) {
      fireEvent.click(screen.getByText('Vài ngày'))
      fireEvent.click(screen.getByText('Câu tiếp theo →'))
    }
    fireEvent.click(screen.getByText('Vài ngày'))
    fireEvent.click(screen.getByText('Lưu PHQ-9 và tiếp tục sang GAD-7 →'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa gửi được câu trả lời',
    )
    expect(mockShowActionToast).not.toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Đã lưu bài PHQ-9. Tiếp tục làm bài GAD-7',
      }),
    )
    expect(screen.getByText(/Câu 9\/9/i)).toBeInTheDocument()
    expect(screen.queryByText('GAD-7 — Sàng lọc triệu chứng lo âu')).toBeNull()

    fireEvent.click(screen.getByText('Lưu PHQ-9 và tiếp tục sang GAD-7 →'))
    expect(
      await screen.findByText('GAD-7 — Sàng lọc triệu chứng lo âu'),
    ).toBeInTheDocument()
    const calls = vi.mocked(submitInitialCheckAssessment).mock.calls
    expect(calls).toHaveLength(2)
    expect(calls[1][2]).toBe(calls[0][2])
  })

  it('sends nothing when the questionnaire cannot be read, then sends server ids on retry', async () => {
    vi.mocked(getCurrentQuestionnaire).mockRejectedValueOnce(new Error('down'))
    render(<OnboardingAssessmentJourney />)
    fireEvent.click(
      await screen.findByText(/Lưu thông tin & Bắt đầu bài sàng lọc đầu tiên/i),
    )
    await screen.findByText('PHQ-9 — Sàng lọc triệu chứng')
    for (let i = 0; i < 8; i++) {
      fireEvent.click(screen.getByText('Vài ngày'))
      fireEvent.click(screen.getByText('Câu tiếp theo →'))
    }
    fireEvent.click(screen.getByText('Vài ngày'))
    fireEvent.click(screen.getByText('Lưu PHQ-9 và tiếp tục sang GAD-7 →'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa gửi được câu trả lời',
    )
    expect(submitInitialCheckAssessment).not.toHaveBeenCalled()

    fireEvent.click(screen.getByText('Lưu PHQ-9 và tiếp tục sang GAD-7 →'))
    expect(
      await screen.findByText('GAD-7 — Sàng lọc triệu chứng lo âu'),
    ).toBeInTheDocument()
    const [, payload] = vi.mocked(submitInitialCheckAssessment).mock.calls[0]
    expect(payload.questionnaireDefinitionId).toBe('phq9-def-1')
    expect(payload.answers.map((answer) => answer.questionId)).toEqual(
      PHQ9_QUESTIONS.map((q) => q.id),
    )
  })

  it('uses a new idempotency key when an answer changes after a failed send', async () => {
    vi.mocked(submitInitialCheckAssessment).mockRejectedValueOnce(
      new Error('down'),
    )
    render(<OnboardingAssessmentJourney />)
    fireEvent.click(
      await screen.findByText(/Lưu thông tin & Bắt đầu bài sàng lọc đầu tiên/i),
    )
    await screen.findByText('PHQ-9 — Sàng lọc triệu chứng')
    for (let i = 0; i < 8; i++) {
      fireEvent.click(screen.getByText('Vài ngày'))
      fireEvent.click(screen.getByText('Câu tiếp theo →'))
    }
    fireEvent.click(screen.getByText('Vài ngày'))
    fireEvent.click(screen.getByText('Lưu PHQ-9 và tiếp tục sang GAD-7 →'))
    await screen.findByRole('alert')

    fireEvent.click(screen.getByText('Gần như mỗi ngày'))
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(screen.getByText('Lưu PHQ-9 và tiếp tục sang GAD-7 →'))
    await screen.findByText('GAD-7 — Sàng lọc triệu chứng lo âu')
    const calls = vi.mocked(submitInitialCheckAssessment).mock.calls
    expect(calls).toHaveLength(2)
    expect(calls[1][2]).not.toBe(calls[0][2])
  })

  it('opens the Support Guide from Step 3 without touching the plan', async () => {
    render(<OnboardingAssessmentJourney />)

    // Complete Step 1
    const submitStep1 = await screen.findByText(
      /Lưu thông tin & Bắt đầu bài sàng lọc đầu tiên/i,
    )
    fireEvent.click(submitStep1)

    // Complete Step 2 PHQ-9
    await screen.findByText('PHQ-9 — Sàng lọc triệu chứng')
    for (let i = 0; i < 9; i++) {
      fireEvent.click(screen.getByText('Vài ngày'))
      if (i < 8) {
        fireEvent.click(screen.getByText('Câu tiếp theo →'))
      } else {
        fireEvent.click(screen.getByText('Lưu PHQ-9 và tiếp tục sang GAD-7 →'))
      }
    }

    // Complete Step 2 GAD-7
    await screen.findByText('GAD-7 — Sàng lọc triệu chứng lo âu')
    for (let j = 0; j < 7; j++) {
      fireEvent.click(screen.getByText('Vài ngày'))
      if (j < 6) {
        fireEvent.click(screen.getByText('Câu tiếp theo →'))
      } else {
        fireEvent.click(
          screen.getByText('Nộp bài & Xem phân tích ý nghĩa kết quả →'),
        )
      }
    }

    fireEvent.click(
      await screen.findByRole('button', { name: 'Xem gợi ý hỗ trợ' }),
    )

    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith('/support-guides/guide-123'),
    )
    expect(ensureCurrentSupportGuide).toHaveBeenCalledTimes(1)
    expect(proposeSupportPlanDraft).not.toHaveBeenCalled()
    expect(activateSupportPlan).not.toHaveBeenCalled()
    expect(screen.queryByText(/đã được kích hoạt/)).not.toBeInTheDocument()
  })

  async function reachStep3(
    purpose?: 'REASSESSMENT',
    planReview = false,
    accountId?: string,
  ) {
    render(
      <OnboardingAssessmentJourney
        purpose={purpose}
        planReview={planReview}
        accountId={accountId}
      />,
    )
    if (purpose !== 'REASSESSMENT') {
      fireEvent.click(
        await screen.findByText(
          /Lưu thông tin & Bắt đầu bài sàng lọc đầu tiên/i,
        ),
      )
    }
    await screen.findByText('PHQ-9 — Sàng lọc triệu chứng')
    for (let i = 0; i < 9; i++) {
      fireEvent.click(screen.getByText('Vài ngày'))
      fireEvent.click(
        screen.getByText(
          i < 8 ? 'Câu tiếp theo →' : 'Lưu PHQ-9 và tiếp tục sang GAD-7 →',
        ),
      )
    }
    await screen.findByText('GAD-7 — Sàng lọc triệu chứng lo âu')
    for (let j = 0; j < 7; j++) {
      fireEvent.click(screen.getByText('Vài ngày'))
      fireEvent.click(
        screen.getByText(
          j < 6
            ? 'Câu tiếp theo →'
            : 'Nộp bài & Xem phân tích ý nghĩa kết quả →',
        ),
      )
    }
    await screen.findByText(/Tâm trạng · PHQ-9/i)
  }

  it('REASSESSMENT never proposes or activates a plan and ends with the review', async () => {
    // The next-step links show only beside a known, non-safety result.
    vi.mocked(createInitialCheckEvaluation).mockResolvedValueOnce({
      supportTier: 'SELF_GUIDED_SUPPORT',
    } as never)
    await reachStep3('REASSESSMENT')
    expect(
      screen.queryByRole('button', { name: 'Xem gợi ý hỗ trợ' }),
    ).not.toBeInTheDocument()
    // Not made at the result: the Guide waits for the review's self-report (Guide map v2).
    expect(ensureCurrentSupportGuide).not.toHaveBeenCalled()
    // No plan in use: the result names no plan, and points to the new Guide and to the plan page.
    const next = await screen.findByRole('navigation', {
      name: 'Sau lượt làm lại này',
    })
    expect(
      within(next).getByRole('link', { name: /Gợi ý hỗ trợ mới/ }),
    ).toHaveAttribute('href', '/support-guides')
    expect(
      within(next).getByRole('link', { name: /Kế hoạch hỗ trợ/ }),
    ).toHaveAttribute('href', '/support-plan')
    expect(screen.queryByText(/Kế hoạch của bạn chưa thay đổi/)).toBeNull()

    fireEvent.click(screen.getByText('Xem nhìn lại 14 ngày →'))

    expect(await screen.findByText('Nhìn lại 14 ngày qua')).toBeInTheDocument()
    expect(screen.getByText('4. Nhìn lại')).toBeInTheDocument()
    expect(screen.queryByText(/bài sàng lọc đầu tiên/i)).not.toBeInTheDocument()
    expect(proposeSupportPlanDraft).not.toHaveBeenCalled()
    expect(activateSupportPlan).not.toHaveBeenCalled()
    // No plan in use: the next step is the Guide made for this retake, and there is no chặng to open.
    expect(
      await screen.findByRole('link', { name: 'Xem gợi ý hỗ trợ mới →' }),
    ).toHaveAttribute('href', '/support-guides')
    expect(
      screen.getByRole('link', { name: 'Về trang tổng quan' }),
    ).toHaveAttribute('href', '/dashboard')
    expect(
      screen.queryByRole('link', { name: 'Xem phiếu chặng vừa qua' }),
    ).toBeNull()
  })

  it('REASSESSMENT with a plan in use sends the plan link to the review and says the plan is unchanged once', async () => {
    vi.mocked(createInitialCheckEvaluation).mockResolvedValueOnce({
      supportTier: 'SELF_GUIDED_SUPPORT',
    } as never)
    vi.mocked(getHomeNextStep).mockResolvedValueOnce({
      plan: { supportPlanId: 'plan-1' },
    } as never)
    await reachStep3('REASSESSMENT')
    const next = await screen.findByRole('navigation', {
      name: 'Sau lượt làm lại này',
    })
    await waitFor(() =>
      expect(
        within(next).getByRole('link', { name: /Kế hoạch hỗ trợ/ }),
      ).toHaveAttribute('href', '/support-plan?review=open'),
    )
    // Said once, on the plan link: the retake leaves the plan as it is.
    expect(within(next).getByText(/Chưa tự đổi/)).toBeInTheDocument()
    expect(screen.queryByText(/Kế hoạch của bạn chưa thay đổi/)).toBeNull()
  })

  it('makes no reassessment Guide before the review, so the Guide can read the self-report', async () => {
    await reachStep3('REASSESSMENT')

    fireEvent.click(screen.getByText('Xem nhìn lại 14 ngày →'))

    expect(await screen.findByText('Nhìn lại 14 ngày qua')).toBeInTheDocument()
    // Guide map v2 uses the review's self-report; the Guide page makes the Guide when the user opens it.
    expect(ensureCurrentSupportGuide).not.toHaveBeenCalled()
  })

  it('holds the step-4 action until Care says whether a plan is in use', async () => {
    let resolve!: (value: never) => void
    vi.mocked(getHomeNextStep).mockReturnValueOnce(
      new Promise((done) => {
        resolve = done as (value: never) => void
      }),
    )
    await reachStep3('REASSESSMENT')
    fireEvent.click(screen.getByText('Xem nhìn lại 14 ngày →'))

    const held = await screen.findByRole('button', {
      name: 'Đang kiểm tra kế hoạch…',
    })
    expect(held).toBeDisabled()
    // No wrong destination can be followed while the state is unknown.
    expect(
      screen.queryByRole('link', {
        name: /Về trang tổng quan|Xem lại kế hoạch/,
      }),
    ).toBeNull()

    expect(
      screen.queryByRole('link', { name: 'Xem phiếu chặng vừa qua' }),
    ).toBeNull()

    resolve({ plan: { supportPlanId: 'plan-1' } } as never)
    expect(
      await screen.findByRole('link', { name: 'Xem lại kế hoạch →' }),
    ).toHaveAttribute('href', '/support-plan?review=open')
    expect(
      screen.getByRole('link', { name: 'Xem phiếu chặng vừa qua' }),
    ).toHaveAttribute('href', '/nhin-lai')
  })

  it('keeps the step-4 action held with a retry when the plan state cannot be read', async () => {
    vi.mocked(getHomeNextStep).mockRejectedValueOnce(new Error('down'))
    await reachStep3('REASSESSMENT')
    fireEvent.click(screen.getByText('Xem nhìn lại 14 ngày →'))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa kiểm tra được kế hoạch của bạn.',
    )
    expect(
      screen.queryByRole('link', {
        name: /Về trang tổng quan|Xem lại kế hoạch/,
      }),
    ).toBeNull()
    vi.mocked(getHomeNextStep).mockResolvedValueOnce({
      plan: { supportPlanId: 'plan-1' },
    } as never)
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(
      await screen.findByRole('link', { name: 'Xem lại kế hoạch →' }),
    ).toHaveAttribute('href', '/support-plan?review=open')
  })

  it('returnTo=plan-review goes straight to the plan review without asking Care', async () => {
    vi.mocked(getHomeNextStep).mockClear()
    await reachStep3('REASSESSMENT', true)
    fireEvent.click(screen.getByText('Xem nhìn lại 14 ngày →'))
    expect(
      await screen.findByRole('link', { name: 'Xem lại kế hoạch →' }),
    ).toHaveAttribute('href', '/support-plan?review=open')
    expect(getHomeNextStep).not.toHaveBeenCalled()
  })

  it('REASSESSMENT links to the plan review when the user has a plan in use', async () => {
    vi.mocked(getHomeNextStep).mockResolvedValueOnce({
      plan: { supportPlanId: 'plan-1' },
    } as never)
    await reachStep3('REASSESSMENT')
    fireEvent.click(screen.getByText('Xem nhìn lại 14 ngày →'))
    expect(
      await screen.findByRole('link', { name: 'Xem lại kế hoạch →' }),
    ).toHaveAttribute('href', '/support-plan?review=open')
  })

  it('INITIAL_CHECK shows a plan-free error when the guide cannot be opened, then retries', async () => {
    vi.mocked(ensureCurrentSupportGuide).mockRejectedValueOnce(
      new Error('guide down'),
    )
    await reachStep3()
    fireEvent.click(screen.getByRole('button', { name: 'Xem gợi ý hỗ trợ' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa mở được gợi ý hỗ trợ. Kết quả sàng lọc của bạn vẫn được lưu. Bạn hãy thử lại.',
    )
    expect(screen.getByRole('alert')).not.toHaveTextContent(/kế hoạch/)
    expect(mockPush).not.toHaveBeenCalled()

    fireEvent.click(
      screen.getByRole('button', { name: 'Thử lại xem gợi ý hỗ trợ' }),
    )
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith('/support-guides/guide-123'),
    )
    expect(ensureCurrentSupportGuide).toHaveBeenCalledTimes(2)
    expect(proposeSupportPlanDraft).not.toHaveBeenCalled()
  })
})

describe('OnboardingAssessmentJourney with Mầm (mam-v3)', () => {
  const ACCOUNT = '00000000-0000-4000-8000-0000000000cc'
  const FOCUS_TITLE = '14 ngày tới, bạn muốn điều gì nhẹ đi?'
  const tier = (supportTier: string) =>
    vi
      .mocked(createInitialCheckEvaluation)
      .mockResolvedValue({ supportTier } as never)
  const moments: string[] = []
  const onMoment = (event: Event) =>
    moments.push((event as CustomEvent<{ kind: string }>).detail.kind)
  const lastSuppress = () => vi.mocked(useMamSuppress).mock.calls.at(-1)

  async function reach(purpose?: 'REASSESSMENT', item9Label = 'Không có gì') {
    // The same walk as reachStep3, with the account the picker and Mầm need.
    render(
      <OnboardingAssessmentJourney purpose={purpose} accountId={ACCOUNT} />,
    )
    if (purpose !== 'REASSESSMENT')
      fireEvent.click(
        await screen.findByText(
          /Lưu thông tin & Bắt đầu bài sàng lọc đầu tiên/i,
        ),
      )
    await screen.findByText('PHQ-9 — Sàng lọc triệu chứng')
    for (let i = 0; i < 9; i++) {
      fireEvent.click(screen.getByText(i < 8 ? 'Vài ngày' : item9Label))
      fireEvent.click(
        screen.getByText(
          i < 8 ? 'Câu tiếp theo →' : 'Lưu PHQ-9 và tiếp tục sang GAD-7 →',
        ),
      )
    }
    await screen.findByText('GAD-7 — Sàng lọc triệu chứng lo âu')
    for (let j = 0; j < 7; j++) {
      fireEvent.click(screen.getByText('Vài ngày'))
      fireEvent.click(
        screen.getByText(
          j < 6
            ? 'Câu tiếp theo →'
            : 'Nộp bài & Xem phân tích ý nghĩa kết quả →',
        ),
      )
    }
    await screen.findByText(/Tâm trạng · PHQ-9/i)
  }

  beforeEach(() => {
    vi.clearAllMocks()
    window.scrollTo = vi.fn()
    moments.length = 0
    window.addEventListener('mam:moment', onMoment)
    return () => window.removeEventListener('mam:moment', onMoment)
  })

  it('says once, when PHQ-9 is saved, that half is done', async () => {
    tier('SELF_GUIDED_SUPPORT')
    await reach()

    expect(moments.filter((kind) => kind === 'screening-half')).toHaveLength(1)
  })

  it('says nothing cheerful when item 9 was answered above "Không có gì"', async () => {
    tier('SELF_GUIDED_SUPPORT')
    await reach(undefined, 'Vài ngày')

    expect(moments).not.toContain('screening-half')
  })

  it('puts the safety pathway on the result when item 9 is above zero', async () => {
    tier('SELF_GUIDED_SUPPORT')
    await reach(undefined, 'Vài ngày')

    expect(
      screen.getByRole('heading', { name: 'Có câu trả lời cần bạn lưu ý' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Xem hỗ trợ trong khu vực đã chọn' }),
    ).toHaveAttribute('href', '/safety-directory?trigger=positive-item-9')
  })

  it('shows no safety block when item 9 is zero', async () => {
    tier('SELF_GUIDED_SUPPORT')
    await reach()

    expect(
      screen.queryByRole('link', { name: 'Xem hỗ trợ trong khu vực đã chọn' }),
    ).toBeNull()
  })

  it('hides Mầm while the crisis panel is open', async () => {
    render(<OnboardingAssessmentJourney accountId={ACCOUNT} />)
    await screen.findByText(/Lưu thông tin & Bắt đầu bài sàng lọc đầu tiên/i)
    expect(lastSuppress()).toEqual([false, 'hide'])

    fireEvent.click(screen.getByRole('button', { name: /Hỗ trợ an toàn/ }))

    expect(lastSuppress()).toEqual([true, 'hide'])
  })

  it('SELF_GUIDED: keeps Mầm and asks for the 14-day goal under the result, before the one primary action', async () => {
    tier('SELF_GUIDED_SUPPORT')
    await reach()

    expect(lastSuppress()).toEqual([false, 'hide'])
    expect(
      screen.getByRole('heading', { level: 3, name: FOCUS_TITLE }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Xem gợi ý hỗ trợ' }),
    ).toBeInTheDocument()
    expect(moments).not.toContain('result-professional')
  })

  it('PROFESSIONAL: Mầm points to the specialist in place, the goal picker is offered, nothing celebrates', async () => {
    tier('PROFESSIONAL_SUPPORT_RECOMMENDED')
    await reach()

    expect(lastSuppress()).toEqual([false, 'hide'])
    expect(moments).toContain('result-professional')
    expect(
      screen.getByRole('heading', { level: 3, name: FOCUS_TITLE }),
    ).toBeInTheDocument()
  })

  it('SAFETY: Mầm is hidden, no goal is asked and no moment is sent', async () => {
    tier('SAFETY_FOLLOW_UP_RECOMMENDED')
    await reach()

    expect(lastSuppress()).toEqual([true, 'hide'])
    expect(screen.queryByRole('heading', { name: FOCUS_TITLE })).toBeNull()
    expect(moments).not.toContain('result-professional')
  })

  it('an unknown tier (the evaluation failed) hides Mầm as well and asks nothing', async () => {
    vi.mocked(createInitialCheckEvaluation).mockRejectedValue(new Error('down'))
    await reach()

    expect(lastSuppress()).toEqual([true, 'hide'])
    expect(screen.queryByRole('heading', { name: FOCUS_TITLE })).toBeNull()
  })

  it('a reassessment never asks for the goal again', async () => {
    tier('SELF_GUIDED_SUPPORT')
    await reach('REASSESSMENT')

    expect(screen.queryByRole('heading', { name: FOCUS_TITLE })).toBeNull()
  })

  it('"Để sau" removes the picker and gives focus to the one primary action', async () => {
    tier('SELF_GUIDED_SUPPORT')
    await reach()

    fireEvent.click(screen.getByRole('button', { name: 'Để sau' }))

    expect(screen.queryByRole('heading', { name: FOCUS_TITLE })).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Xem gợi ý hỗ trợ' }),
    ).toHaveFocus()
  })

  it('saving the goal shows Mầm line and keeps the primary action', async () => {
    tier('SELF_GUIDED_SUPPORT')
    await reach()

    fireEvent.click(screen.getByRole('radio', { name: 'Giấc ngủ' }))
    fireEvent.click(screen.getByRole('button', { name: 'Chọn điều này' }))

    expect(
      await screen.findByText('Ok, 14 ngày tới mình để ý giấc ngủ nhé.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Xem gợi ý hỗ trợ' }),
    ).toBeInTheDocument()
  })
})

describe('OnboardingAssessmentJourney river step', () => {
  const lastBoat = () => boatMam.props.at(-1)

  async function startScreening() {
    render(<OnboardingAssessmentJourney purpose="REASSESSMENT" />)
    await screen.findByText('PHQ-9 — Sàng lọc triệu chứng')
  }

  const answerAndAdvance = (label: string, last = false) => {
    fireEvent.click(screen.getByText(label))
    if (!last) fireEvent.click(screen.getByText('Câu tiếp theo →'))
  }

  beforeEach(() => {
    vi.clearAllMocks()
    window.scrollTo = vi.fn()
    boatMam.props.length = 0
  })

  it('shows the river map, the two part cards with their progress bar and the question', async () => {
    await startScreening()

    expect(screen.getByText('Phần 1 · Tâm trạng · Câu 1/9')).toBeInTheDocument()
    expect(screen.getByText('PHQ-9 · 9 câu')).toBeInTheDocument()
    expect(screen.getByText('GAD-7 · 7 câu')).toBeInTheDocument()
    const bar = screen.getByRole('progressbar', {
      name: 'Tiến độ bài sàng lọc',
    })
    expect(bar).toHaveAttribute('aria-valuenow', '1')
    expect(bar).toHaveAttribute('aria-valuemax', '9')
    expect(bar).toHaveAttribute('aria-valuetext', 'Câu 1 trên 9')
    // Only the active part is a progress bar.
    expect(screen.getAllByRole('progressbar')).toHaveLength(1)
    expect(document.querySelectorAll('.sr-st')).toHaveLength(16)
    expect(screen.queryByText(/Đang thực hiện: Bài/)).toBeNull()
    expect(
      screen.getByRole('radio', { name: 'Vài ngày 1–7 ngày' }),
    ).toBeInTheDocument()
    expect(vi.mocked(useMamSuppress).mock.calls.at(-1)).toEqual([true, 'hide'])
  })

  it('nods when an option is picked, whatever the value', async () => {
    await startScreening()
    expect(lastBoat()?.behavior).toBe('idle')

    fireEvent.click(screen.getByText('Gần như mỗi ngày'))

    expect(lastBoat()?.oneShot?.kind).toBe('nod')
    expect(lastBoat()?.behavior).toBe('idle')
  })

  it('stays calm (gentle) for the rest of the screening once item 9 is above zero', async () => {
    await startScreening()
    for (let i = 0; i < 8; i++) answerAndAdvance('Không có gì')
    expect(lastBoat()?.behavior).toBe('idle')

    // One gesture reaches label and radio and counts once, so a second pick needs a moment.
    await new Promise((resolve) => setTimeout(resolve, 100))
    answerAndAdvance('Vài ngày', true)

    expect(lastBoat()?.behavior).toBe('gentle')
    expect(lastBoat()?.oneShot?.kind).toBe('nod')

    // The calm lasts while that answer stands and ends if it goes back to zero.
    await new Promise((resolve) => setTimeout(resolve, 100))
    fireEvent.click(screen.getByText('Không có gì'))
    expect(lastBoat()?.behavior).toBe('idle')
  })
})

describe('OnboardingAssessmentJourney river crossing and resume', () => {
  const lastBoat = () => boatMam.props.at(-1)
  const consented = () =>
    vi.mocked(getCurrentConsents).mockResolvedValue({
      decisions: [{ policyVersion: 'privacy-capstone-v3', granted: true }],
    } as unknown as Awaited<ReturnType<typeof getCurrentConsents>>)
  const phq9Saved = (totalScore: number, safetyStatus: string) =>
    ({
      phase: 'GAD7',
      phq9: { result: { totalScore, safetyStatus } },
    }) as never

  async function answerPhq9(item9Label = 'Không có gì') {
    for (let i = 0; i < 9; i++) {
      fireEvent.click(screen.getByText(i < 8 ? 'Vài ngày' : item9Label))
      fireEvent.click(
        screen.getByText(
          i < 8 ? 'Câu tiếp theo →' : 'Lưu PHQ-9 và tiếp tục sang GAD-7 →',
        ),
      )
    }
  }

  beforeEach(() => {
    vi.clearAllMocks()
    window.scrollTo = vi.fn()
    boatMam.props.length = 0
    vi.mocked(getCurrentConsents).mockResolvedValue({
      decisions: [],
    } as never)
    vi.mocked(getInitialCheckState).mockResolvedValue({
      phase: 'PHQ9',
    } as never)
  })

  it('opens GAD-7 at once when motion is reduced, with focus on the question', async () => {
    render(<OnboardingAssessmentJourney purpose="REASSESSMENT" />)
    await screen.findByText('PHQ-9 — Sàng lọc triệu chứng')
    await answerPhq9()

    const prompt = await screen.findByRole('heading', {
      name: GAD7_QUESTIONS[0].prompt,
    })
    expect(screen.queryByText('Xong phần 1 · Tâm trạng')).toBeNull()
    expect(prompt).toHaveFocus()
    expect(screen.getByText('Phần 2 · Lo âu · Câu 1/7')).toBeInTheDocument()
    expect(document.querySelector('[data-part="1"]')).toHaveClass('done')
    expect(document.querySelector('[data-part="2"]')).toHaveClass('active')
  })

  describe('with motion on', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      window.matchMedia = vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })
    })
    afterEach(() => {
      vi.useRealTimers()
      // @ts-expect-error jsdom has no matchMedia: restore that
      delete window.matchMedia
    })
    const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

    it('shows the part change while Mầm crosses, then GAD-7 item 1 with focus on its question', async () => {
      render(<OnboardingAssessmentJourney purpose="REASSESSMENT" />)
      await advance(50)
      expect(screen.getByText('PHQ-9 — Sàng lọc triệu chứng')).toBeTruthy()
      await answerPhq9()
      // The question card leaves first, then the panel comes in.
      await advance(600)

      expect(screen.getByText('Xong phần 1 · Tâm trạng')).toBeInTheDocument()
      expect(screen.getByText('Bạn đã trả lời đủ 9 câu.')).toBeInTheDocument()
      expect(document.querySelector('.sr-change')).toHaveTextContent(
        'Phần 2 · Lo âu7 câu về cảm giác lo lắng',
      )
      expect(screen.queryByText('Câu tiếp theo →')).toBeNull()
      expect(screen.queryByText(GAD7_QUESTIONS[0].prompt)).toBeNull()
      expect(document.querySelector('[data-part="1"]')).toHaveClass('done')

      await advance(1000)
      expect(screen.getByText('Xong phần 1 · Tâm trạng')).toBeInTheDocument()

      await advance(9000)
      const prompt = screen.getByRole('heading', {
        name: GAD7_QUESTIONS[0].prompt,
      })
      expect(screen.queryByText('Xong phần 1 · Tâm trạng')).toBeNull()
      expect(prompt).toHaveFocus()
      expect(screen.getByText('Phần 2 · Lo âu · Câu 1/7')).toBeInTheDocument()
    })

    it('shows no cheer while item 9 stands above zero, even across the bridge', async () => {
      render(<OnboardingAssessmentJourney purpose="REASSESSMENT" />)
      await advance(50)
      await answerPhq9('Vài ngày')
      await advance(10000)

      expect(screen.queryByText(/Xong phần 1 rồi/)).toBeNull()
      expect(document.querySelector('.sr-bubble')).toHaveAttribute(
        'data-show',
        'false',
      )
      expect(lastBoat()?.behavior).toBe('gentle')
    })
  })

  it('resumes at GAD-7 item 1 when Care already holds the PHQ-9', async () => {
    consented()
    vi.mocked(getInitialCheckState).mockResolvedValue(
      phq9Saved(9, 'POSITIVE_SAFETY_SCREEN'),
    )
    render(<OnboardingAssessmentJourney />)

    expect(
      await screen.findByText('GAD-7 — Sàng lọc triệu chứng lo âu'),
    ).toBeInTheDocument()
    expect(getInitialCheckState).toHaveBeenCalledWith('INITIAL_CHECK')
    expect(screen.getByText('Phần 2 · Lo âu · Câu 1/7')).toBeInTheDocument()
    expect(document.querySelector('[data-part="1"]')).toHaveClass('done')
    expect(document.querySelectorAll('.sr-st.done')).toHaveLength(9)
    // Care keeps the score, not the answers: there is nothing to go back to.
    expect(screen.getByText('← Câu trước')).toBeDisabled()
    // The saved item-9 safety status keeps Mầm calm.
    expect(lastBoat()?.behavior).toBe('gentle')
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('finishes a resumed screening with the PHQ-9 score and safety path from Care', async () => {
    consented()
    vi.mocked(getInitialCheckState).mockResolvedValue(
      phq9Saved(9, 'POSITIVE_SAFETY_SCREEN'),
    )
    render(<OnboardingAssessmentJourney />)
    await screen.findByText('GAD-7 — Sàng lọc triệu chứng lo âu')
    for (let j = 0; j < 7; j++) {
      fireEvent.click(screen.getByText('Không bao giờ'))
      fireEvent.click(
        screen.getByText(
          j < 6
            ? 'Câu tiếp theo →'
            : 'Nộp bài & Xem phân tích ý nghĩa kết quả →',
        ),
      )
    }

    expect(await screen.findByText(/^9\/27 điểm/)).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Có câu trả lời cần bạn lưu ý' }),
    ).toBeInTheDocument()
  })

  it('after a GAD-7-only claim, asks PHQ-9 only and finishes the episode without redoing GAD-7', async () => {
    consented()
    vi.mocked(getInitialCheckState).mockResolvedValue({
      phase: 'PHQ9',
      gad7: { result: { totalScore: 5 } },
    } as never)
    render(<OnboardingAssessmentJourney />)
    await screen.findByText('PHQ-9 — Sàng lọc triệu chứng')
    expect(document.querySelectorAll('.sr-st.done')).toHaveLength(7)
    for (let i = 0; i < 9; i++) {
      fireEvent.click(screen.getByText(i < 8 ? 'Vài ngày' : 'Không có gì'))
      fireEvent.click(
        screen.getByText(
          i < 8
            ? 'Câu tiếp theo →'
            : 'Nộp bài & Xem phân tích ý nghĩa kết quả →',
        ),
      )
    }

    expect(await screen.findByText(/^5\/21 điểm/)).toBeInTheDocument()
    expect(
      vi.mocked(submitInitialCheckAssessment).mock.calls.map(([code]) => code),
    ).toEqual(['PHQ9'])
    expect(createInitialCheckEvaluation).toHaveBeenCalledWith('INITIAL_CHECK')
    expect(
      screen.queryByText('GAD-7 — Sàng lọc triệu chứng lo âu'),
    ).not.toBeInTheDocument()
  })

  it('starts at PHQ-9 item 1 when Care holds nothing, and when it cannot be read', async () => {
    consented()
    const { unmount } = render(<OnboardingAssessmentJourney />)
    expect(
      await screen.findByText('PHQ-9 — Sàng lọc triệu chứng'),
    ).toBeInTheDocument()
    expect(screen.getByText('Phần 1 · Tâm trạng · Câu 1/9')).toBeInTheDocument()
    unmount()

    vi.mocked(getInitialCheckState).mockRejectedValue(new Error('down'))
    render(<OnboardingAssessmentJourney />)
    expect(
      await screen.findByText('PHQ-9 — Sàng lọc triệu chứng'),
    ).toBeInTheDocument()
  })

  it('a reassessment resumes through the same state with its own purpose', async () => {
    vi.mocked(getInitialCheckState).mockResolvedValue(
      phq9Saved(4, 'NEGATIVE_SAFETY_SCREEN'),
    )
    render(<OnboardingAssessmentJourney purpose="REASSESSMENT" />)

    expect(
      await screen.findByText('GAD-7 — Sàng lọc triệu chứng lo âu'),
    ).toBeInTheDocument()
    expect(getInitialCheckState).toHaveBeenCalledWith('REASSESSMENT')
    expect(lastBoat()?.behavior).toBe('idle')
  })

  it('asks before leaving only while the current questionnaire has unsaved answers', async () => {
    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    render(<OnboardingAssessmentJourney purpose="REASSESSMENT" />)
    await screen.findByText('PHQ-9 — Sàng lọc triệu chứng')
    expect(leave()).toBe(false)

    fireEvent.click(screen.getByText('Vài ngày'))
    expect(leave()).toBe(true)

    // PHQ-9 saved and GAD-7 not started: nothing is waiting to be saved.
    fireEvent.click(screen.getByText('Câu tiếp theo →'))
    for (let i = 1; i < 9; i++) {
      fireEvent.click(screen.getByText('Vài ngày'))
      fireEvent.click(
        screen.getByText(
          i < 8 ? 'Câu tiếp theo →' : 'Lưu PHQ-9 và tiếp tục sang GAD-7 →',
        ),
      )
    }
    await screen.findByText('GAD-7 — Sàng lọc triệu chứng lo âu')
    expect(leave()).toBe(false)
    fireEvent.click(screen.getByText('Vài ngày'))
    expect(leave()).toBe(true)
  })
})
