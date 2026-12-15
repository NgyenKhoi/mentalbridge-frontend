import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { AppState } from 'react-native'
import { ApiError } from '@/api/api-error'
import type { AppSession } from '@/auth/session'
import type { DependencyList, EffectCallback } from 'react'
import { router } from 'expo-router'
import { appointment } from '@/appointments/appointment-fixtures'
import { ChatRoute } from './ChatRoute'
import {
  appointmentId,
  eligibility,
  fixtureApi,
  message,
  TestSocket as MockTestSocket,
  user,
  specialist,
  uuid,
} from './chat-fixtures'
const mockApi = fixtureApi()
const mockSockets: MockTestSocket[] = []
let mockSession: AppSession | null = { subject: user, role: 'USER' }
let mockParams: { appointmentId?: string } = { appointmentId }
const mockAbort = jest.fn()
const mockEject = jest.fn()
const mockList = jest.fn().mockResolvedValue({
  items: [],
  count: 0,
  generatedAt: eligibility.serverTime,
})
const mockSpecialist = jest
  .fn()
  .mockResolvedValue({ supportAreas: ['ANXIETY_SYMPTOMS'] })
jest.mock('@/discovery/discovery-api', () => ({
  createDiscoveryApi: () => ({ detail: mockSpecialist }),
}))
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: EffectCallback) => {
    const React = jest.requireActual<{
      useEffect: (effect: EffectCallback, dependencies: DependencyList) => void
    }>('react')
    React.useEffect(effect, [effect])
  },
}))
jest.mock('@/resources/useResourceFonts', () => ({
  useResourceFonts: () => false,
}))
jest.mock('@/auth/session-context', () => ({
  useSession: () => ({
    session: mockSession,
    status: mockSession ? 'authenticated' : 'unauthenticated',
  }),
}))
jest.mock('@/config/runtime-config-context', () => ({
  useRuntimeConfig: () => ({
    apiBaseUrl: 'https://edge.test',
    apiTimeoutMs: 5000,
  }),
}))
jest.mock('@/api/api-client', () => ({
  createApiClient: () => ({
    interceptors: {
      request: {
        use: (listener: (request: { signal?: AbortSignal }) => unknown) => {
          const request: { signal?: AbortSignal } = {}
          listener(request)
          request.signal?.addEventListener('abort', mockAbort)
          return 1
        },
        eject: mockEject,
      },
    },
  }),
}))
jest.mock('./chat-api', () => ({
  createChatApi: () => mockApi,
  createChatAppointmentsApi: () => ({ list: mockList }),
}))
jest.mock('./chat-socket', () => ({
  createChatSocketFactory: () => () => {
    const socket = new MockTestSocket()
    mockSockets.push(socket)
    return socket
  },
}))
beforeEach(() => {
  mockSession = { subject: user, role: 'USER' }
  mockParams = { appointmentId }
  mockSockets.length = 0
  jest.clearAllMocks()
  mockList.mockResolvedValue({
    items: [],
    count: 0,
    generatedAt: eligibility.serverTime,
  })
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    value: 'active',
  })
  jest.mocked(mockApi.eligibility).mockResolvedValue({ ...eligibility })
  jest
    .mocked(mockApi.history)
    .mockResolvedValue({ items: [], nextCursor: null, hasMore: false })
})
async function route() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  const element = () => (
    <QueryClientProvider client={client}>
      <ChatRoute />
    </QueryClientProvider>
  )
  return { view: await render(element()), element, client }
}

it.each([
  ['SPECIALIST', 'UTC', '23:59', '00:30', true],
  ['SPECIALIST', 'Asia/Ho_Chi_Minh', '23:59', '00:30', true],
  ['USER', 'UTC', '16:59', '17:30', false],
] as const)(
  'renders %s thread timestamps and day groups for appointment timezone %s',
  async (role, timezone, before, after, nextDay) => {
    mockSession = { subject: role === 'SPECIALIST' ? specialist : user, role }
    mockList.mockResolvedValue({
      items: [
        {
          ...appointment,
          id: appointmentId,
          specialistAccountId: specialist,
          status: 'COMPLETED',
          timezone,
        },
      ],
      count: 1,
      generatedAt: eligibility.serverTime,
    })
    jest.mocked(mockApi.eligibility).mockResolvedValue({
      ...eligibility,
      phase: 'COMPLETED',
      sessionOutcome: 'COMPLETED',
      subscribeAllowed: false,
      sendAllowed: false,
      checkInAllowed: false,
    })
    jest.mocked(mockApi.history).mockResolvedValue({
      items: [
        message({
          content: 'Tin nhắn thứ nhất',
          sentAt: '2030-10-13T16:59:00Z',
        }),
        message({
          content: 'Tin nhắn thứ hai',
          sentAt: '2030-10-13T17:30:00Z',
        }),
      ],
      nextCursor: null,
      hasMore: false,
    })

    const { view } = await route()
    expect(await screen.findByText('Tin nhắn thứ hai')).toBeOnTheScreen()
    expect(await screen.findByText(new RegExp(`^${before}`))).toBeOnTheScreen()
    expect(screen.getByText(new RegExp(`^${after}`))).toBeOnTheScreen()
    expect(screen.getByText('Chủ Nhật, 13 tháng 10, 2030')).toBeOnTheScreen()
    const nextDayHeading = screen.queryByText('Thứ Hai, 14 tháng 10, 2030')
    if (nextDay) expect(nextDayHeading).toBeOnTheScreen()
    else expect(nextDayHeading).toBeNull()
    await view.unmount()
  },
)
it('identity change on the mounted route releases old socket/HTTP and clears draft', async () => {
  const value = await route()
  await waitFor(() => expect(mockSockets).toHaveLength(1))
  await act(async () => {
    mockSockets[0]!.ready()
  })
  await fireEvent.changeText(
    await screen.findByLabelText('Tin nhắn tư vấn'),
    'old account draft',
  )
  mockSession = { subject: specialist, role: 'SPECIALIST' }
  await value.view.rerender(value.element())
  await waitFor(() => expect(mockSockets).toHaveLength(2))
  await act(async () => {
    mockSockets[1]!.ready(specialist, 'SPECIALIST')
  })
  expect(await screen.findByLabelText('Tin nhắn tư vấn')).toHaveDisplayValue('')
  expect(mockSockets[0]!.disconnect).toHaveBeenCalled()
  expect(mockAbort).toHaveBeenCalled()
  expect(mockEject).toHaveBeenCalled()
  await value.view.unmount()
})
it('appointment change remounts volatile state; foreign late frames cannot populate new route', async () => {
  const value = await route()
  await waitFor(() => expect(mockSockets).toHaveLength(1))
  mockParams = { appointmentId: uuid() }
  jest.mocked(mockApi.eligibility).mockResolvedValue({
    ...eligibility,
    appointmentId: mockParams.appointmentId!,
    conversationId: mockParams.appointmentId!,
  })
  await value.view.rerender(value.element())
  await waitFor(() => expect(mockSockets).toHaveLength(2))
  expect(mockSockets[0]!.disconnect).toHaveBeenCalled()
  mockSockets[0]!.ready()
  await act(async () => {
    mockSockets[1]!.ready()
  })
  expect(await screen.findByLabelText('Tin nhắn tư vấn')).toHaveDisplayValue('')
  await value.view.unmount()
})
it('missing session and malformed link never open socket or private list', async () => {
  mockSession = null
  const value = await route()
  expect(screen.getByText(/Vui lòng đăng nhập/)).toBeTruthy()
  expect(mockSockets).toHaveLength(0)
  mockSession = { subject: user, role: 'USER' }
  mockParams = { appointmentId: 'invalid' }
  await value.view.rerender(value.element())
  expect(screen.getByText('Liên kết lịch hẹn không hợp lệ.')).toBeTruthy()
  expect(mockList).not.toHaveBeenCalled()
  await value.view.unmount()
})
it('empty owner appointment list is explicit and does not grant a chat session', async () => {
  mockParams = {}
  const value = await route()
  expect(
    await screen.findByText('Chưa có lịch tư vấn qua trò chuyện.'),
  ).toBeTruthy()
  expect(mockSockets).toHaveLength(0)
  await value.view.unmount()
})

it('coalesces repeated inbox refreshes while one request is pending', async () => {
  mockParams = {}
  const item = { ...appointment, modality: 'IN_APP_CHAT', status: 'CONFIRMED' }
  const loaded = {
    items: [item],
    count: 1,
    generatedAt: eligibility.serverTime,
  }
  const updatedName = 'Chuyên gia sau khi tải lại'
  let finishRefresh!: (value: typeof loaded) => void
  mockList.mockResolvedValueOnce(loaded).mockReturnValue(
    new Promise((resolve) => {
      finishRefresh = resolve
    }),
  )
  const { view } = await route()
  await screen.findByRole('button', {
    name: `Mở phiên trò chuyện với ${item.specialistDisplayName}`,
  })
  const refresh = screen.getByRole('button', { name: 'Tải lại lịch hẹn' })
  await fireEvent.press(refresh)
  await fireEvent.press(refresh)
  expect(mockList).toHaveBeenCalledTimes(2)
  await act(async () => {
    finishRefresh({
      ...loaded,
      items: [{ ...item, specialistDisplayName: updatedName }],
    })
  })
  expect(
    await screen.findByRole('button', {
      name: `Mở phiên trò chuyện với ${updatedName}`,
    }),
  ).toBeOnTheScreen()
  await view.unmount()
})

it('keeps USER conversations on network refresh failure and clears them when access is lost', async () => {
  mockParams = {}
  const list = {
    items: [
      {
        ...appointment,
        modality: 'IN_APP_CHAT',
        status: 'CONFIRMED',
        specialistDisplayName: 'Chuyên gia đã tải',
      },
    ],
    count: 1,
    generatedAt: eligibility.serverTime,
  }
  mockList
    .mockResolvedValueOnce(list)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(list)
  const { client } = await route()
  const row = () => screen.getByRole('button', { name: /Chuyên gia đã tải/ })
  await screen.findByRole('button', { name: /Chuyên gia đã tải/ })
  const refresh = async () =>
    act(async () => {
      await client.invalidateQueries({
        queryKey: ['chat-appointments', user, 'USER'],
      })
    })
  await refresh()
  const retry = await screen.findByRole('button', { name: 'Thử tải lại' })
  expect(row()).toBeOnTheScreen()
  await fireEvent.press(retry)
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  mockList.mockRejectedValueOnce(
    new ApiError({ code: 'FORBIDDEN', status: 403, message: 'denied' }),
  )
  await refresh()
  await screen.findByRole('alert')
  expect(screen.queryByRole('button', { name: /Chuyên gia đã tải/ })).toBeNull()
  expect(screen.queryByText('Chưa có lịch tư vấn qua trò chuyện.')).toBeNull()
  mockList.mockRejectedValueOnce(new Error('offline'))
  await fireEvent.press(screen.getByRole('button', { name: 'Thử tải lại' }))
  await screen.findByRole('alert')
  expect(screen.queryByRole('button', { name: /Chuyên gia đã tải/ })).toBeNull()
  expect(screen.queryByText('Chưa có lịch tư vấn qua trò chuyện.')).toBeNull()
  mockList.mockRejectedValueOnce(
    new ApiError({ code: 'SERVER_ERROR', status: 500, message: 'down' }),
  )
  await fireEvent.press(screen.getByRole('button', { name: 'Thử tải lại' }))
  await screen.findByRole('alert')
  expect(screen.queryByRole('button', { name: /Chuyên gia đã tải/ })).toBeNull()
  mockList.mockResolvedValueOnce({
    items: [
      {
        ...appointment,
        id: uuid(),
        modality: 'IN_APP_CHAT',
        status: 'CONFIRMED',
        specialistDisplayName: 'Chuyên gia mới sau khi cấp lại quyền',
      },
    ],
    count: 1,
    generatedAt: eligibility.serverTime,
  })
  await fireEvent.press(screen.getByRole('button', { name: 'Thử tải lại' }))
  expect(
    await screen.findByRole('button', {
      name: /Chuyên gia mới sau khi cấp lại quyền/,
    }),
  ).toBeOnTheScreen()
  expect(screen.queryByRole('button', { name: /Chuyên gia đã tải/ })).toBeNull()
})

it('keeps USER conversations hidden after 401 and offline retry, then renders empty state on empty recovery', async () => {
  mockParams = {}
  mockList
    .mockResolvedValueOnce({
      items: [
        {
          ...appointment,
          modality: 'IN_APP_CHAT',
          status: 'CONFIRMED',
          specialistDisplayName: 'Chuyên gia đã tải',
        },
      ],
      count: 1,
      generatedAt: eligibility.serverTime,
    })
    .mockRejectedValueOnce(
      new ApiError({ code: 'UNAUTHORIZED', status: 401, message: 'expired' }),
    )
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({
      items: [],
      count: 0,
      generatedAt: eligibility.serverTime,
    })
  const { client, view } = await route()
  await screen.findByRole('button', { name: /Chuyên gia đã tải/ })
  await act(async () => {
    await client.invalidateQueries({
      queryKey: ['chat-appointments', user, 'USER'],
    })
  })
  await screen.findByRole('alert')
  expect(screen.queryByRole('button', { name: /Chuyên gia đã tải/ })).toBeNull()
  await fireEvent.press(screen.getByRole('button', { name: 'Thử tải lại' }))
  await screen.findByRole('alert')
  expect(screen.queryByRole('button', { name: /Chuyên gia đã tải/ })).toBeNull()
  expect(screen.queryByText('Chưa có lịch tư vấn qua trò chuyện.')).toBeNull()
  await fireEvent.press(screen.getByRole('button', { name: 'Thử tải lại' }))
  expect(
    await screen.findByText('Chưa có lịch tư vấn qua trò chuyện.'),
  ).toBeOnTheScreen()
  expect(screen.queryByRole('button', { name: /Chuyên gia đã tải/ })).toBeNull()
  await view.unmount()
})

it('binds selected appointment and specialist data and opens the same appointment summary', async () => {
  mockList.mockResolvedValue({
    items: [
      {
        ...appointment,
        id: appointmentId,
        specialistAccountId: specialist,
        specialistDisplayName: 'ThS. Tên thật từ lịch hẹn',
        status: 'COMPLETED',
      },
    ],
    count: 1,
    generatedAt: eligibility.serverTime,
  })
  jest.mocked(mockApi.eligibility).mockResolvedValue({
    ...eligibility,
    phase: 'COMPLETED',
    sessionOutcome: 'COMPLETED',
    subscribeAllowed: false,
    sendAllowed: false,
    checkInAllowed: false,
  })
  const value = await route()
  expect(await screen.findByText('ThS. Tên thật từ lịch hẹn')).toBeOnTheScreen()
  expect(await screen.findByText('Lo âu')).toBeOnTheScreen()
  expect(mockSpecialist).toHaveBeenCalledWith(specialist, {})
  await fireEvent.press(screen.getByRole('button', { name: /Xem tóm tắt/ }))
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/(user)/appointments',
    params: { appointmentId },
  })
  expect(screen.getByTestId('chat-send')).toBeDisabled()
  await value.view.unmount()
})

it('opens the specialist detail route from the shared read-only thread', async () => {
  mockSession = { subject: specialist, role: 'SPECIALIST' }
  jest.mocked(mockApi.eligibility).mockResolvedValue({
    ...eligibility,
    phase: 'COMPLETED',
    sessionOutcome: 'COMPLETED',
    subscribeAllowed: false,
    sendAllowed: false,
    checkInAllowed: false,
  })
  await route()

  expect(await screen.findByText('Người tham gia')).toBeOnTheScreen()
  await fireEvent.press(
    await screen.findByRole('button', { name: /Xem lịch hẹn/ }),
  )
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/(specialist)/appointments/[appointmentId]',
    params: { appointmentId },
  })
  expect(mockSpecialist).not.toHaveBeenCalled()
})
