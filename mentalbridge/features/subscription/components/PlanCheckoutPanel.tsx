'use client'

import { ArrowRight, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { browserServiceCredits } from '@/features/service-credits/api/browser-client'
import PlanUpgradeContinue from '@/features/support-plan-access/PlanUpgradeContinue'
import {
  SERVICE_PACKAGE_LABELS,
  type ServiceCreditAccount,
} from '@/lib/consultation/consultation-validation'
import type {
  PaymentProvider,
  PlanCode,
  PlanPayment,
  ServicePlanCatalogue,
  ServicePlanVersion,
} from '@/lib/consultation/billing-validation'
import { browserSubscription } from '../api/browser-client'
import { friendlyError } from '../friendly-error'

const PLAN_COPY: Record<
  PlanCode,
  Readonly<{
    eyebrow: string
    description: (plan: ServicePlanVersion) => string
  }>
> = {
  FREE: {
    eyebrow: 'CƠ BẢN',
    description: () =>
      'Các công cụ tự chăm sóc và thư viện tài nguyên để bạn hiểu mình hơn mỗi ngày.',
  },
  PLUS: {
    eyebrow: 'ĐỒNG HÀNH',
    description: (plan) =>
      `Có kế hoạch hỗ trợ 14 ngày, ${plan.consultationCredits} buổi tư vấn với chuyên gia mỗi tháng và nhiều token AI hơn gói Cơ bản để trò chuyện với Mầm.`,
  },
  PREMIUM: {
    eyebrow: 'TOÀN DIỆN',
    description: (plan) =>
      `Dành cho bạn cần chuyên gia đồng hành sát hơn: ${plan.consultationCredits} buổi tư vấn mỗi tháng và nhiều token AI nhất để trò chuyện với Mầm.`,
  },
}

const FREE_PERKS = [
  'Bài sàng lọc và gợi ý hỗ trợ',
  'Nhật ký và check-in cảm xúc',
  'Trò chuyện với Mầm mỗi ngày',
  'Thư viện tài nguyên tự chăm sóc',
]

// Zero-valued API limits are omitted; a plan with nothing left shows the free perks.
function planPerks(plan: ServicePlanVersion): ReactNode[] {
  const perks: ReactNode[] = []
  if (plan.consultationCredits > 0)
    perks.push(
      <>
        <strong>{plan.consultationCredits} buổi tư vấn</strong> mỗi tháng
      </>,
    )
  if (plan.maxActiveReservations > 0)
    perks.push(
      <>
        Đặt trước tối đa <strong>{plan.maxActiveReservations} buổi</strong> cùng
        lúc
      </>,
    )
  if (plan.supportPlanEnabled) perks.push('Kế hoạch hỗ trợ cá nhân')
  // Paid plans raise the companion's daily AI token budget (journal-ai chat budget per plan).
  if (plan.planCode === 'PREMIUM')
    perks.push(
      <>
        <strong>Nhiều token AI nhất</strong> khi trò chuyện với Mầm
      </>,
    )
  else if (plan.planCode === 'PLUS')
    perks.push(
      <>
        <strong>Nhiều token AI hơn</strong> khi trò chuyện với Mầm
      </>,
    )
  return perks.length > 0 ? perks : FREE_PERKS
}

function formatVnd(value: number) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value)
}

const PROVIDER_LINE: Record<PaymentProvider, string> = {
  PAYOS: 'Thanh toán qua chuyển khoản ngân hàng (payOS).',
  MOMO: 'Thanh toán qua MoMo.',
  FAKE: 'Thanh toán thử, không trừ tiền thật.',
}

const PROVIDER_NAME: Record<PaymentProvider, string> = {
  PAYOS: 'payOS',
  MOMO: 'MoMo',
  FAKE: 'thanh toán thử',
}

// A pending payment the user can pay in the app: the server confirmed the QR.
const payableInApp = (payment: PlanPayment | null) =>
  payment?.status === 'PENDING' && !!payment.qrCode

async function fetchSubscriptionData() {
  const [catalogue, account, history] = await Promise.all([
    browserSubscription.catalogue(),
    browserServiceCredits.get(),
    browserSubscription.history(),
  ])
  return {
    catalogue,
    account,
    payment:
      history.items.find((item) => item.status === 'PENDING') ??
      history.items[0] ??
      null,
  }
}

function actionFor(
  plan: ServicePlanVersion,
  current: PlanCode,
  enabled: boolean,
  managed: boolean,
) {
  if (plan.planCode === 'FREE')
    return {
      label: current === 'FREE' ? 'Gói hiện tại' : 'Gói cơ bản',
      available: false,
    }
  if (plan.planCode === current)
    return { label: 'Gói hiện tại', available: false }
  if (current === 'PREMIUM' || (current === 'PLUS' && plan.planCode === 'PLUS'))
    return { label: 'Không áp dụng', available: false }
  if (!managed) return { label: 'Không áp dụng', available: false }
  if (!enabled) return { label: 'Thanh toán chưa mở', available: false }
  return {
    label:
      current === 'PLUS'
        ? `Nâng cấp lên ${SERVICE_PACKAGE_LABELS[plan.planCode]}`
        : `Chọn ${SERVICE_PACKAGE_LABELS[plan.planCode]}`,
    available: true,
  }
}

// A FAILED payment is announced only when this visit saw it in progress; an old failure present on load stays silent.
function track(seen: Set<string>, payment: PlanPayment | null) {
  if (payment && payment.status !== 'FAILED') seen.add(payment.paymentId)
  return payment
}

export default function PlanCheckoutPanel() {
  const router = useRouter()
  const [catalogue, setCatalogue] = useState<ServicePlanCatalogue | null>(null)
  const [account, setAccount] = useState<ServiceCreditAccount | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState<PlanCode | null>(null)
  const [error, setError] = useState('')
  const [payment, setPayment] = useState<PlanPayment | null>(null)
  const [seenPayments] = useState(() => new Set<string>())
  const checkoutIntent = useRef<{ planVersionId: string; key: string } | null>(
    null,
  )

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await fetchSubscriptionData()
      setCatalogue(result.catalogue)
      setAccount(result.account)
      setPayment(track(seenPayments, result.payment))
    } catch (caught) {
      setError(friendlyError(caught))
    } finally {
      setLoading(false)
    }
  }, [seenPayments])

  useEffect(() => {
    let active = true
    void fetchSubscriptionData()
      .then((result) => {
        if (!active) return
        setCatalogue(result.catalogue)
        setAccount(result.account)
        setPayment(track(seenPayments, result.payment))
      })
      .catch((caught) => {
        if (active) setError(friendlyError(caught))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [seenPayments])

  async function checkout(plan: ServicePlanVersion) {
    setSubmitting(plan.planCode)
    setError('')
    try {
      const intent =
        checkoutIntent.current?.planVersionId === plan.planVersionId
          ? checkoutIntent.current
          : {
              planVersionId: plan.planVersionId,
              key: `subscription-${crypto.randomUUID()}`,
            }
      checkoutIntent.current = intent
      const payment = await browserSubscription.checkout(
        plan.planVersionId,
        intent.key,
      )
      setPayment(track(seenPayments, payment))
      checkoutIntent.current = null
      if (payableInApp(payment))
        router.push(`/subscription/payment/${payment.paymentId}`)
      setSubmitting(null)
    } catch (caught) {
      setError(friendlyError(caught))
      setSubmitting(null)
    }
  }

  if (loading) {
    return (
      <section
        className="svc-comparison"
        aria-busy="true"
        aria-label="Đang tải các gói dịch vụ"
      >
        <div className="svc-tier-loading">
          Đang tải giá và quyền lợi từ hệ thống…
        </div>
      </section>
    )
  }

  if (!catalogue || !account) {
    return (
      <section className="svc-comparison svc-load-error">
        <p role="alert">{error}</p>
        <button type="button" onClick={() => void load()}>
          <RefreshCw size={16} aria-hidden="true" /> Thử lại
        </button>
      </section>
    )
  }

  return (
    <section
      id="subscription-plans"
      className="svc-comparison"
      aria-labelledby="subscription-plans-title"
    >
      <div className="svc-section-heading">
        <span className="svc-kicker">
          <ShieldCheck size={14} aria-hidden="true" /> CÁC GÓI DỊCH VỤ
        </span>
        <h2 id="subscription-plans-title">Chọn mức đồng hành phù hợp</h2>
        <p>{PROVIDER_LINE[catalogue.paymentProvider]}</p>
      </div>

      {payment &&
        (payment.status !== 'FAILED' ||
          seenPayments.has(payment.paymentId)) && (
          <div className="svc-price-note svc-checkout-feedback">
            <p role="status">
              {payment.status === 'SUCCEEDED'
                ? 'Giao dịch đã được xác nhận thành công.'
                : payment.status === 'FAILED'
                  ? 'Giao dịch chưa thành công. Quyền lợi không được kích hoạt từ giao dịch này.'
                  : payment.status === 'CHARGEBACK'
                    ? 'Giao dịch cần được đối soát lại.'
                    : payableInApp(payment)
                      ? 'Bạn có một thanh toán đang chờ.'
                      : 'Giao dịch đang chờ xác nhận. Chưa kích hoạt quyền lợi mới.'}
            </p>
            {payableInApp(payment) ? (
              <Link href={`/subscription/payment/${payment.paymentId}`}>
                Tiếp tục thanh toán
              </Link>
            ) : (
              payment.status === 'PENDING' && (
                <>
                  <button
                    type="button"
                    disabled={loading || submitting !== null}
                    onClick={() => void load()}
                  >
                    Kiểm tra trạng thái
                  </button>
                  {payment.checkoutUrl && (
                    <a href={payment.checkoutUrl} rel="noopener noreferrer">
                      Mở trang thanh toán của {PROVIDER_NAME[payment.provider]}
                    </a>
                  )}
                </>
              )
            )}
          </div>
        )}

      <PlanUpgradeContinue account={account} />

      {error && (
        <p className="svc-checkout-error" role="alert">
          {error}
        </p>
      )}

      <>
        <div className="svc-tiers">
          {catalogue.plans.map((plan) => {
            const action = actionFor(
              plan,
              account.packageCode,
              catalogue.checkoutEnabled,
              account.packageCode === 'FREE' || account.source === 'PAID',
            )
            const busy = submitting === plan.planCode
            return (
              <article
                key={plan.planVersionId}
                className={`svc-tier svc-tier-${plan.planCode.toLowerCase()}`}
              >
                {plan.planCode === 'PLUS' && (
                  <span className="svc-popular">PHỔ BIẾN</span>
                )}
                <div className="svc-tier-top">
                  <span>{PLAN_COPY[plan.planCode].eyebrow}</span>
                </div>
                <h3>{SERVICE_PACKAGE_LABELS[plan.planCode]}</h3>
                <p>{PLAN_COPY[plan.planCode].description(plan)}</p>
                <div className="svc-tier-price">
                  <strong>
                    {plan.priceVnd === 0
                      ? 'Miễn phí'
                      : formatVnd(plan.priceVnd)}
                  </strong>
                  {plan.priceVnd > 0 && <span>/ tháng</span>}
                </div>
                <ul className="svc-tier-facts">
                  {planPerks(plan).map((perk, index) => (
                    <li key={index}>
                      <CheckCircle2 size={17} aria-hidden="true" />{' '}
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={
                    !action.available ||
                    submitting !== null ||
                    payment?.status === 'PENDING'
                  }
                  aria-busy={busy}
                  onClick={() => void checkout(plan)}
                >
                  {busy ? 'Đang tạo giao dịch…' : action.label}
                  {action.available && !busy && (
                    <ArrowRight size={15} aria-hidden="true" />
                  )}
                </button>
              </article>
            )
          })}
        </div>

        <p className="svc-price-note">
          Buổi chưa dùng không cộng dồn sang tháng sau.
        </p>
      </>
    </section>
  )
}
