import { http, HttpResponse } from 'msw'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { mockServer } from '@/tests/mocks/server'

import { hasPendingAnonymousClaim } from '@/features/assessment/api/anonymous-claim'

import AnonymousScreening from './AnonymousScreening'

// The river canvas needs a real browser; the host only passes where the boat sits.
vi.mock(
  '@/features/initial-check/components/screening-river/ScreeningRiverStage',
  () => ({
    ScreeningRiverStage: (props: {
      stepIndex: number
      answered: number[]
      startAtDock: boolean
      part?: string
    }) => (
      <div
        data-testid="river"
        data-step={props.stepIndex}
        data-answered={props.answered.join(',')}
        data-dock={String(props.startAtDock)}
        data-part={props.part ?? 'BOTH'}
      />
    ),
  }),
)

const bands = [
  { screeningLevel: 'MINIMAL', minimumScore: 0, maximumScore: 4 },
  { screeningLevel: 'MILD', minimumScore: 5, maximumScore: 9 },
]
const questionnaire = (instrument: 'PHQ9' | 'GAD7') => ({
  definitionId: `10000000-0000-4000-8000-00000000000${instrument === 'PHQ9' ? 1 : 2}`,
  instrument,
  version: 'v1',
  locale: 'vi-VN',
  title: `${instrument} — Sàng lọc`,
  referencePeriodDays: 14,
  scoringVersion: 'v1',
  responseOptions: [
    { value: 0, label: 'Không có gì' },
    { value: 1, label: 'Vài ngày' },
  ],
  questions: [
    {
      questionId: '10000000-0000-4000-8000-000000000009',
      itemNumber: 1,
      prompt: 'Câu hỏi từ Care',
    },
  ],
  scoreBands: bands,
})
const assessment = (instrument: 'PHQ9' | 'GAD7') => ({
  assessmentId: `20000000-0000-4000-8000-00000000000${instrument === 'PHQ9' ? 1 : 2}`,
  questionnaireDefinitionId: questionnaire(instrument).definitionId,
  instrument,
  questionnaireVersion: 'v1',
  privacyPolicyVersion: 'privacy-capstone-v3',
  submittedAt: '2026-09-01T00:00:00Z',
  voidedAt: null,
  expiresAt: '2099-01-01T00:30:00Z',
  result: {
    totalScore: 1,
    screeningLevel: 'MINIMAL',
    scoringVersion: 'v1',
    safetyStatus:
      instrument === 'PHQ9' ? 'NEGATIVE_SAFETY_SCREEN' : 'NOT_APPLICABLE',
    safetyPolicyVersion: null,
    disclaimerCode: 'SCREENING_NOT_DIAGNOSIS',
  },
})

const combinedMeaning = (priority: 'SELF_GUIDED' | 'PROFESSIONAL_SUPPORT') => ({
  sourcePolicyVersion: 'mb-support-routing-capstone-v1',
  presentationPolicyVersion: 'mb-combined-screening-meaning-v1',
  contentVersion: 'mb-combined-screening-meaning-vi-vn-v1-draft.3',
  referencePeriodDays: 14,
  evidence: (['PHQ9', 'GAD7'] as const).map((instrument) => ({
    assessmentId: assessment(instrument).assessmentId,
    instrument,
    questionnaireVersion: 'v1',
    scoringVersion: 'v1',
    totalScore: 1,
    screeningLevel: 'MINIMAL',
    safetyStatus:
      instrument === 'PHQ9' ? 'NEGATIVE_SAFETY_SCREEN' : 'NOT_APPLICABLE',
  })),
  supportTier:
    priority === 'SELF_GUIDED'
      ? 'SELF_GUIDED_SUPPORT'
      : 'PROFESSIONAL_SUPPORT_RECOMMENDED',
  baseMeaning: {
    code: 'PHQ9_MINIMAL_GAD7_MINIMAL',
    text: 'Ý nghĩa chung do Care trả về',
    rationale: 'Căn cứ vào hai kết quả.',
    supportTier:
      priority === 'SELF_GUIDED'
        ? 'SELF_GUIDED_SUPPORT'
        : 'PROFESSIONAL_SUPPORT_RECOMMENDED',
  },
  presentationPriority: priority,
  nextStep: {
    code: 'NEXT_STEP',
    contentVersion: 'v1',
    text: 'Bước tiếp theo từ Care.',
    boundary: 'Bạn chủ động quyết định.',
  },
  safetyGuidance: null,
  disclaimerCode: 'SCREENING_NOT_DIAGNOSIS',
  disclaimer:
    'Đây là kết quả sàng lọc triệu chứng, không phải chẩn đoán y khoa. MentalBridge không cung cấp dịch vụ ứng cứu khẩn cấp, không giám sát con người 24/7 và không tự động liên hệ bên thứ ba.',
})

function mockCombined(
  requests: URL[],
  respond: () => Response = () =>
    HttpResponse.json(combinedMeaning('SELF_GUIDED')),
) {
  mockServer.use(
    http.get(
      'http://localhost/api/care/anonymous-assessments/combined-meaning',
      ({ request }) => {
        requests.push(new URL(request.url))
        return respond()
      },
    ),
  )
}

function mockCare(submitted: string[]) {
  mockServer.use(
    http.delete('http://localhost/api/care/anonymous-session', () =>
      HttpResponse.json({}, { status: 200 }),
    ),
    http.get('http://localhost/api/care/anonymous-assessments/current', () =>
      HttpResponse.json(
        {
          type: 'about:blank',
          title: 'x',
          status: 401,
          code: 'ANONYMOUS_SESSION_REQUIRED',
        },
        {
          status: 401,
          headers: { 'Content-Type': 'application/problem+json' },
        },
      ),
    ),
    http.get(
      'http://localhost/api/care/questionnaires/:instrument',
      ({ params }) =>
        HttpResponse.json(
          questionnaire(params.instrument === 'gad7' ? 'GAD7' : 'PHQ9'),
        ),
    ),
    http.get('http://localhost/api/care/privacy-disclosure', () =>
      HttpResponse.json({
        consentType: 'PRIVACY_POLICY',
        version: 'privacy-capstone-v3',
        locale: 'vi-VN',
        title: 'Thông báo',
        content: 'Nội dung.',
        capstoneOnly: true,
      }),
    ),
    http.post('http://localhost/api/care/anonymous-session', () =>
      HttpResponse.json({ expiresAt: '2099-01-01T00:30:00Z' }, { status: 201 }),
    ),
    http.post(
      'http://localhost/api/care/anonymous-assessments/current',
      async ({ request }) => {
        const body = (await request.json()) as {
          questionnaireDefinitionId: string
        }
        const instrument = body.questionnaireDefinitionId.endsWith('2')
          ? 'GAD7'
          : 'PHQ9'
        submitted.push(instrument)
        return HttpResponse.json(assessment(instrument), { status: 201 })
      },
    ),
  )
}

async function answerAndSubmit(button: RegExp) {
  await userEvent.click(
    await screen.findByRole('radio', { name: 'Vài ngày 1–7 ngày' }),
  )
  await userEvent.click(screen.getByRole('checkbox', { name: /tôi đồng ý/i }))
  await userEvent.click(screen.getByRole('button', { name: button }))
}

describe('AnonymousScreening', () => {
  beforeEach(() => window.localStorage.clear())

  it('takes both tests in turn and shows the two results together', async () => {
    const submitted: string[] = []
    const combinedRequests: URL[] = []
    mockCare(submitted)
    mockCombined(combinedRequests)
    render(<AnonymousScreening />)

    expect(screen.getByRole('radio', { name: /Cả hai bài/ })).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }))

    await answerAndSubmit(/Sang bài tiếp theo/)
    await screen.findByRole('heading', { name: 'GAD7 — Sàng lọc' })
    await answerAndSubmit(/Xem kết quả/)

    await screen.findByRole('heading', { name: 'Ý nghĩa chung do Care trả về' })
    expect(submitted).toEqual(['PHQ9', 'GAD7'])
    expect(combinedRequests).toHaveLength(1)
    expect(combinedRequests[0].searchParams.get('phq9AssessmentId')).toBe(
      assessment('PHQ9').assessmentId,
    )
    expect(combinedRequests[0].searchParams.get('gad7AssessmentId')).toBe(
      assessment('GAD7').assessmentId,
    )
    expect(
      screen.getByRole('heading', { name: 'Dấu hiệu trầm cảm' }),
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'Dấu hiệu lo âu' }),
    ).toBeVisible()
    expect(
      screen.queryByRole('button', { name: /Làm thêm bài/ }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Tôi cần hỗ trợ ngay' }),
    ).toHaveAttribute('href', '/safety-directory')
    // Nothing here needs an account silently, and nothing claims the result was saved.
    expect(screen.queryByText(/Đã lưu/)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /lịch sử sàng lọc/ }),
    ).not.toBeInTheDocument()
    // One next step: the save action is primary and only a tap on it records the intent to claim.
    expect(
      screen.getByRole('heading', { name: 'Bước tiếp theo' }),
    ).toBeVisible()
    expect(hasPendingAnonymousClaim()).toBe(false)
    const save = screen.getByRole('link', {
      name: 'Tạo tài khoản để lưu kết quả',
    })
    expect(save).toHaveAttribute('href', '/register')
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
      'href',
      '/login',
    )
    save.addEventListener('click', (event) => event.preventDefault())
    await userEvent.click(save)
    expect(hasPendingAnonymousClaim()).toBe(true)
  })

  it('shows plain-word choices with the recommended pair first and "Bài 1/2" in the flow', async () => {
    mockCare([])
    mockCombined([])
    render(<AnonymousScreening />)

    const radios = screen.getAllByRole('radio')
    expect(radios.map((radio) => radio.closest('label')?.textContent)).toEqual([
      expect.stringContaining('Cả hai bài (nên chọn)'),
      expect.stringContaining('Tâm trạng'),
      expect.stringContaining('Lo âu'),
    ])
    expect(screen.getAllByRole('button', { name: 'Bắt đầu' })).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }))
    expect(await screen.findByText('Bài 1/2')).toBeVisible()
  })

  it('tells the user to sign in before the specialist step of a professional-support meaning', async () => {
    const submitted: string[] = []
    mockCare(submitted)
    mockCombined([], () =>
      HttpResponse.json(combinedMeaning('PROFESSIONAL_SUPPORT')),
    )
    render(<AnonymousScreening />)

    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }))
    await answerAndSubmit(/Sang bài tiếp theo/)
    await screen.findByRole('heading', { name: 'GAD7 — Sàng lọc' })
    await answerAndSubmit(/Xem kết quả/)

    expect(
      await screen.findByRole('link', { name: /Đăng nhập để xem chuyên gia/ }),
    ).toHaveAttribute('href', '/specialists')
  })

  it('keeps the two separate results and says so when the combined meaning is unavailable', async () => {
    const submitted: string[] = []
    mockCare(submitted)
    mockCombined([], () =>
      HttpResponse.json(
        {
          type: 'about:blank',
          title: 'x',
          status: 503,
          code: 'COMBINED_SCREENING_MEANING_UNAVAILABLE',
        },
        {
          status: 503,
          headers: { 'Content-Type': 'application/problem+json' },
        },
      ),
    )
    render(<AnonymousScreening />)

    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }))
    await answerAndSubmit(/Sang bài tiếp theo/)
    await screen.findByRole('heading', { name: 'GAD7 — Sàng lọc' })
    await answerAndSubmit(/Xem kết quả/)

    expect(
      await screen.findByText(/Ý nghĩa chung của hai bài chưa hiển thị được/),
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'Kết quả hai bài sàng lọc của bạn' }),
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'Dấu hiệu trầm cảm' }),
    ).toBeVisible()
  })

  it('puts the river boat at the chosen instrument and keeps the finished part answered', async () => {
    mockCare([])
    mockCombined([])
    render(<AnonymousScreening />)

    await userEvent.click(screen.getByRole('radio', { name: /^Lo âu/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }))
    const river = await screen.findByTestId('river')
    expect(river).toHaveAttribute('data-step', '9')
    expect(river).toHaveAttribute('data-dock', 'true')
    expect(screen.queryByText(/^Bài \d\/\d$/)).not.toBeInTheDocument()
  })

  it('offers the other test after a single one and keeps the first result', async () => {
    const submitted: string[] = []
    const combinedRequests: URL[] = []
    mockCare(submitted)
    mockCombined(combinedRequests)
    render(<AnonymousScreening />)

    await userEvent.click(screen.getByRole('radio', { name: /^Tâm trạng/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }))
    // PHQ-9 alone: the river frames only its own reach (station count: river-map.test.ts).
    await screen.findByRole('radio', { name: 'Vài ngày 1–7 ngày' })
    expect(screen.getByTestId('river')).toHaveAttribute('data-part', 'PHQ9')
    await answerAndSubmit(/Xem kết quả/)

    await screen.findByRole('heading', { name: 'Kết quả bài PHQ-9 của bạn' })
    expect(combinedRequests).toHaveLength(0)
    await userEvent.click(
      screen.getByRole('button', { name: /Làm thêm bài GAD-7/ }),
    )
    await screen.findByRole('radio', { name: 'Vài ngày 1–7 ngày' })
    expect(screen.getByTestId('river')).toHaveAttribute('data-part', 'BOTH')
    await answerAndSubmit(/Xem kết quả/)

    await screen.findByRole('heading', { name: 'Ý nghĩa chung do Care trả về' })
    expect(submitted).toEqual(['PHQ9', 'GAD7'])
    expect(combinedRequests).toHaveLength(1)
  })
})
