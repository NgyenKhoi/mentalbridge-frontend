import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import type { AxiosInstance } from 'axios'

import { AiConsentSection } from './AiConsentSection'

const mockBack = jest.fn()
const mockReplace = jest.fn()
let mockCanGoBack = true
jest.mock('expo-router', () => ({
  router: {
    back: () => mockBack(),
    replace: (href: string) => mockReplace(href),
    canGoBack: () => mockCanGoBack,
  },
  useFocusEffect: jest.fn(),
  usePathname: () => '/profile',
}))

const L1 = 'ai-processing-capstone-v2'
const L2 = 'ai-context-processing-capstone-v1'
const decision = (consentType: string, policyVersion: string) => ({
  decisionId: '20000000-0000-4000-8000-000000000001',
  consentType,
  policyVersion,
  granted: true,
  decidedAt: '2026-11-01T00:00:00Z',
})

function api(decisions: unknown[], post = jest.fn(async () => ({ data: {} }))) {
  const get = jest.fn(async (path: string) => ({
    data:
      path === '/api/v1/consents'
        ? { decisions }
        : { title: 'T', content: 'Nội dung thông tin' },
  }))
  return { client: { get, post } as unknown as AxiosInstance, get, post }
}

async function show(client: AxiosInstance, props: { returnTo?: string } = {}) {
  const queryClient = new QueryClient()
  return render(
    <QueryClientProvider client={queryClient}>
      <AiConsentSection client={client} subject="user-1" {...props} />
    </QueryClientProvider>,
  )
}

describe('AiConsentSection', () => {
  beforeEach(() => {
    mockCanGoBack = true
    jest.clearAllMocks()
  })

  it('shows both levels off and keeps the context level locked until chat AI is on', async () => {
    const { client } = api([])
    await show(client)
    expect(await screen.findByText('Mầm được dùng AI đến đâu')).toBeTruthy()
    expect(
      await screen.findByText(/Đang tắt — Mầm chưa trả lời bằng AI/),
    ).toBeTruthy()
    expect(
      screen.getByText('Bật “AI trò chuyện” trước, rồi mới bật được mục này.'),
    ).toBeTruthy()
    expect(screen.queryByTestId('ai-consent-back')).toBeNull()
  })

  it('turns a level on with one decision and off again', async () => {
    const { client, post } = api([])
    await show(client)
    await fireEvent.press(await screen.findByTestId('ai-consent-l1'))
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    expect(post).toHaveBeenLastCalledWith(
      '/api/v1/consent-decisions',
      { consentType: 'AI_PROCESSING', policyVersion: L1, granted: true },
      expect.objectContaining({ headers: expect.any(Object) }),
    )
    expect(
      await screen.findByText(/Đang bật — Mầm trả lời bằng AI/),
    ).toBeTruthy()
    await fireEvent.press(screen.getByTestId('ai-consent-l1'))
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    expect(post).toHaveBeenLastCalledWith(
      '/api/v1/consent-decisions',
      { consentType: 'AI_PROCESSING', policyVersion: L1, granted: false },
      expect.anything(),
    )
  })

  it('says so when a choice could not be saved and changes nothing', async () => {
    const { client } = api(
      [],
      jest.fn(async () => {
        throw new Error('down')
      }),
    )
    await show(client)
    await fireEvent.press(await screen.findByTestId('ai-consent-l1'))
    expect(
      await screen.findByText('Chưa lưu được lựa chọn. Bạn thử lại nhé.'),
    ).toBeTruthy()
    expect(
      await screen.findByText(/Đang tắt — Mầm chưa trả lời bằng AI/),
    ).toBeTruthy()
  })

  it('pauses the context level when chat AI is off and offers the way back', async () => {
    const { client } = api([decision('AI_CONTEXT_PROCESSING', L2)])
    await show(client, { returnTo: '/ai-companion' })
    expect(
      await screen.findByText(
        'Tạm dừng — bật lại “AI trò chuyện” để dùng tiếp.',
      ),
    ).toBeTruthy()
    await fireEvent.press(screen.getByTestId('ai-consent-back'))
    expect(mockBack).toHaveBeenCalledTimes(1)
    mockCanGoBack = false
    await fireEvent.press(screen.getByTestId('ai-consent-back'))
    expect(mockReplace).toHaveBeenCalledWith('/ai-companion')
  })

  it('shows no way back for a return path outside the app', async () => {
    const { client } = api([])
    await show(client, { returnTo: '//evil.example' })
    await screen.findByText('Mầm được dùng AI đến đâu')
    expect(screen.queryByTestId('ai-consent-back')).toBeNull()
  })

  it('offers a retry when the levels cannot be read', async () => {
    const get = jest.fn(async () => {
      throw new Error('down')
    })
    await show({ get, post: jest.fn() } as unknown as AxiosInstance)
    expect(
      await screen.findByText('Chưa tải được quyền AI của bạn.'),
    ).toBeTruthy()
    expect(screen.getByText('Chưa có lựa chọn nào bị thay đổi.')).toBeTruthy()
  })
})
