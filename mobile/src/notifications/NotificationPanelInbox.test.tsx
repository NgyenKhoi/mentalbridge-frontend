import { fireEvent, render, screen } from '@testing-library/react-native'
import { NotificationPanelInbox } from './NotificationPanelInbox'
import {
  notification,
  notificationId,
  targetId,
  date,
} from './notification-fixtures'

const callbacks = {
  onClose: jest.fn(),
  onReload: jest.fn(),
  onPreferences: jest.fn(),
  onRead: jest.fn(),
  onReadAll: jest.fn(),
  onOpen: jest.fn(),
  onLoadMore: jest.fn(),
}
const emotion = notification({
  kind: 'EMOTION_CHECKIN_REMINDER',
  title: 'Ghi nhận cảm xúc',
  action: null,
})
const appointment = notification({
  id: targetId,
  kind: 'APPOINTMENT',
  title: 'Buổi tư vấn sắp tới',
  read: true,
  readAt: date,
  action: { type: 'OPEN_APPOINTMENTS', href: '/appointments', targetId: null },
})
const defaults = {
  ...callbacks,
  items: [emotion, appointment],
  unreadCount: 34,
  loading: false,
  refreshing: false,
  busy: false,
  error: null,
  notice: null,
  hasMore: true,
  loadingMore: false,
  allowPushInvite: false,
  initialAppointmentFilter: false,
  canOpen: (item: typeof emotion) => item.action !== null,
}

beforeEach(() => jest.clearAllMocks())

it('filters real loaded notifications without changing the authoritative unread count', async () => {
  await render(<NotificationPanelInbox {...defaults} />)
  expect(screen.getByText('34 mới')).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole('tab', { name: 'Lịch hẹn' }))
  expect(screen.getByText('Buổi tư vấn sắp tới')).toBeOnTheScreen()
  expect(screen.queryByText('Ghi nhận cảm xúc')).toBeNull()
  await fireEvent.press(screen.getByRole('tab', { name: 'Cảm xúc' }))
  expect(screen.getByText('Ghi nhận cảm xúc')).toBeOnTheScreen()
  expect(screen.queryByText('Buổi tư vấn sắp tới')).toBeNull()
  await fireEvent.press(screen.getByRole('tab', { name: 'Chưa đọc (34)' }))
  expect(screen.getByText('Ghi nhận cảm xúc')).toBeOnTheScreen()
  expect(screen.getByText('34 thông báo chưa đọc')).toBeOnTheScreen()
})

it('uses the existing mark-read and open handlers and never invents a destination', async () => {
  await render(<NotificationPanelInbox {...defaults} />)
  expect(
    screen.queryByRole('button', { name: 'Mở: Ghi nhận cảm xúc' }),
  ).toBeNull()
  await fireEvent.press(
    screen.getByRole('button', { name: 'Đánh dấu đã đọc: Ghi nhận cảm xúc' }),
  )
  expect(callbacks.onRead).toHaveBeenCalledWith(notificationId)
  await fireEvent.press(
    screen.getByRole('button', { name: 'Mở: Buổi tư vấn sắp tới' }),
  )
  expect(callbacks.onOpen).toHaveBeenCalledWith(targetId)
  await fireEvent.press(
    screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }),
  )
  expect(callbacks.onReadAll).toHaveBeenCalledTimes(1)
})

it('offers older pages when no loaded item matches a filter', async () => {
  await render(<NotificationPanelInbox {...defaults} items={[appointment]} />)
  await fireEvent.press(screen.getByRole('tab', { name: 'Cảm xúc' }))
  expect(
    screen.getByText('Bạn có thể tải thêm thông báo cũ hơn để tiếp tục xem.'),
  ).toBeOnTheScreen()
  await fireEvent.press(
    screen.getByRole('button', { name: 'Xem thông báo cũ hơn' }),
  )
  expect(callbacks.onLoadMore).toHaveBeenCalledTimes(1)
})

it('blocks notification mutations while the server is unavailable', async () => {
  await render(<NotificationPanelInbox {...defaults} error="Chưa tải được" />)
  expect(screen.getByRole('alert')).toHaveTextContent('Chưa tải được')
  expect(
    screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }),
  ).toBeDisabled()
})
