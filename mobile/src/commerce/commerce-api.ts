import type { AxiosInstance } from 'axios'
import { z } from 'zod'
import {
  decode,
  validateCommand,
  type SaveDestination,
  type Responses,
} from '@/parity/contracts'

function validatedPayment(value: unknown) {
  const payment = decode('payment', value)
  const bounded = (value: string | null | undefined, max: number) =>
    value == null || value.length <= max
  if (
    (payment.amount != null && payment.amount !== payment.amountVnd) ||
    (payment.expiredAt != null &&
      Date.parse(payment.expiredAt) !== Date.parse(payment.expiresAt)) ||
    (payment.terminalReason != null && payment.status !== 'FAILED') ||
    !bounded(payment.qrCode, 1024) ||
    !bounded(payment.bin, 32) ||
    !bounded(payment.accountNumber, 64) ||
    !bounded(payment.accountName, 128)
  )
    throw new Error('INVALID_PAYMENT_TRANSFER')
  return payment
}

export function createCommerceApi(client: AxiosInstance) {
  const id = (value: string) => z.uuid().parse(value)
  return {
    async catalogue() {
      const catalogue = decode(
        'catalogue',
        (await client.get('/api/v1/service-plans')).data,
      )
      if (
        catalogue.plans.map((plan) => plan.planCode).join(',') !==
          'FREE,PLUS,PREMIUM' ||
        catalogue.plans.some((plan) =>
          plan.planCode === 'FREE'
            ? plan.priceVnd !== 0 ||
              plan.consultationCredits !== 0 ||
              plan.maxActiveReservations !== 0
            : plan.planCode === 'PLUS'
              ? plan.consultationCredits !== 4 ||
                plan.maxActiveReservations !== 2
              : plan.consultationCredits !== 10 ||
                plan.maxActiveReservations !== 4,
        )
      )
        throw new Error('INVALID_PLAN_ENTITLEMENTS')
      return catalogue
    },
    async subscription() {
      return decode(
        'subscription',
        (await client.get('/api/v1/subscriptions/current')).data,
      )
    },
    async payments() {
      const history = decode(
        'payments',
        (await client.get('/api/v1/payments')).data,
      )
      if (
        history.count !== history.items.length ||
        new Set(history.items.map((item) => item.paymentId)).size !==
          history.items.length
      )
        throw new Error('INVALID_PAYMENT_HISTORY')
      history.items.forEach(validatedPayment)
      return history
    },
    async payment(paymentId: string) {
      const result = validatedPayment(
        (await client.get(`/api/v1/payments/${id(paymentId)}`)).data,
      )
      if (result.paymentId !== paymentId) throw new Error('PAYMENT_MISMATCH')
      return result
    },
    async checkout(planVersionId: string, key: string) {
      const result = validatedPayment(
        (
          await client.post(
            '/api/v1/subscriptions/checkout',
            { planVersionId: id(planVersionId) },
            { headers: { 'Idempotency-Key': key }, timeout: 30000 },
          )
        ).data,
      )
      if (result.planVersionId !== planVersionId)
        throw new Error('PAYMENT_MISMATCH')
      return result
    },
    async cancel(subscriptionId: string, key: string) {
      const result = decode(
        'cancellation',
        (
          await client.post(
            `/api/v1/subscriptions/${id(subscriptionId)}/cancellation`,
            undefined,
            { headers: { 'Idempotency-Key': key }, timeout: 30000 },
          )
        ).data,
      )
      if (result.subscriptionId !== subscriptionId)
        throw new Error('SUBSCRIPTION_MISMATCH')
      return result
    },
    async earnings() {
      return decode(
        'earnings',
        (await client.get('/api/v1/specialist/earnings')).data,
      )
    },
    async banks() {
      return decode(
        'banks',
        (await client.get('/api/v1/specialist/payout-banks')).data,
      )
    },
    async saveDestination(body: SaveDestination) {
      validateCommand('consultation_SavePayoutDestination', body)
      return decode(
        'destination',
        (await client.put('/api/v1/specialist/payout-destination', body)).data,
      )
    },
    async withdraw(destinationId: string, key: string) {
      return decode(
        'earnings',
        (
          await client.post(
            '/api/v1/specialist/payouts',
            { destinationId: id(destinationId) },
            { headers: { 'Idempotency-Key': key }, timeout: 30000 },
          )
        ).data,
      )
    },
  }
}
export type CommerceApi = ReturnType<typeof createCommerceApi>
export type Payment = Responses['payment']
export function paymentLink(
  value: string | null | undefined,
  provider: 'MOMO' | 'PAYOS' | 'FAKE',
) {
  if (!value || provider === 'FAKE') return null
  try {
    const url = new URL(value)
    if (
      value.length > 2048 ||
      url.protocol !== 'https:' ||
      url.username ||
      url.password
    )
      return null
    const domain = provider === 'PAYOS' ? 'payos.vn' : 'momo.vn'
    return url.hostname === domain || url.hostname.endsWith('.' + domain)
      ? value
      : null
  } catch {
    return null
  }
}
