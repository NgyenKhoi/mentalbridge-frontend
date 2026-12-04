import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  browserSubscription,
  SubscriptionBrowserError,
} from '@/features/subscription/api/browser-client'
import type { PlanPayment } from '@/lib/consultation/billing-validation'
import PaymentPageContent from './PaymentPageContent'

// Reduced motion: state swaps are instant.
vi.mock('framer-motion', async (original) => ({
  ...(await original<typeof import('framer-motion')>()),
  useReducedMotion: () => true,
}))
const router = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}))
vi.mock('next/navigation', () => ({ useRouter: () => router }))
const feedback = vi.hoisted(() => ({
  confirm: vi.fn(),
  showActionToast: vi.fn(),
}))
vi.mock('@/components/ui/FeedbackProvider', () => ({
  useFeedback: () => feedback,
}))
vi.mock('@/features/subscription/api/browser-client', async (original) => ({
  ...(await original<
    typeof import('@/features/subscription/api/browser-client')
  >()),
  browserSubscription: {
    payment: vi.fn(),
    checkout: vi.fn(),
    cancelPayment: vi.fn(),
  },
}))

const farFuture = new Date(Date.now() + 3_600_000).toISOString()
const past = new Date(Date.now() - 5 * 60_000).toISOString()
const paymentId = 'aa100000-0000-4000-8000-000000000001'

function payment(overrides: Partial<PlanPayment> = {}): PlanPayment {
  return {
    paymentId,
    subscriptionId: 'aa100000-0000-4000-8000-000000000002',
    planVersionId: '62200000-0000-4000-8000-000000000002',
    planCode: 'PLUS',
    planVersion: 'sandbox-vnd-2026-10',
    pricingPolicyVersion: 'sandbox-full-price-v1',
    purpose: 'PURCHASE',
    provider: 'PAYOS',
    status: 'PENDING',
    terminalReason: null,
    amountVnd: 5000,
    currency: 'VND',
    qrCode:
      '00020101021238540010A00000072701240006970422011000000007860208QRIBFTTA5303704',
    bin: '970422',
    accountNumber: '0000000786',
    accountName: 'MENTALBRIDGE TEST',
    description: 'MB000786',
    amount: 5000,
    expiredAt: farFuture,
    expiresAt: farFuture,
    createdAt: '2026-10-10T00:00:00Z',
    paidAt: null,
    failedAt: null,
    ...overrides,
  }
}

const expiredPayment = (overrides: Partial<PlanPayment> = {}) =>
  payment({ expiredAt: past, expiresAt: past, ...overrides })

describe('PaymentPageContent', () => {
  beforeEach(() => {
    router.push.mockReset()
    router.replace.mockReset()
    router.refresh.mockReset()
    feedback.confirm.mockReset().mockResolvedValue(true)
    feedback.showActionToast.mockReset()
    vi.mocked(browserSubscription.payment)
      .mockReset()
      .mockResolvedValue(payment())
    vi.mocked(browserSubscription.checkout).mockReset()
    vi.mocked(browserSubscription.cancelPayment).mockReset()
  })

  it('shows the pending payment on its own page with a way back to the plans', async () => {
    render(<PaymentPageContent paymentId={paymentId} />)
    expect(
      await screen.findByRole('img', { name: /Mã QR chuyển khoản 5\.000đ/ }),
    ).toBeInTheDocument()
    expect(browserSubscription.payment).toHaveBeenCalledWith(paymentId)
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Thanh toán chuyển khoản',
      }),
    ).toHaveFocus()
    expect(
      screen.getByRole('link', { name: /Quay lại Gói dịch vụ/ }),
    ).toHaveAttribute('href', '/subscription')
    expect(
      screen.getByRole('button', { name: 'Hủy thanh toán' }),
    ).toBeInTheDocument()
  })

  it('says so plainly when the payment does not exist', async () => {
    vi.mocked(browserSubscription.payment).mockRejectedValue(
      new SubscriptionBrowserError(404, 'PAYMENT_NOT_FOUND', 'Not found.'),
    )
    render(<PaymentPageContent paymentId={paymentId} />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không tìm thấy giao dịch này.',
    )
    expect(screen.queryByRole('button', { name: /Thử lại/ })).toBeNull()
  })

  it('offers a retry when the payment cannot be loaded', async () => {
    const user = userEvent.setup()
    vi.mocked(browserSubscription.payment).mockRejectedValueOnce(
      new TypeError('Failed to fetch'),
    )
    render(<PaymentPageContent paymentId={paymentId} />)
    await user.click(await screen.findByRole('button', { name: /Thử lại/ }))
    expect(
      await screen.findByRole('img', { name: /Mã QR chuyển khoản/ }),
    ).toBeInTheDocument()
  })

  it('sends a pending payment without an in-app QR back to the plans', async () => {
    vi.mocked(browserSubscription.payment).mockResolvedValue(
      payment({ qrCode: null }),
    )
    render(<PaymentPageContent paymentId={paymentId} />)
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/subscription'),
    )
    expect(screen.queryByRole('img', { name: /Mã QR/ })).toBeNull()
  })

  it('returns to the plans with a notice once the cancellation is confirmed', async () => {
    const user = userEvent.setup()
    vi.mocked(browserSubscription.cancelPayment).mockResolvedValue(
      payment({ status: 'FAILED', terminalReason: 'CANCELLED' }),
    )
    render(<PaymentPageContent paymentId={paymentId} />)
    await user.click(
      await screen.findByRole('button', { name: 'Hủy thanh toán' }),
    )
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith('/subscription'),
    )
    expect(feedback.showActionToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Đã hủy thanh toán.', tone: 'success' }),
    )
  })

  it('stays on the page when the bank refuses the cancellation', async () => {
    const user = userEvent.setup()
    vi.mocked(browserSubscription.cancelPayment).mockRejectedValue(
      new SubscriptionBrowserError(409, 'PAYMENT_CANCEL_UNAVAILABLE', 'Busy.'),
    )
    render(<PaymentPageContent paymentId={paymentId} />)
    await user.click(
      await screen.findByRole('button', { name: 'Hủy thanh toán' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Chưa hủy được vì giao dịch có thể đang được ngân hàng xử lý/,
    )
    expect(router.push).not.toHaveBeenCalled()
    expect(feedback.showActionToast).not.toHaveBeenCalled()
  })

  it('keeps the payment when the confirmation is dismissed', async () => {
    const user = userEvent.setup()
    feedback.confirm.mockResolvedValue(false)
    render(<PaymentPageContent paymentId={paymentId} />)
    await user.click(
      await screen.findByRole('button', { name: 'Hủy thanh toán' }),
    )
    expect(browserSubscription.cancelPayment).not.toHaveBeenCalled()
    expect(router.push).not.toHaveBeenCalled()
  })

  it('takes the user to the plans after activation', async () => {
    const user = userEvent.setup()
    vi.mocked(browserSubscription.payment).mockResolvedValue(
      payment({ status: 'SUCCEEDED', paidAt: '2026-10-10T00:05:00Z' }),
    )
    render(<PaymentPageContent paymentId={paymentId} />)
    await user.click(
      await screen.findByRole('button', { name: 'Xem quyền lợi gói Plus' }),
    )
    expect(router.push).toHaveBeenCalledWith('/subscription')
    expect(router.refresh).toHaveBeenCalled()
  })

  describe('renewing an expired code', () => {
    async function renew() {
      const user = userEvent.setup()
      render(<PaymentPageContent paymentId={paymentId} />)
      await act(async () => {})
      await user.click(
        await screen.findByRole('button', { name: 'Tạo mã mới' }),
      )
    }

    it('closes the old code on the server, then opens the fresh payment page', async () => {
      vi.mocked(browserSubscription.payment)
        .mockResolvedValueOnce(expiredPayment())
        .mockResolvedValue(
          expiredPayment({ status: 'FAILED', terminalReason: 'EXPIRED' }),
        )
      vi.mocked(browserSubscription.checkout).mockResolvedValue(
        payment({ paymentId: 'aa100000-0000-4000-8000-000000000009' }),
      )
      await renew()
      await waitFor(() =>
        expect(router.replace).toHaveBeenCalledWith(
          '/subscription/payment/aa100000-0000-4000-8000-000000000009',
        ),
      )
      expect(browserSubscription.checkout).toHaveBeenCalledTimes(1)
      expect(browserSubscription.checkout).toHaveBeenCalledWith(
        payment().planVersionId,
        expect.stringMatching(/^subscription-/),
      )
    })

    it('shows success and creates no checkout when the re-read is SUCCEEDED', async () => {
      vi.mocked(browserSubscription.payment)
        .mockResolvedValueOnce(expiredPayment())
        .mockResolvedValue(
          expiredPayment({ status: 'SUCCEEDED', paidAt: past }),
        )
      await renew()
      expect(
        await screen.findByRole('heading', { name: 'Đã nhận thanh toán' }),
      ).toBeInTheDocument()
      expect(browserSubscription.checkout).not.toHaveBeenCalled()
    })

    it('does not create a checkout while the re-read is still PENDING', async () => {
      vi.mocked(browserSubscription.payment).mockResolvedValue(expiredPayment())
      await renew()
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Mã cũ đang được đóng',
      )
      expect(browserSubscription.checkout).not.toHaveBeenCalled()
    })

    it('does not create a checkout for a CHARGEBACK re-read', async () => {
      vi.mocked(browserSubscription.payment)
        .mockResolvedValueOnce(expiredPayment())
        .mockResolvedValue(expiredPayment({ status: 'CHARGEBACK' }))
      await renew()
      expect(
        await screen.findByRole('heading', {
          name: 'Giao dịch cần được đối soát',
        }),
      ).toBeInTheDocument()
      expect(browserSubscription.checkout).not.toHaveBeenCalled()
    })
  })
})
