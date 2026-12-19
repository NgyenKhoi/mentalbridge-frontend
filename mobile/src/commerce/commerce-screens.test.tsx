import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { SubscriptionScreen } from './SubscriptionScreen'
import { EarningsScreen } from './EarningsScreen'
import type { CommerceApi } from './commerce-api'
import { decode } from '@/parity/contracts'

jest.mock('expo-router', () => ({ router: { back: jest.fn() } }))
jest.mock('@/auth/session-context', () => ({
  useSession: () => ({ session: { subject: 'owner', role: 'USER' } }),
}))
jest.mock('@/api/use-foreground-refresh', () => ({
  useForegroundRefresh: jest.fn(),
}))
jest.mock('react-native-qrcode-svg', () => ({
  __esModule: true,
  default: () => null,
}))
jest.mock('@/parity/use-owner-client', () => ({ useOwnerClient: jest.fn() }))
jest.mock('@/parity/feature-ui', () => {
  const actual = jest.requireActual('@/parity/feature-ui')
  const { Text, View } = jest.requireActual('react-native')
  return {
    ...actual,
    FeatureScreen: ({
      children,
      title,
      actions,
    }: {
      children: ReactNode
      title: string
      actions: ReactNode
    }) => (
      <View>
        <Text>{title}</Text>
        {actions}
        {children}
      </View>
    ),
  }
})
const id = '10000000-0000-4000-8000-000000000001',
  plus = '20000000-0000-4000-8000-000000000002',
  premium = '30000000-0000-4000-8000-000000000003'
const instant = '2026-11-29T12:00:00Z'
function service(planCode: 'FREE' | 'PLUS' | 'PREMIUM', planVersionId: string) {
  return {
    planVersionId,
    planCode,
    version: 'v1',
    displayName: planCode,
    currency: 'VND',
    priceVnd: planCode === 'FREE' ? 0 : 100000,
    billingPeriodMonths: 1,
    consultationCredits: planCode === 'FREE' ? 0 : 4,
    maxActiveReservations: planCode === 'FREE' ? 0 : 2,
    creditAllocationVnd: 25000,
    aiQuotaCode: 'test',
    supportPlanEnabled: planCode !== 'FREE',
    entitlements: [],
    allowedUpgrades: ['PLUS', 'PREMIUM'],
    effectiveFrom: instant,
  }
}
function apiFixture() {
  return {
    catalogue: jest.fn(async () =>
      decode('catalogue', {
        plans: [
          service('FREE', id),
          service('PLUS', plus),
          service('PREMIUM', premium),
        ],
        checkoutEnabled: true,
        paymentProvider: 'FAKE',
        generatedAt: instant,
      }),
    ),
    subscription: jest.fn(async () =>
      decode('subscription', {
        subscriptionId: null,
        planCode: 'FREE',
        status: 'NONE',
        currentPeriodStart: null,
        currentPeriodEnd: null,
        cancellationRequestedAt: null,
        paidAccessEndedAt: null,
        liveAppointmentId: null,
        liveSessionEndsAt: null,
        generatedAt: instant,
      }),
    ),
    payments: jest.fn(async () =>
      decode('payments', { items: [], count: 0, generatedAt: instant }),
    ),
    payment: jest.fn(),
    checkout: jest.fn(),
    cancel: jest.fn(),
    earnings: jest.fn(async () =>
      decode('earnings', {
        currency: 'VND',
        earningPolicyVersion: 'specialist-earning-v1',
        settlementHoldDays: 7,
        minimumWithdrawalVnd: 100000,
        payoutProvider: 'PAYOS',
        payoutAvailability: { mode: 'PAYOS', ready: true, reasonCode: null },
        generatedAt: instant,
        balance: {
          availableVnd: 200000,
          processingVnd: 0,
          paidVnd: 0,
          pendingSettlementVnd: 0,
        },
        destination: {
          id,
          provider: 'PAYOS',
          destinationType: 'BANK_ACCOUNT',
          displayHint: 'Bank •••1234',
          status: 'VERIFIED',
          usableForPayout: true,
          verifiedAt: instant,
        },
        earnings: [],
        payouts: [],
      }),
    ),
    banks: jest.fn(async () =>
      decode('banks', { items: [], generatedAt: instant }),
    ),
    saveDestination: jest.fn(),
    withdraw: jest.fn(),
  } satisfies CommerceApi
}
async function show(ui: ReactNode) {
  const cache = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  })
  await render(<QueryClientProvider client={cache}>{ui}</QueryClientProvider>)
}
it('confirms checkout explicitly and retries an uncertain request with the same key and plan', async () => {
  const api = apiFixture()
  api.checkout.mockRejectedValue(new Error('timeout'))
  await show(<SubscriptionScreen api={api} />)
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Chọn gói PLUS' }),
  )
  expect(api.checkout).not.toHaveBeenCalled()
  await fireEvent.press(
    screen.getByRole('button', { name: 'Tiếp tục thanh toán' }),
  )
  await waitFor(() => expect(api.checkout).toHaveBeenCalledTimes(1))
  expect(
    screen.getByRole('button', { name: 'Chọn gói PREMIUM' }),
  ).toBeDisabled()
  await fireEvent.press(
    screen.getByRole('button', { name: 'Tiếp tục thanh toán' }),
  )
  await waitFor(() => expect(api.checkout).toHaveBeenCalledTimes(2))
  expect(api.checkout.mock.calls[0]).toEqual(api.checkout.mock.calls[1])
})
it('lists the free plan benefits including the resource library', async () => {
  await show(<SubscriptionScreen api={apiFixture()} />)
  await screen.findByText(
    'Các công cụ tự chăm sóc để bạn hiểu mình hơn mỗi ngày.',
  )
  expect(screen.getByText('Thư viện tài nguyên tự chăm sóc')).toBeOnTheScreen()
})
it('keeps payment actions closed when the catalogue is unavailable', async () => {
  const api = apiFixture()
  api.catalogue.mockRejectedValue(new Error('unavailable'))
  await show(<SubscriptionScreen api={api} />)
  await screen.findByText('Chưa tải được thông tin gói.')
  expect(screen.queryByRole('button', { name: 'Chọn gói PLUS' })).toBeNull()
  expect(api.checkout).not.toHaveBeenCalled()
})
it('keeps real payout disabled for an unconfirmed current destination', async () => {
  const api = apiFixture(),
    original = await api.earnings()
  api.earnings.mockResolvedValue({
    ...original,
    destination: {
      ...original.destination!,
      status: 'PENDING_CONFIRMATION',
      usableForPayout: false,
    },
  })
  await show(<EarningsScreen api={api} />)
  expect(
    await screen.findByRole('button', { name: 'Yêu cầu rút tiền' }),
  ).toBeDisabled()
  expect(api.withdraw).not.toHaveBeenCalled()
})
it('requires payout confirmation and retries an uncertain withdrawal without changing destination', async () => {
  const api = apiFixture()
  api.withdraw.mockRejectedValue(new Error('timeout'))
  await show(<EarningsScreen api={api} />)
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Yêu cầu rút tiền' }),
  )
  expect(api.withdraw).not.toHaveBeenCalled()
  await fireEvent.press(
    screen.getByRole('button', { name: 'Xác nhận rút tiền' }),
  )
  await screen.findByRole('button', { name: 'Kiểm tra lại cùng yêu cầu' })
  expect(
    screen.getByRole('button', { name: 'Cập nhật nơi nhận tiền' }),
  ).toBeDisabled()
  await fireEvent.press(
    screen.getByRole('button', { name: 'Kiểm tra lại cùng yêu cầu' }),
  )
  await waitFor(() => expect(api.withdraw).toHaveBeenCalledTimes(2))
  expect(api.withdraw.mock.calls[0]).toEqual(api.withdraw.mock.calls[1])
})
