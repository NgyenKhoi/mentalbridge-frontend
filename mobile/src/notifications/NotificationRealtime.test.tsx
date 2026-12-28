import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { router } from 'expo-router'
import { AppState, type AppStateStatus } from 'react-native'

import { NotificationRealtime } from './NotificationRealtime'
import {
  notification,
  notificationId,
  page,
  subject,
} from './notification-fixtures'

type Listener = (value?: unknown) => void
const sockets: {
  listeners: Record<string, Listener>
  connect: jest.Mock
  disconnect: jest.Mock
}[] = []
const credentialResponse = {
  data: {
    accessToken: 'a'.repeat(40),
    expiresAt: '2999-01-01T00:00:00.000Z',
  },
}
const mockPost = jest.fn(async () => credentialResponse)
const mockList = jest.fn()
const mockMarkRead = jest.fn()
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }))
jest.mock('expo-crypto', () => ({
  randomUUID: () => '99999999-9999-4999-8999-999999999999',
}))
jest.mock('@/config/runtime-config-context', () => ({
  useRuntimeConfig: () => ({ apiBaseUrl: 'https://edge.invalid' }),
}))
jest.mock('@/security/credential-store', () => ({
  secureCredentialStore: { getAccessToken: jest.fn() },
}))
jest.mock('@/api/api-client', () => ({
  createApiClient: () => ({ post: () => mockPost() }),
}))
jest.mock('./notification-api', () => ({
  createNotificationApi: () => ({
    list: (...args: unknown[]) => mockList(...args),
    markRead: (...args: unknown[]) => mockMarkRead(...args),
  }),
}))
jest.mock('@/chat/chat-socket', () => ({
  createChatSocketFactory: () => () => {
    const listeners: Record<string, Listener> = {}
    const socket = {
      listeners,
      connect: jest.fn(),
      disconnect: jest.fn(),
      removeAllListeners: jest.fn(),
      on: (event: string, listener: Listener) => {
        listeners[event] = listener
      },
    }
    sockets.push(socket)
    return socket
  },
}))

const achievement = notification({
  kind: 'ACHIEVEMENT_EARNED',
  title: 'Bạn vừa đạt một thành tựu mới',
  body: 'Trang viết đầu tiên',
  action: { type: 'OPEN_ACHIEVEMENTS', targetId: null, href: '/achievements' },
})
async function mount() {
  const client = new QueryClient()
  const invalidate = jest.spyOn(client, 'invalidateQueries')
  await render(
    <QueryClientProvider client={client}>
      <NotificationRealtime subject={subject} />
    </QueryClientProvider>,
  )
  await act(async () => {})
  return invalidate
}
const emit = (id = notificationId) =>
  act(async () => {
    sockets[0]!.listeners['notification.created']!({
      payload: { notificationId: id },
    })
  })

beforeEach(() => {
  sockets.length = 0
  jest.clearAllMocks()
  mockMarkRead.mockResolvedValue(achievement)
  mockPost.mockImplementation(async () => credentialResponse)
})

it('background and foreground during the credential request leaves one socket, closed on unmount', async () => {
  const pending: Array<() => void> = []
  mockPost.mockImplementation(
    () =>
      new Promise((resolve) => {
        pending.push(() => resolve(credentialResponse))
      }),
  )
  const change = jest.spyOn(AppState, 'addEventListener')
  const client = new QueryClient()
  const view = await render(
    <QueryClientProvider client={client}>
      <NotificationRealtime subject={subject} />
    </QueryClientProvider>,
  )
  const onChange = change.mock.calls.at(-1)![1] as (
    state: AppStateStatus,
  ) => void
  await act(async () => {
    onChange('background')
    onChange('active')
  })
  await act(async () => {
    pending.splice(0).forEach((resolve) => resolve())
  })
  const connected = sockets.filter((item) => item.connect.mock.calls.length)
  expect(connected).toHaveLength(1)
  await view.unmount()
  expect(connected[0]!.disconnect).toHaveBeenCalled()
})

it('connects once and refetches the notification queries on each pointer, without a dialog for other kinds', async () => {
  mockList.mockResolvedValue(
    page([
      notification({
        kind: 'COMMUNITY_POST_REMOVED',
        action: {
          type: 'OPEN_COMMUNITY_GUIDELINES',
          targetId: null,
          href: '/terms',
        },
      }),
    ]),
  )
  const invalidate = await mount()
  expect(sockets).toHaveLength(1)
  expect(sockets[0]!.connect).toHaveBeenCalledTimes(1)
  await emit()
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['notifications'] })
  expect(screen.queryByTestId('achievement-dialog')).toBeNull()
})

it('shows the achievement dialog once per notification and opens the achievements route', async () => {
  mockList.mockResolvedValue(page([achievement]))
  await mount()
  await emit()
  expect(await screen.findByTestId('achievement-dialog')).toBeOnTheScreen()
  expect(screen.getByText('Bạn vừa đạt một thành tựu mới')).toBeOnTheScreen()
  expect(screen.getByText('Trang viết đầu tiên')).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole('button', { name: 'Để sau' }))
  expect(screen.queryByTestId('achievement-dialog')).toBeNull()
  await emit()
  expect(screen.queryByTestId('achievement-dialog')).toBeNull()
  expect(router.push).not.toHaveBeenCalled()
})

it('marks the notice read and navigates from "Xem thành tựu"', async () => {
  mockList.mockResolvedValue(page([achievement]))
  await mount()
  await emit()
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Xem thành tựu' }),
  )
  expect(mockMarkRead).toHaveBeenCalledWith(notificationId)
  expect(router.push).toHaveBeenCalledWith('/(user)/rewards')
  expect(screen.queryByTestId('achievement-dialog')).toBeNull()
})
