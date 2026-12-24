import { fireEvent, render, screen } from '@testing-library/react-native'
import type { AppSession } from '@/auth/session'
import { NotificationBell } from './NotificationBell'

let mockSession: AppSession | null = { subject: 'user-1', role: 'USER' }
jest.mock('@/auth/session-context', () => ({
  useSession: () => ({ session: mockSession }),
}))
jest.mock('./NotificationRoute', () => ({
  NotificationRoute: ({ onClose }: { onClose: () => void }) => {
    const { createElement } = jest.requireActual('react')
    const { Pressable, Text } = jest.requireActual('react-native')
    return createElement(
      Pressable,
      {
        accessibilityRole: 'button',
        accessibilityLabel: 'Đóng thông báo',
        onPress: onClose,
      },
      createElement(Text, null, 'Đóng thông báo'),
    )
  },
}))

beforeEach(() => {
  mockSession = { subject: 'user-1', role: 'USER' }
})

it('opens and dismisses notifications above the existing screen', async () => {
  await render(<NotificationBell unreadCount={3} />)
  const bell = screen.getByRole('button', { name: 'Mở thông báo' })
  expect(bell.props.accessibilityHint).toBe('3 thông báo chưa đọc')
  expect(screen.queryByTestId('notification-panel')).toBeNull()
  await fireEvent.press(bell)
  expect(screen.getByTestId('notification-panel')).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole('button', { name: 'Đóng thông báo' }))
  expect(screen.queryByTestId('notification-panel')).toBeNull()
}, 30000)

it('closes using the backdrop and Android back action', async () => {
  await render(<NotificationBell />)
  await fireEvent.press(screen.getByRole('button', { name: 'Mở thông báo' }))
  await fireEvent.press(
    screen.getByTestId('notification-backdrop', {
      includeHiddenElements: true,
    }),
  )
  expect(screen.queryByTestId('notification-panel')).toBeNull()
  await fireEvent.press(screen.getByRole('button', { name: 'Mở thông báo' }))
  await fireEvent(screen.getByTestId('notification-modal'), 'requestClose')
  expect(screen.queryByTestId('notification-panel')).toBeNull()
})

it('hides the open panel immediately when the account changes', async () => {
  const view = await render(<NotificationBell />)
  await fireEvent.press(screen.getByRole('button', { name: 'Mở thông báo' }))
  mockSession = { subject: 'user-2', role: 'USER' }
  await view.rerender(<NotificationBell />)
  expect(screen.queryByTestId('notification-panel')).toBeNull()
})
