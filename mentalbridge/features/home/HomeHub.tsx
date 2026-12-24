'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { hasPendingAnonymousClaim } from '@/features/assessment/api/anonymous-claim'
import { getCareProfile } from '@/features/assessment/api/browser-care'
import { ApiError } from '@/lib/api/api-error'
import type { HomeNextStep } from '@/features/assessment/api/care-contract'
import type { PublicResourceSummary } from '@/features/resources/api/browser-resources'
import { PlanEmotionCheckIn } from '@/features/emotion-check-in/PlanEmotionCheckIn'
import { Skeleton } from '@/components/ui/Skeleton'
import { useMamPageTarget } from '@/features/mam/use-mam-target'
import { useMamSuppress } from '@/features/mam/mam-suppression'
import { useMamAccountId } from '@/features/mam/MamDockSlot'
import { refreshCompanionState } from '@/features/mam/companion-state'
import HomeNextStepCard from './HomeNextStepCard'
import { HomeGreeting } from './HomeGreeting'
import { HomeEmotionSection } from './HomeEmotionSection'
import { HomeCheckInDialog } from './HomeCheckInDialog'
import { HomeClaimNotice } from './HomeClaimNotice'
import { HomeResources } from './HomeResources'
import { HomeUpcomingAppointment } from './HomeUpcomingAppointment'
import { HomeLookBackEntry } from './HomeLookBackEntry'
import { HomeReviewEntry } from './HomeReviewEntry'
import { HomeStressEntry } from '@/features/stress/HomeStressEntry'
import { HomeScreeningNotice } from './HomeScreeningNotice'
import { getHomeNextStep } from './browser-home-next-step'
import { homeDestination } from './home-destination'

type HomeState =
  | { phase: 'loading' }
  | { phase: 'error' }
  | {
      phase: 'ready'
      home: HomeNextStep
      destination?: string
      remaining?: number
      resourceCategory?: PublicResourceSummary['category']
    }

export function HomeLoading() {
  return (
    <section
      className="home-next-step home-loading"
      aria-label="Đang tải bước tiếp theo"
      aria-busy="true"
      data-page-motion="off"
    >
      <Skeleton
        className="home-skeleton"
        width="min(100%, 380px)"
        height="22px"
      />
      <div className="home-band-row">
        <Skeleton className="home-skeleton home-art" />
        <div className="home-band-copy">
          <Skeleton className="home-skeleton" width="160px" height="14px" />
          <Skeleton
            className="home-skeleton"
            width="min(100%, 420px)"
            height="34px"
          />
          <Skeleton
            className="home-skeleton"
            width="min(100%, 260px)"
            height="28px"
          />
        </div>
        <Skeleton
          className="home-skeleton home-band-cta-skeleton"
          width="170px"
          height="52px"
        />
      </div>
      <div className="sr-only" role="status">
        Đang tải bước tiếp theo…
      </div>
    </section>
  )
}

export function HomeHub() {
  const router = useRouter()
  // A pending "save my result" goes to the claim step once a Care profile exists; until then Care saves
  // nothing, so Home explains why and leads to the profile step of the screening flow.
  const [claimNeedsProfile, setClaimNeedsProfile] = useState(false)
  useEffect(() => {
    if (!hasPendingAnonymousClaim()) return
    let active = true
    void getCareProfile()
      .then((profile) => profile !== null)
      .catch((error: unknown) =>
        error instanceof ApiError && error.code === 'PROFILE_NOT_FOUND'
          ? false
          : // Any other failure: the claim step owns retry and error copy.
            true,
      )
      .then((hasProfile) => {
        if (!active) return
        if (hasProfile) router.replace('/assessment/anonymous/claim')
        else setClaimNeedsProfile(true)
      })
    return () => {
      active = false
    }
  }, [router])
  const search = useSearchParams()
  const planEmotion = ['occurrenceId', 'actionId', 'localDate'].some((key) =>
    search.has(key),
  )
  const query = search.toString()
  const [state, setState] = useState<HomeState>({ phase: 'loading' })
  const [attempt, setAttempt] = useState(0)
  // One journey entry at a time: the reassessment review wins when it exists.
  const [reviewExists, setReviewExists] = useState<boolean | null>(null)
  // Bumped when the check-in dialog saves, so the page's emotion week reloads.
  const [checkInVersion, setCheckInVersion] = useState(0)
  const accountId = useMamAccountId()
  // Another tab or device may have changed the focus or a lời hẹn since this tab cached the state.
  useEffect(() => {
    if (accountId) void refreshCompanionState(accountId)
  }, [accountId])

  useEffect(() => {
    const controller = new AbortController()
    void getHomeNextStep(controller.signal)
      .then(async (home) => {
        const context = await homeDestination(home)
        if (!controller.signal.aborted)
          setState({ phase: 'ready', home, ...context })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ phase: 'error' })
      })
    return () => controller.abort()
  }, [attempt, query])

  function reload() {
    // Preserve the saved mood acknowledgement while refreshing the next step.
    setAttempt((value) => value + 1)
  }

  const home = state.phase === 'ready' ? state.home : null
  const safety = home?.journey.nextAction === 'REVIEW_SAFETY_SUPPORT'
  const loading = state.phase === 'loading'
  // A safety Home keeps Mầm in her corner, still and silent (no lines, offers or looks), so she does not vanish
  // from the user's day; the crisis button and the safety card stay uncovered (owner 2026-11-30). The safety
  // result screen itself still hides her.
  useMamSuppress(safety)
  // Safety support and the emotion check-in are no-interrupt zones (ADR).
  useMamPageTarget(safety || planEmotion ? null : { kind: 'dashboard.page' })

  return (
    <div
      className="home-hub"
      data-home-motion={safety || loading ? 'off' : 'on'}
      data-page-motion={safety ? 'off' : undefined}
    >
      <HomeGreeting home={home} safety={safety} />
      {home && <HomeScreeningNotice journey={home.journey} />}
      <div className="home-primary-slot" data-page-motion="off">
        {planEmotion && !safety ? (
          <section
            className="home-emotion-origin"
            aria-label="Cảm xúc trong kế hoạch"
          >
            <PlanEmotionCheckIn onPersisted={reload} />
            <Link className="home-quiet-link" href="/dashboard">
              Về trang chính
            </Link>
          </section>
        ) : loading ? (
          <HomeLoading />
        ) : state.phase === 'error' ? (
          <section
            className="home-next-step home-error"
            aria-label="Bước tiếp theo"
          >
            <div className="home-eyebrow">Bước tiếp theo</div>
            <h2>Chưa tải được bước tiếp theo.</h2>
            <div role="alert">Bạn có thể thử lại sau một chút.</div>
            <button
              type="button"
              className="home-primary"
              onClick={() => {
                setState({ phase: 'loading' })
                reload()
              }}
            >
              Thử lại
            </button>
          </section>
        ) : (
          home && (
            <HomeNextStepCard
              home={home}
              destination={
                state.phase === 'ready' ? state.destination : undefined
              }
              remaining={state.phase === 'ready' ? state.remaining : undefined}
              resourceCategory={
                state.phase === 'ready' ? state.resourceCategory : undefined
              }
              onRetry={reload}
            />
          )
        )}
      </div>
      {/* At REVIEW_DUE the next-step card already leads to the look-back; a second card would compete with it. */}
      {home && !planEmotion && !safety && home.plan?.focus !== 'REVIEW_DUE' && (
        <HomeReviewEntry onResolved={setReviewExists} />
      )}
      {!planEmotion && (
        <HomeEmotionSection
          key={checkInVersion}
          onPersisted={reload}
          motionOff={safety}
        />
      )}
      {!loading && !planEmotion && !safety && (
        <HomeStressEntry accountId={accountId} />
      )}
      {home?.plan && !planEmotion && !safety && (
        <HomeCheckInDialog
          accountId={accountId}
          onPersisted={() => {
            setCheckInVersion((value) => value + 1)
            reload()
          }}
        />
      )}
      {claimNeedsProfile && <HomeClaimNotice />}
      <div className="home-secondary-row" data-page-motion="off">
        <HomeResources
          home={home}
          loading={loading}
          summonable={!safety && !planEmotion}
        />
        <HomeUpcomingAppointment summonable={!safety && !planEmotion} />
      </div>
      {/* Last, so it appearing after its lookups moves nothing above it. */}
      {home &&
        !planEmotion &&
        !safety &&
        home.plan?.focus !== 'REVIEW_DUE' &&
        reviewExists === false && <HomeLookBackEntry />}
    </div>
  )
}
