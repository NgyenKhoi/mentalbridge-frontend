import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { ApiError } from '@/api/api-error'
import type { AppSession } from '@/auth/session'
import { NotificationInboxScreen } from './NotificationInboxScreen'
import {
  date,
  fixtureApi,
  notification,
  notificationId,
  page,
  subject,
  targetId,
} from './notification-fixtures'
import type { NotificationApi } from './notification-api'
let mockSession: AppSession | null = { subject, role: 'USER' }
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useFocusEffect: (callback: () => void) =>
    jest.requireActual('react').useEffect(callback, [callback]),
}))
jest.mock('@/auth/session-context', () => ({
  useSession: () => ({ session: mockSession }),
}))
beforeEach(() => {
  mockSession = { subject, role: 'USER' }
})
async function mount(
  api = fixtureApi(),
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  }),
) {
  const onOpen = jest.fn(),
    onBack = jest.fn(),
    onPreferences = jest.fn()
  const tree = () => (
    <QueryClientProvider client={client}>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 375, height: 812 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <NotificationInboxScreen
          api={api}
          onOpen={onOpen}
          onBack={onBack}
          onPreferences={onPreferences}
        />
      </SafeAreaProvider>
    </QueryClientProvider>
  )
  return {
    view: await render(tree()),
    client,
    tree,
    onOpen,
    onBack,
    onPreferences,
  }
}
const press = (label: string) =>
  fireEvent.press(screen.getByRole('button', { name: label }))
it('filters the inbox to appointment updates and keeps access to the full inbox', async () => {
  await mount(
    fixtureApi({
      list: jest.fn().mockResolvedValue(
        page([
          notification({
            kind: 'APPOINTMENT',
            title: 'Lịch hẹn đã xác nhận',
          }),
          notification({ id: targetId, title: 'Nhắc viết nhật ký' }),
        ]),
      ),
    }),
  )
  await screen.findByText('Lịch hẹn đã xác nhận')
  await press('Chỉ xem thông báo lịch hẹn')
  expect(screen.getByText('Lịch hẹn đã xác nhận')).toBeOnTheScreen()
  expect(screen.queryByText('Nhắc viết nhật ký')).toBeNull()
  await press('Xem tất cả thông báo')
  expect(screen.getByText('Nhắc viết nhật ký')).toBeOnTheScreen()
})
it('opens a fresh Community conversation descriptor after Content confirms mark-read', async () => {
  const item = notification({
    kind: 'COMMUNITY_MESSAGE',
    title: 'Cập nhật cộng đồng',
    action: {
      type: 'OPEN_COMMUNITY_CONVERSATION',
      targetId,
      href: `/community/chat/conversations/${targetId}`,
    },
  })
  const read = { ...item, read: true, readAt: date }
  const api = fixtureApi({
    list: jest
      .fn()
      .mockResolvedValueOnce(page([item]))
      .mockResolvedValue(page([read])),
    markRead: jest.fn().mockResolvedValue(read),
  })
  const value = await mount(api)
  await screen.findByText('1 thông báo chưa đọc')
  await press('Mở: Cập nhật cộng đồng')
  await waitFor(() =>
    expect(value.onOpen).toHaveBeenCalledWith({
      pathname: '/(user)/community-chat',
      params: { conversationId: targetId },
    }),
  )
  await screen.findByText('0 thông báo chưa đọc')
})
it('opens only the fresh mark-read action, persists read and reloads the server inbox', async () => {
  const read = notification({
    read: true,
    readAt: date,
    action: {
      type: 'OPEN_APPOINTMENTS',
      href: '/appointments',
      targetId: null,
    },
  })
  const api = fixtureApi({
    list: jest
      .fn()
      .mockResolvedValueOnce(page())
      .mockResolvedValue(page([read])),
    markRead: jest.fn().mockResolvedValue(read),
  })
  const value = await mount(api)
  await screen.findByText('1 thông báo chưa đọc')
  await press('Mở: Lời nhắc của bạn')
  await waitFor(() =>
    expect(value.onOpen).toHaveBeenCalledWith({
      pathname: '/(user)/appointments',
    }),
  )
  expect(api.markRead).toHaveBeenCalledWith(notificationId)
  expect(await screen.findByText('0 thông báo chưa đọc')).toBeOnTheScreen()
  await value.view.unmount()
  await mount(api)
  expect(await screen.findByText('0 thông báo chưa đọc')).toBeOnTheScreen()
})
it('opens only a server-confirmed SPECIALIST appointment destination', async () => {
  mockSession = { subject, role: 'SPECIALIST' }
  const item = notification({
    kind: 'APPOINTMENT',
    title: 'Lịch hẹn chuyên gia đã cập nhật',
    action: {
      type: 'OPEN_SPECIALIST_APPOINTMENTS',
      href: '/specialist/appointments',
      targetId: null,
    },
  })
  const read = { ...item, read: true, readAt: date }
  const api = fixtureApi({
    list: jest
      .fn()
      .mockResolvedValueOnce(page([item]))
      .mockResolvedValue(page([read])),
    markRead: jest.fn().mockResolvedValue(read),
  })
  const value = await mount(api)
  await screen.findByText('1 thông báo chưa đọc')
  await press('Mở: Lịch hẹn chuyên gia đã cập nhật')
  await waitFor(() =>
    expect(value.onOpen).toHaveBeenCalledWith({
      pathname: '/(specialist)/appointments',
    }),
  )
  expect(api.markRead).toHaveBeenCalledWith(notificationId)
})
it('keeps USER-only actions inert in the SPECIALIST workspace', async () => {
  mockSession = { subject, role: 'SPECIALIST' }
  const value = await mount()
  expect(
    await screen.findByText('Liên kết này chưa khả dụng trong ứng dụng.'),
  ).toBeOnTheScreen()
  expect(
    screen.queryByRole('button', { name: 'Mở: Lời nhắc của bạn' }),
  ).toBeNull()
  expect(value.onOpen).not.toHaveBeenCalled()
})
it('marks all read only after server command and refresh', async () => {
  const api = fixtureApi({
    list: jest
      .fn()
      .mockResolvedValueOnce(page())
      .mockResolvedValue(page([notification({ read: true, readAt: date })])),
  })
  await mount(api)
  await screen.findByText('1 thông báo chưa đọc')
  await press('Đánh dấu tất cả đã đọc')
  expect(await screen.findByText('0 thông báo chưa đọc')).toBeOnTheScreen()
  expect(api.markAllRead).toHaveBeenCalledTimes(1)
})
it('requests the next server page only on explicit pagination', async () => {
  const api = fixtureApi({
    list: jest
      .fn()
      .mockResolvedValueOnce(page([notification()], 'opaque_next'))
      .mockResolvedValueOnce(
        page([notification({ id: targetId, title: 'Cập nhật cũ' })]),
      ),
  })
  await mount(api)
  await screen.findByText('1 thông báo chưa đọc')
  expect(api.list).toHaveBeenCalledTimes(1)
  await press('Xem thông báo cũ hơn')
  expect(await screen.findByText('Cập nhật cũ')).toBeOnTheScreen()
  expect(api.list).toHaveBeenLastCalledWith('opaque_next')
})
it('does not open a gone notification and removes its stale content after refresh', async () => {
  const api = fixtureApi({
    list: jest.fn().mockResolvedValueOnce(page()).mockResolvedValue(page([])),
    markRead: jest.fn().mockRejectedValue(
      new ApiError({
        code: 'NOTIFICATION_GONE',
        status: 410,
        message: 'gone',
      }),
    ),
  })
  const value = await mount(api)
  await screen.findByText('1 thông báo chưa đọc')
  await press('Mở: Lời nhắc của bạn')
  expect(
    await screen.findByText('Thông báo hoặc nội dung này không còn khả dụng.'),
  ).toBeOnTheScreen()
  expect(screen.queryByText('Lời nhắc của bạn')).toBeNull()
  expect(value.onOpen).not.toHaveBeenCalled()
})
it('keeps malformed links inert while still supporting mark-read', async () => {
  const api = fixtureApi({
    list: jest.fn().mockResolvedValue(
      page([
        notification({
          action: {
            type: 'OPEN_JOURNAL',
            targetId: null,
            href: '//evil.invalid',
          },
        }),
      ]),
    ),
  })
  const value = await mount(api)
  expect(
    await screen.findByText('Liên kết này chưa khả dụng trong ứng dụng.'),
  ).toBeOnTheScreen()
  expect(
    screen.queryByRole('button', { name: 'Mở: Lời nhắc của bạn' }),
  ).toBeNull()
  expect(value.onOpen).not.toHaveBeenCalled()
})
it.each([401, 403])(
  'hides cached inbox after authoritative failure %s and allows safe retry',
  async (status) => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    })
    client.setQueryData(['notifications', subject, 'USER', 'inbox'], {
      pages: [page()],
      pageParams: [undefined],
    })
    const list = jest
      .fn()
      .mockRejectedValueOnce(
        new ApiError({ code: 'FAILED', status, message: 'failure' }),
      )
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(
        new ApiError({ code: 'SERVER_ERROR', status: 500, message: 'down' }),
      )
      .mockRejectedValueOnce(
        new ApiError({ code: 'SERVER_ERROR', status: 500, message: 'down' }),
      )
      .mockResolvedValueOnce(page([]))
    const api = fixtureApi({ list })
    await mount(api, client)
    await screen.findByRole('alert')
    expect(screen.queryByText('Lời nhắc của bạn')).toBeNull()
    await press('Tải lại thông báo')
    await waitFor(() => expect(list).toHaveBeenCalledTimes(3))
    await screen.findByRole('alert')
    expect(screen.queryByText('Lời nhắc của bạn')).toBeNull()
    await press('Tải lại thông báo')
    await waitFor(() => expect(list).toHaveBeenCalledTimes(5))
    await screen.findByRole('alert')
    expect(screen.queryByText('Lời nhắc của bạn')).toBeNull()
    await press('Tải lại thông báo')
    expect(await screen.findByText(/Chưa có thông báo/)).toBeOnTheScreen()
    expect(screen.queryByText('Lời nhắc của bạn')).toBeNull()
  },
)

it('keeps revoked notifications hidden across remount and offline retry, then renders only fresh data', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  const fresh = notification({
    id: targetId,
    title: 'Thông báo mới sau cấp lại quyền',
  })
  const list = jest
    .fn()
    .mockResolvedValueOnce(page())
    .mockRejectedValueOnce(
      new ApiError({ code: 'FORBIDDEN', status: 403, message: 'denied' }),
    )
    .mockRejectedValueOnce(new Error('offline'))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(page([fresh]))
  const api = fixtureApi({ list })
  const firstMount = await mount(api, client)
  await screen.findByText('Lời nhắc của bạn')
  await press('Tải lại thông báo')
  await screen.findByRole('alert')
  expect(screen.queryByText('Lời nhắc của bạn')).toBeNull()
  await firstMount.view.unmount()

  const secondMount = await mount(api, client)
  await waitFor(() => expect(list).toHaveBeenCalledTimes(4))
  await screen.findByRole('alert')
  expect(screen.queryByText('Lời nhắc của bạn')).toBeNull()
  await press('Tải lại thông báo')
  expect(
    await screen.findByText('Thông báo mới sau cấp lại quyền'),
  ).toBeOnTheScreen()
  expect(screen.queryByText('Lời nhắc của bạn')).toBeNull()
  await secondMount.view.unmount()
})

it('preserves pagination cursor on network error but resets to page 1 and hides page 1 after 403 on next page', async () => {
  const olderItem = notification({ id: targetId, title: 'Cập nhật trang 2' })
  const list = jest
    .fn()
    .mockResolvedValueOnce(page([notification()], 'cursor_2'))
    .mockRejectedValueOnce(new Error('offline'))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(page([olderItem], 'cursor_3'))
    .mockRejectedValueOnce(
      new ApiError({ code: 'FORBIDDEN', status: 403, message: 'denied' }),
    )
    .mockRejectedValueOnce(new Error('offline'))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(
      page([notification({ id: targetId, title: 'Trang 1 mới' })]),
    )
  const api = fixtureApi({ list })
  await mount(api)
  await screen.findByText('Lời nhắc của bạn')

  // Page 2 network failure keeps page 1 and retries with exact cursor_2
  await press('Xem thông báo cũ hơn')
  await waitFor(() => expect(list).toHaveBeenCalledTimes(3))
  await screen.findByRole('alert')
  expect(screen.getByText('Lời nhắc của bạn')).toBeOnTheScreen()
  await press('Tải lại thông báo')
  expect(await screen.findByText('Cập nhật trang 2')).toBeOnTheScreen()
  expect(list).toHaveBeenNthCalledWith(4, 'cursor_2')

  // Page 3 gets 403 -> clears cached pages and follow-up offline retry stays hidden
  await press('Xem thông báo cũ hơn')
  await waitFor(() => expect(list).toHaveBeenCalledTimes(5))
  expect(list).toHaveBeenNthCalledWith(5, 'cursor_3')
  await screen.findByRole('alert')
  expect(screen.queryByText('Lời nhắc của bạn')).toBeNull()
  expect(screen.queryByText('Cập nhật trang 2')).toBeNull()

  await press('Tải lại thông báo')
  await waitFor(() => expect(list).toHaveBeenCalledTimes(7))
  expect(list).toHaveBeenNthCalledWith(6, undefined)
  await screen.findByRole('alert')
  expect(screen.queryByText('Lời nhắc của bạn')).toBeNull()

  await press('Tải lại thông báo')
  expect(await screen.findByText('Trang 1 mới')).toBeOnTheScreen()
  expect(list).toHaveBeenNthCalledWith(8, undefined)
  expect(screen.queryByText('Lời nhắc của bạn')).toBeNull()
})
it('recovers an initial temporary load failure automatically without showing empty', async () => {
  const list = jest
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(page())
  await mount(fixtureApi({ list }))
  expect(screen.queryByText(/Chưa có thông báo/)).toBeNull()
  expect(await screen.findByText('Lời nhắc của bạn')).toBeOnTheScreen()
  expect(list).toHaveBeenCalledTimes(2)
})

it('cancels without deleting and confirms once before refreshing unread count', async () => {
  const list = jest
    .fn()
    .mockResolvedValueOnce(page())
    .mockResolvedValue(page([]))
  const deleteNotification = jest.fn().mockResolvedValue(undefined)
  await mount(fixtureApi({ list, deleteNotification }))
  await screen.findByText('1 thông báo chưa đọc')
  await press('Xóa thông báo: Lời nhắc của bạn')
  await press('Hủy')
  expect(deleteNotification).not.toHaveBeenCalled()
  await press('Xóa thông báo: Lời nhắc của bạn')
  await press('Xác nhận xóa')
  await screen.findByText('Đã xóa thông báo.')
  expect(deleteNotification).toHaveBeenCalledTimes(1)
  expect(deleteNotification).toHaveBeenCalledWith(notificationId)
  expect(screen.getByText('0 thông báo chưa đọc')).toBeOnTheScreen()
  expect(screen.queryByText('Lời nhắc của bạn')).toBeNull()
})

it('ignores an old inbox page that completes after marking all notifications read', async () => {
  let finishOlder!: (value: ReturnType<typeof page>) => void
  const older = new Promise<ReturnType<typeof page>>((resolve) => {
    finishOlder = resolve
  })
  const first = notification()
  const list = jest
    .fn()
    .mockResolvedValueOnce(page([first], 'older'))
    .mockReturnValueOnce(older)
    .mockResolvedValueOnce(page([{ ...first, read: true, readAt: date }]))
  const api = fixtureApi({ list })
  await mount(api)
  await screen.findByText('1 thông báo chưa đọc')
  await press('Xem thông báo cũ hơn')
  await waitFor(() => expect(list).toHaveBeenLastCalledWith('older'))
  await press('Đánh dấu tất cả đã đọc')
  await screen.findByText('0 thông báo chưa đọc')
  await act(async () => {
    finishOlder(
      page([notification({ id: targetId, title: 'Kết quả đến muộn' })]),
    )
    await older
  })
  expect(screen.queryByText('Kết quả đến muộn')).toBeNull()
  expect(screen.getByText('0 thông báo chưa đọc')).toBeOnTheScreen()
  expect(list.mock.calls).toEqual([[undefined], ['older'], [undefined]])
})

it('treats a concurrently deleted notification as removed and keeps the other loaded pages', async () => {
  const first = notification()
  const remaining = notification({ id: targetId, title: 'Thông báo vẫn còn' })
  const list = jest
    .fn()
    .mockResolvedValueOnce({ ...page([first], 'older'), unreadCount: 2 })
    .mockResolvedValueOnce({ ...page([remaining]), unreadCount: 2 })
    .mockResolvedValueOnce({ ...page([], 'older'), unreadCount: 1 })
    .mockResolvedValueOnce({ ...page([remaining]), unreadCount: 1 })
  const deleteNotification = jest.fn().mockRejectedValue(
    new ApiError({
      code: 'NOT_FOUND',
      message: 'Already deleted',
      status: 404,
    }),
  )
  await mount(fixtureApi({ list, deleteNotification }))
  await screen.findByText('2 thông báo chưa đọc')
  await press('Xem thông báo cũ hơn')
  await screen.findByText(remaining.title)

  await press('Xóa thông báo: Lời nhắc của bạn')
  await press('Xác nhận xóa')
  await screen.findByText('Đã xóa thông báo.')
  expect(screen.getByText(remaining.title)).toBeOnTheScreen()
  expect(screen.queryByText(first.title)).toBeNull()
  expect(screen.getByText('1 thông báo chưa đọc')).toBeOnTheScreen()
  expect(deleteNotification).toHaveBeenCalledTimes(1)
  expect(list.mock.calls).toEqual([
    [undefined],
    ['older'],
    [undefined],
    ['older'],
  ])
})

it.each([401, 403])(
  'hides the inbox after DELETE loses access with %s and a subsequent retry is offline',
  async (status) => {
    const list = jest
      .fn()
      .mockResolvedValueOnce(page())
      .mockRejectedValue(new Error('offline'))
    const deleteNotification = jest
      .fn()
      .mockRejectedValue(
        new ApiError({ code: 'ACCESS_DENIED', message: 'Denied', status }),
      )
    await mount(fixtureApi({ list, deleteNotification }))
    await screen.findByText('Lời nhắc của bạn')
    await press('Xóa thông báo: Lời nhắc của bạn')
    await press('Xác nhận xóa')
    await waitFor(() =>
      expect(screen.queryByText('Lời nhắc của bạn')).toBeNull(),
    )
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Tải lại thông báo' }),
      ).toBeEnabled(),
    )
    await press('Tải lại thông báo')
    await screen.findByRole('alert')
    expect(screen.queryByText('Lời nhắc của bạn')).toBeNull()
    expect(screen.queryByText('Đã xóa thông báo.')).toBeNull()
  },
)

it.each([
  new ApiError({ code: 'NETWORK_ERROR', message: 'Offline' }),
  new ApiError({
    code: 'DEPENDENCY_UNAVAILABLE',
    message: 'Unavailable',
    status: 503,
  }),
])(
  'keeps the notification and allows a new confirmation after deletion fails with $code',
  async (error) => {
    const deleteNotification = jest
      .fn()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined)
    const list = jest
      .fn()
      .mockResolvedValueOnce(page())
      .mockResolvedValueOnce(page([]))
    await mount(fixtureApi({ deleteNotification, list }))
    await screen.findByText('Lời nhắc của bạn')
    await press('Xóa thông báo: Lời nhắc của bạn')
    await press('Xác nhận xóa')
    expect(
      await screen.findByText(/Chưa thể hoàn tất thao tác/),
    ).toBeOnTheScreen()
    expect(screen.getByText('Lời nhắc của bạn')).toBeOnTheScreen()
    expect(screen.queryByText('Đã xóa thông báo.')).toBeNull()
    await press('Xóa thông báo: Lời nhắc của bạn')
    expect(deleteNotification).toHaveBeenCalledTimes(1)
    await press('Xác nhận xóa')
    await screen.findByText('Đã xóa thông báo.')
    expect(deleteNotification).toHaveBeenCalledTimes(2)
    expect(screen.getByText('0 thông báo chưa đọc')).toBeOnTheScreen()
  },
)

it('does not mark read optimistically after dependency failure', async () => {
  const api = fixtureApi({
    markAllRead: jest.fn().mockRejectedValue(new Error('down')),
  })
  await mount(api)
  await screen.findByText('1 thông báo chưa đọc')
  await press('Đánh dấu tất cả đã đọc')
  await screen.findByText(/Chưa thể hoàn tất thao tác/)
  expect(screen.getByText('1 thông báo chưa đọc')).toBeOnTheScreen()
})
it('prevents a late old-account action from navigating after subject changes', async () => {
  let complete!: (
    item: Awaited<ReturnType<NotificationApi['markRead']>>,
  ) => void
  const result = new Promise<Awaited<ReturnType<NotificationApi['markRead']>>>(
    (resolve) => {
      complete = resolve
    },
  )
  const api = fixtureApi({
    markRead: jest.fn().mockReturnValue(result),
    list: jest.fn().mockResolvedValueOnce(page()).mockResolvedValue(page([])),
  })
  const value = await mount(api)
  await screen.findByText('1 thông báo chưa đọc')
  await press('Mở: Lời nhắc của bạn')
  mockSession = { subject: targetId, role: 'USER' }
  await value.view.rerender(value.tree())
  await screen.findByText(/Chưa có thông báo/)
  await act(async () => complete(notification({ read: true, readAt: date })))
  expect(value.onOpen).not.toHaveBeenCalled()
})
it('prevents a late USER action from navigating after the same subject changes role', async () => {
  let complete!: (
    item: Awaited<ReturnType<NotificationApi['markRead']>>,
  ) => void
  const result = new Promise<Awaited<ReturnType<NotificationApi['markRead']>>>(
    (resolve) => {
      complete = resolve
    },
  )
  const api = fixtureApi({
    markRead: jest.fn().mockReturnValue(result),
    list: jest.fn().mockResolvedValueOnce(page()).mockResolvedValue(page([])),
  })
  const value = await mount(api)
  await screen.findByText('1 thông báo chưa đọc')
  await press('Mở: Lời nhắc của bạn')
  mockSession = { subject, role: 'SPECIALIST' }
  await value.view.rerender(value.tree())
  await screen.findByText(/Chưa có thông báo/)
  await act(async () => complete(notification({ read: true, readAt: date })))
  expect(value.onOpen).not.toHaveBeenCalled()
})
it('keeps preference and back navigation usable for an empty inbox', async () => {
  const value = await mount(
    fixtureApi({ list: jest.fn().mockResolvedValue(page([])) }),
  )
  await screen.findByText(/Chưa có thông báo/)
  await press('Tùy chọn nhận thông báo')
  await press('Về không gian của bạn')
  expect(value.onPreferences).toHaveBeenCalled()
  expect(value.onBack).toHaveBeenCalled()
})
