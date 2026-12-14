import { fireEvent, render, screen } from '@testing-library/react-native'
import { useWindowDimensions } from 'react-native'
import { appointment } from '@/appointments/appointment-fixtures'
import { ChatInbox } from './ChatInbox'

jest.mock('@/resources/useResourceFonts', () => ({
  useResourceFonts: () => false,
}))

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}))

const windowDimensions = { width: 800, height: 800, scale: 1, fontScale: 1 }

beforeEach(() => {
  jest.mocked(useWindowDimensions).mockReturnValue(windowDimensions)
})

it.each([
  ['SPECIALIST', 'UTC', '00:30', '14/10/2030'],
  ['SPECIALIST', 'Asia/Ho_Chi_Minh', '00:30', '14/10/2030'],
  ['USER', 'UTC', '17:30', '13/10/2030'],
] as const)(
  'renders %s inbox dates and times for appointment timezone %s',
  async (role, timezone, time, date) => {
    await render(
      <ChatInbox
        items={[
          {
            ...appointment,
            status: 'CONFIRMED',
            scheduledStartAt: '2030-10-13T17:30:00Z',
            timezone,
          },
        ]}
        loading={false}
        failed={false}
        role={role}
        onBack={jest.fn()}
        onRetry={jest.fn()}
        onOpen={jest.fn()}
      />,
    )

    expect(screen.getByText(time)).toBeOnTheScreen()
    expect(screen.getByText(date, { exact: false })).toBeOnTheScreen()
  },
)

it('filters real appointment rows and opens their exact conversation id', async () => {
  const open = jest.fn()
  await render(
    <ChatInbox
      items={[
        {
          ...appointment,
          id: 'active',
          specialistDisplayName: 'Chuyên gia An',
          status: 'IN_PROGRESS',
        },
        {
          ...appointment,
          id: 'ended',
          specialistDisplayName: 'Chuyên gia Bình',
          status: 'COMPLETED',
        },
        {
          ...appointment,
          id: 'requested',
          specialistDisplayName: 'Lịch chưa xác nhận',
        },
      ]}
      loading={false}
      failed={false}
      role="USER"
      onBack={jest.fn()}
      onRetry={jest.fn()}
      onOpen={open}
    />,
  )
  expect(screen.queryByText('Lịch chưa xác nhận')).toBeNull()
  await fireEvent.changeText(
    screen.getByLabelText('Tìm cuộc trò chuyện'),
    'Bình',
  )
  expect(screen.queryByText('Chuyên gia An')).toBeNull()
  await fireEvent.press(
    screen.getByRole('button', {
      name: 'Mở phiên trò chuyện với Chuyên gia Bình',
    }),
  )
  expect(open).toHaveBeenCalledWith('ended')
})

it('lays out all four specialist filters with 44-point targets at 375 points', async () => {
  jest.mocked(useWindowDimensions).mockReturnValue({
    ...windowDimensions,
    width: 375,
  })
  await render(
    <ChatInbox
      items={[
        { ...appointment, id: 'active', status: 'IN_PROGRESS' },
        { ...appointment, id: 'completed', status: 'COMPLETED' },
      ]}
      loading={false}
      failed={false}
      role="SPECIALIST"
      onBack={jest.fn()}
      onRetry={jest.fn()}
      onOpen={jest.fn()}
    />,
  )
  const tabs = screen.getAllByRole('tab')
  expect(tabs).toHaveLength(4)
  for (const tab of tabs) {
    expect(tab).toHaveStyle({ minHeight: 44, flex: 1 })
  }
  const ended = screen.getByRole('tab', { name: 'Đã kết thúc' })
  await fireEvent.press(ended)
  expect(ended).toBeSelected()
  expect(screen.queryByText(/#active/)).toBeNull()
  expect(screen.getByText(/#complete/)).toBeOnTheScreen()
})
