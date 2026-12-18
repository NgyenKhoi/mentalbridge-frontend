import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'

import { mamGuideBus } from '@/mam/core/mam-guide'
import { setMamAccountId } from '@/mam/mam-account'

import { AiCompanionScreen } from './AiCompanionScreen'
import type { createCompanionApi } from './companion-api'

let mockParams: Record<string, string> = {}
const mockPush = jest.fn()
// A real navigator re-runs the focus callback each time the screen is shown again; the test calls it by hand.
let mockRefocus: (() => void) | undefined
jest.mock('expo-router', () => ({
  router: { push: (href: unknown) => mockPush(href), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/ai-companion',
  useFocusEffect: (callback: () => void) => {
    mockRefocus = callback
  },
}))

const SUBJECT = 'user-chat'
const ID = '11111111-1111-4111-8111-111111111111'
const NOW = '2026-11-27T01:00:00Z'
const conversation = (messages: unknown[] = []) => ({
  conversationId: ID,
  title: 'Trò chuyện',
  createdAt: NOW,
  messages,
})

const assistantMessage = (safetyReply?: true) => ({
  messageId: '33333333-3333-4333-8333-333333333333',
  role: 'ASSISTANT',
  content: 'MÃ¬nh nghe tháº¥y báº¡n.',
  createdAt: NOW,
  ...(safetyReply ? { safetyReply } : {}),
})

async function setup(
  authorize: jest.Mock = jest.fn().mockResolvedValue({ authorized: true }),
  messages: unknown[] = [],
) {
  const api = {
    list: jest.fn().mockResolvedValue(
      messages.length ? [{ conversationId: ID, title: 'TrÃ² chuyá»‡n', createdAt: NOW }] : [],
    ),
    create: jest.fn().mockResolvedValue(conversation()),
    detail: jest.fn().mockResolvedValue(conversation(messages)),
    send: jest.fn().mockResolvedValue({
      conversationId: ID,
      userMessageId: '22222222-2222-4222-8222-222222222222',
      assistantMessageId: '33333333-3333-4333-8333-333333333333',
      assistant: 'Mình đang nghe bạn.',
      createdAt: NOW,
      quota: {
        plan: 'FREE',
        policyVersion: 'companion-quota-v2',
        remaining: 5,
        resetAt: NOW,
        limitDisplayed: true,
      },
    }),
  }
  const consentApi = {
    authorization: authorize,
  }
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const view = await render(
    <QueryClientProvider client={client}>
      <AiCompanionScreen
        subject={SUBJECT}
        api={api as unknown as ReturnType<typeof createCompanionApi>}
        consentApi={consentApi}
      />
    </QueryClientProvider>,
  )
  return { api, view, consentApi }
}

describe('AiCompanionScreen and the Mầm guide', () => {
  beforeEach(() => {
    mockParams = {}
    setMamAccountId(SUBJECT)
  })
  afterEach(() => setMamAccountId(null))

  it('tells the guide a reply came, with the turn count and the plan', async () => {
    const heard: unknown[] = []
    const stop = mamGuideBus.subscribe((event) => heard.push(event))
    const { api } = await setup()
    await fireEvent.changeText(
      await screen.findByLabelText('Chia sẻ với AI Companion'),
      'Chào Mầm',
    )
    await waitFor(() =>
      expect(screen.getByLabelText('Gửi tin nhắn')).toBeEnabled(),
    )
    await fireEvent.press(screen.getByLabelText('Gửi tin nhắn'))
    await waitFor(() => expect(api.send).toHaveBeenCalledTimes(1))
    await waitFor(() =>
      expect(heard).toMatchObject([
        { type: 'chat-replied', userTurns: 1, plan: 'FREE' },
      ]),
    )
    stop()
  })

  it('opens the conversation with the opener the guide asked for, once consent is known', async () => {
    mockParams = { opening: 'FROM_JOURNAL' }
    const { api } = await setup()
    await waitFor(() => expect(api.create).toHaveBeenCalledWith('FROM_JOURNAL'))
    expect(api.create).toHaveBeenCalledTimes(1)
  })

  it('without the AI level it links to the profile instead of asking here, and opens once it is on', async () => {
    const authorize = jest
      .fn()
      .mockResolvedValueOnce({ authorized: false })
      .mockResolvedValue({ authorized: true })
    await setup(authorize)
    expect(
      await screen.findByText('Bật “AI trò chuyện” để Mầm trả lời'),
    ).toBeTruthy()
    expect(screen.queryByText('Đồng ý xử lý bằng AI')).toBeNull()
    await fireEvent.press(screen.getByTestId('ai-consent-link'))
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/(user)/profile',
      params: { section: 'ai-consent', returnTo: '/ai-companion' },
    })
    // Back from the profile the screen reads the level again; no restart.
    await act(async () => mockRefocus?.()) // the first focus, on mount
    await act(async () => mockRefocus?.()) // back from the profile
    await waitFor(() =>
      expect(
        screen.queryByText('Bật “AI trò chuyện” để Mầm trả lời'),
      ).toBeNull(),
    )
  })

  it('an ordinary visit creates nothing until the user sends', async () => {
    const { api } = await setup()
    await screen.findByLabelText('Chia sẻ với AI Companion')
    expect(api.create).not.toHaveBeenCalled()
  })

  it('shows the support action only for a server-marked safety reply', async () => {
    const { api } = await setup(undefined, [assistantMessage(true)])
    await waitFor(() => expect(api.detail).toHaveBeenCalled())
    expect(await screen.findByTestId('safety-reply-action')).toBeTruthy()
  })

  it('does not show support for an ordinary assistant reply', async () => {
    const { api } = await setup(undefined, [assistantMessage()])
    await waitFor(() => expect(api.detail).toHaveBeenCalled())
    await screen.findByText('MÃ¬nh nghe tháº¥y báº¡n.')
    expect(screen.queryByTestId('safety-reply-action')).toBeNull()
  })
})
