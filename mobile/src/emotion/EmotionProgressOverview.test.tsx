import { fireEvent, render, screen } from '@testing-library/react-native'
import type { EmotionCheckIn, EmotionCheckInProgress } from './emotion-contract'
import {
  emotionChartDays,
  EmotionProgressOverview,
} from './EmotionProgressOverview'

const record: EmotionCheckIn = {
  id: '11111111-1111-4111-8111-111111111111',
  localDate: '2026-11-27',
  timezone: 'Asia/Ho_Chi_Minh',
  emotion: 'LOW',
  intensity: 4,
  factors: [],
  note: null,
  revision: 1,
  recordedAt: '2026-11-27T02:00:00Z',
  createdAt: '2026-11-27T02:00:00Z',
  updatedAt: '2026-11-27T02:00:00Z',
  sourceLabel: 'SELF_REPORTED_EMOTION',
  clinicalUse: 'NOT_A_DIAGNOSIS_OR_SAFETY_CLASSIFIER',
}
const progress: EmotionCheckInProgress = {
  asOfLocalDate: '2026-11-28',
  timezone: 'Asia/Ho_Chi_Minh',
  currentEmotion: null,
  currentStreak: 0,
  longestStreak: 3,
  windows: ([7, 14, 30] as const).map((days) => ({
    days,
    startLocalDate: '2026-11-22',
    endLocalDate: '2026-11-28',
    totalDays: days,
    checkedInDays: 2,
    distribution: { GREAT: 0, GOOD: 1, OKAY: 0, LOW: 1, VERY_LOW: 0 },
  })),
  label: 'SELF_REPORTED_EMOTION',
  interpretation: 'FACTUAL_COUNTS_NOT_DIAGNOSIS_OR_RECOVERY',
}
const props = {
  progress,
  records: [record],
  period: 7 as const,
  onPeriodChange: jest.fn(),
  historyLoading: false,
  historyFailed: false,
  onRetryHistory: jest.fn(),
}

it('keeps missing dates empty across a month boundary and excludes future records', () => {
  const days = emotionChartDays('2026-12-01', 7, [
    record,
    { ...record, localDate: '2026-12-02' },
  ])
  expect(days.map(({ localDate }) => localDate)).toEqual([
    '2026-11-25',
    '2026-11-26',
    '2026-11-27',
    '2026-11-28',
    '2026-11-29',
    '2026-11-30',
    '2026-12-01',
  ])
  expect(days.filter(({ record }) => record)).toHaveLength(1)
  expect(days[3]?.record).toBeUndefined()
})

it('uses server coverage and exposes each actual intensity without assigning emotion to missing days', async () => {
  await render(<EmotionProgressOverview {...props} />)
  expect(
    screen.getByRole('progressbar', { name: 'Tỷ lệ ghi nhận 7 ngày' }).props
      .accessibilityValue,
  ).toEqual({ min: 0, max: 7, now: 2 })
  expect(screen.getByText('29%')).toBeOnTheScreen()
  await fireEvent.press(
    screen.getByRole('button', { name: '27/11: Không tốt, mức cảm nhận 4/5' }),
  )
  expect(screen.getByText('27/11 · Không tốt · Mức 4/5')).toBeOnTheScreen()
  await fireEvent.press(
    screen.getByRole('button', { name: '28/11: Chưa ghi nhận' }),
  )
  expect(screen.getByText('28/11 · Chưa ghi nhận')).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole('button', { name: '14 ngày' }))
  expect(props.onPeriodChange).toHaveBeenCalledWith(14)
  expect(screen.queryByText(/trung bình/i)).toBeNull()
})

it('keeps aggregate metrics when history is unavailable and offers a chart retry', async () => {
  await render(
    <EmotionProgressOverview {...props} records={undefined} historyFailed />,
  )
  expect(screen.getByText('29%')).toBeOnTheScreen()
  expect(
    screen.queryByRole('button', { name: '28/11: Chưa ghi nhận' }),
  ).toBeNull()
  await fireEvent.press(screen.getByRole('button', { name: 'Tải lại biểu đồ' }))
  expect(props.onRetryHistory).toHaveBeenCalledTimes(1)
})
