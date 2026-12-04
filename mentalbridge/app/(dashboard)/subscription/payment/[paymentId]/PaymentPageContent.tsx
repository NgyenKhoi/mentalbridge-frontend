'use client'

import { ArrowLeft, RefreshCw } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { useFeedback } from '@/components/ui/FeedbackProvider'
import {
  browserSubscription,
  SubscriptionBrowserError,
} from '@/features/subscription/api/browser-client'
import PayosPaymentPanel from '@/features/subscription/components/PayosPaymentPanel'
import { friendlyError } from '@/features/subscription/friendly-error'
import { SERVICE_PACKAGE_LABELS } from '@/lib/consultation/consultation-validation'
import type { PlanPayment } from '@/lib/consultation/billing-validation'

const rise = (index: number) => ({ '--rise': index }) as CSSProperties

export default function PaymentPageContent({
  paymentId,
}: Readonly<{ paymentId: string }>) {
  const router = useRouter()
  const { showActionToast } = useFeedback()
  const [payment, setPayment] = useState<PlanPayment | null>(null)
  const [loadError, setLoadError] = useState<'missing' | 'failed' | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [renewing, setRenewing] = useState(false)
  const checkoutKey = useRef<string | null>(null)
  const title = useRef<HTMLHeadingElement>(null)

  // A new page: announce it by moving focus to its title.
  useEffect(() => {
    title.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    let active = true
    void browserSubscription
      .payment(paymentId)
      .then((next) => {
        if (!active) return
        // A pending payment without an in-app QR is handled on the plans page.
        if (next.status === 'PENDING' && !next.qrCode)
          router.replace('/subscription')
        else setPayment(next)
      })
      .catch((caught) => {
        if (!active) return
        setLoadError(
          caught instanceof SubscriptionBrowserError &&
            [400, 404].includes(caught.status)
            ? 'missing'
            : 'failed',
        )
      })
    return () => {
      active = false
    }
  }, [paymentId, attempt, router])

  // An expired code is replaced: close it on the server first, then create a fresh one.
  async function renew() {
    if (!payment) return
    setRenewing(true)
    setError('')
    try {
      const latest =
        payment.status === 'PENDING'
          ? await browserSubscription.payment(payment.paymentId)
          : payment
      if (latest.status === 'PENDING') {
        setError('Mã cũ đang được đóng. Vui lòng thử lại sau ít giây.')
        return
      }
      // Only a confirmed FAILED payment may be replaced; success/chargeback stay as the server says.
      if (latest.status !== 'FAILED') {
        setPayment(latest)
        return
      }
      checkoutKey.current ??= `subscription-${crypto.randomUUID()}`
      const fresh = await browserSubscription.checkout(
        payment.planVersionId,
        checkoutKey.current,
      )
      checkoutKey.current = null
      router.replace(`/subscription/payment/${fresh.paymentId}`)
    } catch (caught) {
      setError(friendlyError(caught))
    } finally {
      setRenewing(false)
    }
  }

  return (
    <div className="pay-page">
      <Link href="/subscription" className="pay-back pay-rise" style={rise(0)}>
        <ArrowLeft size={16} aria-hidden="true" /> Quay lại Gói dịch vụ
      </Link>
      <h1
        ref={title}
        tabIndex={-1}
        className="pay-page-title pay-rise"
        style={rise(1)}
      >
        Thanh toán chuyển khoản
      </h1>

      {error && (
        <p className="pay-error" role="alert">
          {error}
        </p>
      )}

      {payment ? (
        <PayosPaymentPanel
          key={payment.paymentId}
          payment={payment}
          planName={SERVICE_PACKAGE_LABELS[payment.planCode]}
          busy={renewing}
          onPayment={(next) => {
            setError('')
            setPayment(next)
          }}
          onBack={() => router.push('/subscription')}
          onRenew={() => void renew()}
          onActivated={() => {
            router.push('/subscription')
            // Entitlements changed: refetch what the shell cached.
            router.refresh()
          }}
          onCancelled={() => {
            showActionToast({ title: 'Đã hủy thanh toán.', tone: 'success' })
            router.push('/subscription')
          }}
        />
      ) : loadError ? (
        <div className="pay-notice pay-rise" style={rise(2)}>
          <p role="alert">
            {loadError === 'missing'
              ? 'Không tìm thấy giao dịch này.'
              : 'Không thể tải giao dịch lúc này. Vui lòng thử lại.'}
          </p>
          {loadError === 'failed' && (
            <button
              type="button"
              className="pay-secondary"
              onClick={() => {
                setLoadError(null)
                setAttempt((value) => value + 1)
              }}
            >
              <RefreshCw size={16} aria-hidden="true" /> Thử lại
            </button>
          )}
        </div>
      ) : (
        <div className="pay-notice" role="status" aria-busy="true">
          Đang tải giao dịch…
        </div>
      )}
    </div>
  )
}
