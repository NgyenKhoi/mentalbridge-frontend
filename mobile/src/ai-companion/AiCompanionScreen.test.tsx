import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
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
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => mockParams,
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

async function setup() {
  const api = {
    list: jest.fn().mockResolvedValue([]),
    create: jest.fn().mockResolvedValue(conversation()),
    detail: jest.fn().mockResolvedValue(conversation()),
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
    authorization: jest.fn().mockResolvedValue({ authorized: true }),
    disclosure: jest.fn(),
    consent: jest.fn(),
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
  return { api, view }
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

  it('an ordinary visit creates nothing until the user sends', async () => {
    const { api } = await setup()
    await screen.findByLabelText('Chia sẻ với AI Companion')
    expect(api.create).not.toHaveBeenCalled()
  })
})
