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

function mockCare(submitted: string[], sessions: string[] = []) {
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
    http.post('http://localhost/api/care/anonymous-session', () => {
      sessions.push('created')
      return HttpResponse.json(
        { expiresAt: '2099-01-01T00:30:00Z' },
        { status: 201 },
      )
    }),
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
  await userEvent.click(screen.getByRole('button', { name: button }))
}

describe('AnonymousScreening', () => {
  beforeEach(() => window.localStorage.clear())

  it('takes both tests in turn and shows the two results together', async () => {
    const submitted: string[] = []
    const sessions: string[] = []
    const combinedRequests: URL[] = []
    mockCare(submitted, sessions)
    mockCombined(combinedRequests)
    render(<AnonymousScreening />)

    expect(screen.getByRole('radio', { name: /Cả hai bài/ })).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }))

    await answerAndSubmit(/Sang bài tiếp theo/)
    await screen.findByRole('heading', { name: 'GAD7 — Sàng lọc' })
    await answerAndSubmit(/Xem kết quả/)

    await screen.findByRole('heading', {
      name: 'Kết quả hai bài sàng lọc của bạn',
    })
    expect(submitted).toEqual(['PHQ9', 'GAD7'])
    // One Care session holds both questionnaires, so saving later keeps both.
    expect(sessions).toHaveLength(1)
    // Anonymous: score and level only; the combined meaning comes with a saved result.
    expect(combinedRequests).toHaveLength(0)
    expect(
      screen.getByRole('heading', { name: '1/27 điểm · Mức tối thiểu' }),
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { name: '1/21 điểm · Mức tối thiểu' }),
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
    expect(
      window.localStorage.getItem('mentalbridge.anonymous-claim'),
    ).toBeNull()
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
    // Bound to the new account's e-mail only at registration; the login link never records the intent.
    expect(
      window.localStorage.getItem('mentalbridge.anonymous-claim'),
    ).not.toBeNull()
    expect(hasPendingAnonymousClaim()).toBe(false)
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

  it('says so and stays on the choice when the run cannot start', async () => {
    mockCare([])
    mockServer.use(
      http.post('http://localhost/api/care/anonymous-session', () =>
        HttpResponse.json(
          {
            type: 'about:blank',
            title: 'x',
            status: 503,
            code: 'CARE_UNAVAILABLE',
          },
          {
            status: 503,
            headers: { 'Content-Type': 'application/problem+json' },
          },
        ),
      ),
    )
    render(<AnonymousScreening />)

    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }))
    expect(await screen.findByRole('alert')).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'Bạn muốn làm bài nào?' }),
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
    const sessions: string[] = []
    const combinedRequests: URL[] = []
    mockCare(submitted, sessions)
    mockCombined(combinedRequests)
    render(<AnonymousScreening />)

    await userEvent.click(screen.getByRole('radio', { name: /^Tâm trạng/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }))
    // PHQ-9 alone: the whole river stays, with only its own stations (river-map.test.ts).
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

    await screen.findByRole('heading', {
      name: 'Kết quả hai bài sàng lọc của bạn',
    })
    expect(submitted).toEqual(['PHQ9', 'GAD7'])
    expect(sessions).toHaveLength(1)
    expect(combinedRequests).toHaveLength(0)
  })
})
