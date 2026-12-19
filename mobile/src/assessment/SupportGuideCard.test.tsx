import { fireEvent, render, screen } from '@testing-library/react-native'

import type { AssessmentApi } from './assessment-api'
import type { SupportGuide } from './assessment-contract'
import type { CombinedScreeningMeaning } from './combined-meaning-contract'
import { GuidePanel } from './AssessmentJourneyScreen'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: (path: unknown) => mockPush(path) },
}))

const phq9Id = '20000000-0000-4000-8000-000000000001'
const gad7Id = '20000000-0000-4000-8000-000000000002'
const resourceId = '60000000-0000-4000-8000-000000000001'
const guide = {
  supportGuideId: '30000000-0000-4000-8000-000000000001',
  supportEvaluationId: '40000000-0000-4000-8000-000000000001',
  generatedAt: '2026-10-06T08:05:00.000Z',
  explanation: { code: 'SELF', text: 'Giải thích đã lưu của gợi ý.' },
  safety: { status: 'NEGATIVE_SAFETY_SCREEN', guidance: 'An toàn.' },
  resourceResolution: { status: 'PARTIAL' },
  resources: [
    {
      resourceId,
      contentVersion: '1',
      domain: 'ANXIETY_SYMPTOMS',
      category: 'BREATHING',
      title: 'Thở chậm 4-6',
      summary: 'Một bài thở ngắn.',
    },
  ],
  provenance: {
    assessmentResults: [
      { assessmentId: phq9Id, instrument: 'PHQ9', screeningLevel: 'MILD' },
      { assessmentId: gad7Id, instrument: 'GAD7', screeningLevel: 'MINIMAL' },
    ],
  },
} as unknown as SupportGuide
const meaning = {
  presentationPriority: 'SELF_GUIDED',
  baseMeaning: {
    text: 'Bạn đang ở mức nhẹ.',
    rationale: 'Căn cứ vào hai kết quả đã lưu.',
  },
  evidence: [
    {
      assessmentId: phq9Id,
      instrument: 'PHQ9',
      totalScore: 7,
      screeningLevel: 'MILD',
    },
    {
      assessmentId: gad7Id,
      instrument: 'GAD7',
      totalScore: 2,
      screeningLevel: 'MINIMAL',
    },
  ],
} as unknown as CombinedScreeningMeaning

const apiWith = (getGuideMeaning: jest.Mock) =>
  ({ getGuideMeaning }) as unknown as AssessmentApi

describe('support guide card', () => {
  beforeEach(() => mockPush.mockClear())

  it('shows the meaning, level chips, resources, scores and the saved explanation', async () => {
    const getGuideMeaning = jest.fn().mockResolvedValue(meaning)
    await render(<GuidePanel api={apiWith(getGuideMeaning)} guide={guide} />)

    expect(await screen.findByText('Bạn đang ở mức nhẹ.')).toBeOnTheScreen()
    expect(screen.getByText('Căn cứ vào hai kết quả đã lưu.')).toBeOnTheScreen()
    expect(screen.getByText('Tâm trạng · Mức nhẹ')).toBeOnTheScreen()
    expect(screen.getByText('Lo âu · Mức tối thiểu')).toBeOnTheScreen()
    expect(screen.getByText('Việc bạn có thể thử')).toBeOnTheScreen()
    expect(screen.getByText('Xem bài tập')).toBeOnTheScreen()
    expect(screen.getByText(/Một số bài tập chưa sẵn sàng/)).toBeOnTheScreen()
    expect(screen.getByText('7/27')).toBeOnTheScreen()
    expect(screen.getByText('2/21')).toBeOnTheScreen()
    expect(
      screen.queryByText('Giải thích đã lưu của gợi ý.'),
    ).not.toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Về gợi ý này' }))
    expect(screen.getByText('Giải thích đã lưu của gợi ý.')).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Xem bài tập: Thở chậm 4-6' }),
    )
    expect(mockPush).toHaveBeenCalledWith(`./resources/${resourceId}`)
  })

  it('falls back to the saved explanation and offers a retry when the meaning fails to load', async () => {
    const getGuideMeaning = jest
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(null)
    await render(
      <GuidePanel api={apiWith(getGuideMeaning)} guide={guide} historical />,
    )

    expect(
      await screen.findByText(/Chưa tải được ý nghĩa của gợi ý này/),
    ).toBeOnTheScreen()
    expect(screen.getByText('Giải thích đã lưu của gợi ý.')).toBeOnTheScreen()
    expect(screen.getByText(/được lưu ngày 06\/10\/2026/)).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }))
    expect(
      await screen.findByText('Gợi ý hỗ trợ đã lưu cho lần sàng lọc này'),
    ).toBeOnTheScreen()
    expect(
      screen.queryByText(/Chưa tải được ý nghĩa của gợi ý này/),
    ).not.toBeOnTheScreen()
    expect(getGuideMeaning).toHaveBeenCalledTimes(2)
  })

  it('points the professional tier to the specialists with the nothing-booked note', async () => {
    const professional = {
      ...meaning,
      presentationPriority: 'PROFESSIONAL_SUPPORT',
    } as unknown as CombinedScreeningMeaning
    await render(
      <GuidePanel
        api={apiWith(jest.fn().mockResolvedValue(professional))}
        guide={guide}
      />,
    )

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Tìm chuyên gia phù hợp' }),
    )
    expect(mockPush).toHaveBeenCalledWith({
      pathname: './specialists',
      params: { supportEvaluationId: guide.supportEvaluationId },
    })
    expect(
      screen.getByText('Trong lúc chờ trao đổi với chuyên gia'),
    ).toBeOnTheScreen()
    expect(screen.getByText(/Chưa có lịch hẹn nào được đặt/)).toBeOnTheScreen()
  })
})
