import { fireEvent, render, screen } from '@testing-library/react-native'

import { SpecialistHomeScreen } from './SpecialistHomeScreen'

const mockPush = jest.fn()
const mockSignOut = jest.fn()

jest.mock('expo-router', () => ({
  router: { push: (path: string) => mockPush(path) },
}))

jest.mock('@/auth/session-context', () => ({
  useSession: () => ({
    signOut: mockSignOut,
    session: { subject: 'specialist-1', role: 'SPECIALIST' },
  }),
}))
jest.mock('@/notifications/NotificationRoute', () => ({
  NotificationRoute: () => null,
}))

describe('SPECIALIST home screen', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('opens the appointment workbench as the primary journey', async () => {
    await render(<SpecialistHomeScreen />)
    expect(screen.queryByRole('button', { name: 'Đăng xuất' })).toBeNull()

    await fireEvent.press(
      screen.getByRole('button', { name: 'Mở lịch hẹn tư vấn' }),
    )

    expect(mockPush).toHaveBeenCalledWith('./appointments')
  })

  it('keeps the professional profile journey available', async () => {
    await render(<SpecialistHomeScreen />)

    await fireEvent.press(
      screen.getByRole('button', { name: 'Quản lý hồ sơ nghề nghiệp' }),
    )

    expect(mockPush).toHaveBeenCalledWith('./profile')
  })

  it('preserves the shared Messages destination after the dev sync', async () => {
    await render(<SpecialistHomeScreen />)
    await fireEvent.press(
      screen.getByRole('button', { name: 'Phiên trò chuyện' }),
    )
    expect(mockPush).toHaveBeenCalledWith('./messages')
  })

  it('opens the owner-scoped specialist notification inbox', async () => {
    await render(<SpecialistHomeScreen />)

    await fireEvent.press(
      screen.getByRole('button', { name: 'Thông báo chuyên môn' }),
    )

    expect(screen.getByTestId('notification-panel')).toBeOnTheScreen()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('opens operational analytics from the overview shortcuts', async () => {
    await render(<SpecialistHomeScreen />)

    expect(
      screen.getByRole('button', { name: 'Mở lịch hẹn tư vấn' }),
    ).toBeTruthy()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Phân tích vận hành' }),
    )

    expect(mockPush).toHaveBeenCalledWith('/(specialist)/operational-analytics')
  })

  it('opens the availability journey', async () => {
    await render(<SpecialistHomeScreen />)

    await fireEvent.press(
      screen.getByRole('button', { name: 'Quản lý lịch khả dụng' }),
    )

    expect(mockPush).toHaveBeenCalledWith('./availability')
  })
})
