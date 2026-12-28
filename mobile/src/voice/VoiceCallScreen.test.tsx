import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import VoiceCallScreen from './VoiceCallScreen'

const mockApi = {
  eligibility: jest.fn(),
  disclosure: jest.fn(),
  consent: jest.fn(),
  saveConsent: jest.fn(),
}
let mockUuid = 0
jest.mock('expo-crypto', () => ({ randomUUID: () => `key-${++mockUuid}` }))
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({}),
}))
jest.mock('@/auth/session-context', () => ({
  useSession: () => ({ session: { subject: 'owner', role: 'USER' } }),
}))
jest.mock('./VoiceMedia', () => ({ __esModule: true, default: () => null }))
jest.mock('@/mam/core/mam-guide', () => ({ dispatchMamGuide: jest.fn() }))
jest.mock('@/parity/use-owner-client', () => ({ useOwnerClient: jest.fn() }))
jest.mock('./voice-api', () => ({
  ...jest.requireActual('./voice-api'),
  createVoiceApi: () => mockApi,
}))
jest.mock('@/parity/feature-ui', () => {
  const actual = jest.requireActual('@/parity/feature-ui')
  const { View } = jest.requireActual('react-native')
  return {
    ...actual,
    FeatureScreen: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  }
})

it('withdraw after a lost grant response sends granted=false with a new key', async () => {
  mockApi.eligibility.mockResolvedValue({
    eligible: false,
    state: 'VOICE_CONSENT_REQUIRED',
    availableSessionSeconds: 0,
    textContextHandoffEnabled: false,
  })
  mockApi.disclosure.mockResolvedValue({
    consentVersion: 'v1',
    disclosureText: 'Nội dung đồng ý',
  })
  mockApi.consent.mockResolvedValue({ current: true, granted: false })
  mockApi.saveConsent
    .mockRejectedValueOnce(new Error('response lost'))
    .mockResolvedValue({ current: true, granted: false })
  const client = new QueryClient()
  await render(
    <QueryClientProvider client={client}>
      <VoiceCallScreen />
    </QueryClientProvider>,
  )
  await fireEvent.press(await screen.findByText('Tôi đồng ý xử lý giọng nói'))
  await screen.findByText(
    'Chưa lưu được lựa chọn. Hãy kiểm tra lại trước khi bắt đầu gọi.',
  )
  // The server stored the grant; the next read shows it.
  mockApi.consent.mockResolvedValue({ current: true, granted: true })
  await fireEvent.press(screen.getByText('Kiểm tra lại quyền gọi'))
  await fireEvent.press(await screen.findByText('Tắt quyền xử lý giọng nói'))
  await screen.findByText('Đã tắt quyền xử lý giọng nói.')
  const [first, second] = mockApi.saveConsent.mock.calls
  expect(first).toEqual([{ consentVersion: 'v1', granted: true }, 'key-1'])
  expect(second?.[0]).toEqual({ consentVersion: 'v1', granted: false })
  expect(second?.[1]).not.toBe('key-1')
  client.clear()
})
