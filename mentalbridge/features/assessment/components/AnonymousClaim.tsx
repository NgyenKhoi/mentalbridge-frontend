'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { CloudOff, Loader2 } from 'lucide-react'

import { ApiError } from '@/lib/api/api-error'
import {
  claimAnonymousSession,
  claimTarget,
  clearPendingAnonymousClaim,
  hasPendingAnonymousClaim,
} from '@/features/assessment/api/anonymous-claim'

import './combined-meaning-card.css'
import './anonymous-screening.css'

type State = 'saving' | 'retry' | 'lost' | 'busy'

const messages: Record<Exclude<State, 'saving'>, string> = {
  retry: 'Chưa lưu được kết quả lúc này. Bạn thử lại nhé.',
  lost: 'Chưa lưu được kết quả vừa làm. Bạn hãy làm lại bài sàng lọc để lưu vào tài khoản.',
  busy: 'Bạn đang có một bài sàng lọc làm dở nên chưa lưu được kết quả vừa làm. Hãy hoàn thành bài đó trước.',
}

/** Runs once after sign-in, only when the user tapped "Tạo tài khoản để lưu kết quả" before. */
export default function AnonymousClaim() {
  const router = useRouter()
  const started = useRef(false)
  const [state, setState] = useState<State>('saving')

  const run = useCallback(async () => {
    try {
      const claim = await claimAnonymousSession()
      const target = claimTarget(claim)
      // PROFILE_REQUIRED keeps the marker: Home explains the wait and the profile step sends the user back here.
      if (target.kind !== 'profile') clearPendingAnonymousClaim()
      router.replace(
        target.kind === 'combined'
          ? `/assessments/results/${encodeURIComponent(target.evaluationId)}`
          : target.kind === 'profile'
            ? '/dashboard'
            : '/initial-check',
      )
    } catch (error) {
      const code = error instanceof ApiError ? error.code : ''
      const status = error instanceof ApiError ? error.status : undefined
      if (code === 'SCREENING_EPISODE_IN_PROGRESS') {
        clearPendingAnonymousClaim()
        setState('busy')
      } else if (status === 401 || status === 409 || status === 410) {
        clearPendingAnonymousClaim()
        setState('lost')
      } else setState('retry')
    }
  }, [router])

  useEffect(() => {
    if (started.current) return
    started.current = true
    // Deferred like AssessmentFlow: the first state change must not happen inside the effect body.
    window.setTimeout(() => {
      if (hasPendingAnonymousClaim()) void run()
      else router.replace('/dashboard')
    }, 0)
  }, [router, run])

  if (state === 'saving')
    return (
      <section className="anonymous-claim" data-state="saving">
        <span className="anonymous-claim-mark" aria-hidden="true">
          <Loader2 />
        </span>
        <p className="anonymous-claim-title" role="status">
          Đang lưu kết quả vào tài khoản của bạn…
        </p>
      </section>
    )
  return (
    <section
      className="anonymous-claim"
      data-state={state}
      aria-labelledby="claim-title"
    >
      <span className="anonymous-claim-mark" aria-hidden="true">
        <CloudOff />
      </span>
      <h1 id="claim-title" className="anonymous-claim-title">
        Kết quả chưa được lưu
      </h1>
      <p role="alert">{messages[state]}</p>
      <div className="anonymous-claim-actions">
        {state === 'retry' ? (
          <button
            className="combined-meaning-primary"
            type="button"
            onClick={() => {
              setState('saving')
              void run()
            }}
          >
            Thử lại
          </button>
        ) : (
          <Link className="combined-meaning-primary" href="/initial-check">
            Làm bài sàng lọc
          </Link>
        )}
        <Link className="combined-meaning-quiet" href="/dashboard">
          Về trang chính
        </Link>
      </div>
    </section>
  )
}
