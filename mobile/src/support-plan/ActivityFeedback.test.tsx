import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { ActivityFeedback } from './ActivityFeedback'
import { nativeOccurrence } from './native-plan-test-fixtures'
import { createSupportPlanActionApi } from './support-plan-action-api'
import { create } from 'axios'

jest.mock('expo-router', () => ({ router: { back: jest.fn() } }))
it('keeps reflection reuse off until explicitly chosen and sends the exact skipped outcome', async () => {
  const occurrence = nativeOccurrence({
    state: 'SKIPPED',
    displayState: 'SKIPPED',
  })
  const api = createSupportPlanActionApi(create())
  api.replaceOccurrenceEngagement = jest
    .fn()
    .mockResolvedValue({ ...occurrence, version: 1 })
  const refresh = jest.fn().mockResolvedValue(undefined)
  await render(
    <ActivityFeedback
      api={api}
      occurrence={occurrence}
      disabled={false}
      onRefresh={refresh}
    />,
  )
  await fireEvent.press(
    screen.getByRole('button', { name: 'Chia sẻ cảm nhận về hoạt động' }),
  )
  expect(screen.queryByRole('button', { name: 'Hữu ích' })).toBeNull()
  await fireEvent.press(screen.getByRole('button', { name: 'Ít năng lượng' }))
  await fireEvent.changeText(
    screen.getByLabelText('Ghi chú riêng (không bắt buộc)'),
    'Hôm nay cần nghỉ thêm',
  )
  await fireEvent.press(screen.getByRole('button', { name: 'Lưu phản hồi' }))
  await waitFor(() =>
    expect(api.replaceOccurrenceEngagement).toHaveBeenCalledWith(occurrence, {
      state: 'SKIPPED',
      hidden: false,
      helpfulness: null,
      barrierCode: 'LOW_ENERGY',
      reflection: 'Hôm nay cần nghỉ thêm',
      summaryReuseApproved: false,
    }),
  )
  expect(refresh).toHaveBeenCalledTimes(1)
})
it('does not claim a failed save succeeded or resend a stale version', async () => {
  const occurrence = nativeOccurrence({
    state: 'SKIPPED',
    displayState: 'SKIPPED',
  })
  const api = createSupportPlanActionApi(create())
  api.replaceOccurrenceEngagement = jest
    .fn()
    .mockRejectedValue(new Error('unavailable'))
  await render(
    <ActivityFeedback
      api={api}
      occurrence={occurrence}
      disabled={false}
      onRefresh={jest.fn()}
    />,
  )
  await fireEvent.press(
    screen.getByRole('button', { name: 'Chia sẻ cảm nhận về hoạt động' }),
  )
  await fireEvent.press(screen.getByRole('button', { name: 'Lưu phản hồi' }))
  await screen.findByRole('button', { name: 'Tải lại hoạt động' })
  expect(screen.queryByText('Đã lưu phản hồi của bạn.')).toBeNull()
  expect(screen.getByRole('button', { name: 'Lưu phản hồi' })).toBeDisabled()
})
