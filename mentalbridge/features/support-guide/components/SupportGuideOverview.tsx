'use client'

import Link from 'next/link'
import { RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import type {
  CombinedScreeningMeaning,
  GuidedJourney,
} from '@/features/assessment/api/care-contract'
import { MamAnLoadingState } from '@/features/assessment/components/MamAnLoadingState'
import {
  ensureCurrentSupportGuide,
  getGuidedJourney,
  getSupportGuide,
  getSupportGuideHistory,
} from '../api/browser-support-guide'
import type { SupportGuide } from '../api/support-guide-contract'
import GuideLoadError from './GuideLoadError'
import GuidedJourneySteps from './GuidedJourneySteps'
import SupportGuideCard, {
  type SupportGuideScorePair,
} from './SupportGuideCard'
import { guideContinuation, isCurrentJourneyGuide } from './guided-continuation'
import { useCurrentPlanReviewDue } from './useCurrentPlanReviewDue'
import { loadGuideMeaning, loadGuideScores } from './load-guide-scores'
import styles from './support-guide-overview.module.css'
import './support-guide.css'

async function currentGuide(
  journey: GuidedJourney,
  history: readonly SupportGuide[],
) {
  if (journey.supportGuideId) {
    return (
      history.find((item) => item.supportGuideId === journey.supportGuideId) ??
      (await getSupportGuide(journey.supportGuideId))
    )
  }
  return journey.episodeId ? ensureCurrentSupportGuide() : null
}

export default function SupportGuideOverview() {
  const [guide, setGuide] = useState<SupportGuide | null>(null)
  const [scores, setScores] = useState<SupportGuideScorePair | null>(null)
  const [meaning, setMeaning] = useState<CombinedScreeningMeaning | null>(null)
  const [journey, setJourney] = useState<GuidedJourney | null>(null)
  const [loading, setLoading] = useState(true)
  const [preparing, setPreparing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const planReviewDue = useCurrentPlanReviewDue(journey)

  // A retry keeps the error panel mounted so its busy state and focus survive.
  const load = useCallback(async (retry = false) => {
    if (!retry) {
      setLoading(true)
      setError(null)
    }
    const [historyResult, journeyResult] = await Promise.allSettled([
      getSupportGuideHistory(),
      getGuidedJourney(),
    ])
    if (
      historyResult.status === 'rejected' ||
      journeyResult.status === 'rejected'
    ) {
      setError(
        'Kết quả sàng lọc của bạn vẫn được lưu an toàn. Hãy thử lại sau giây lát.',
      )
      setLoading(false)
      return
    }
    let currentJourney = journeyResult.value
    let current: SupportGuide | null
    try {
      if (currentJourney.stage === 'GUIDE_REQUIRED') {
        setPreparing(true)
        setLoading(true)
      }
      current = await currentGuide(currentJourney, historyResult.value.items)
      if (currentJourney.stage === 'GUIDE_REQUIRED') {
        currentJourney = await getGuidedJourney()
      }
    } catch {
      setError(
        'Chưa thể chuẩn bị gợi ý hỗ trợ lúc này. Kết quả sàng lọc của bạn vẫn được lưu an toàn.',
      )
      setLoading(false)
      setPreparing(false)
      return
    }
    const shown = current ?? historyResult.value.items[0] ?? null
    // Resolve the whole card before committing it, so a retry never flashes a partial Guide.
    const [pair, savedMeaning] = shown
      ? await Promise.all([
          loadGuideScores(shown),
          loadGuideMeaning(
            shown,
            isCurrentJourneyGuide(currentJourney, shown)
              ? currentJourney.presentationEvaluationId
              : null,
          ),
        ])
      : [null, null]
    setJourney(currentJourney)
    setError(null)
    setGuide(shown)
    setScores(pair)
    setMeaning(savedMeaning)
    setPreparing(false)
    setLoading(false)
  }, [])

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timeout)
  }, [load])

  const isCurrent = guide !== null && isCurrentJourneyGuide(journey, guide)

  return (
    <div className={styles.page}>
      {loading ? (
        <MamAnLoadingState
          title={
            preparing
              ? 'Đang chuẩn bị gợi ý hỗ trợ của bạn…'
              : 'Đang tải gợi ý hỗ trợ của bạn…'
          }
          description="Mầm An đang đồng hành cùng bạn. Gợi ý và cặp kết quả đã lưu sẽ xuất hiện tại đây."
          preview="meaning"
        />
      ) : (
        <>
          {error &&
            (guide ? (
              <div className={styles.state} role="alert">
                <p>{error}</p>
                <button type="button" onClick={() => void load()}>
                  Thử lại
                </button>
              </div>
            ) : (
              <GuideLoadError message={error} onRetry={() => load(true)} />
            ))}
          {guide ? (
            <>
              {isCurrent && journey && (
                <GuidedJourneySteps
                  journey={journey}
                  onRetry={() => void load()}
                />
              )}
              {journey?.assessmentInProgress && (
                <div className={styles.contextRow}>
                  <Link href="/initial-check">
                    <RefreshCw aria-hidden="true" /> Tiếp tục bài sàng lọc đang
                    làm
                  </Link>
                </div>
              )}
              <SupportGuideCard
                guide={guide}
                headingLevel="h1"
                showOpenLink={false}
                scorePair={scores}
                meaning={meaning}
                continuation={
                  isCurrent && journey
                    ? guideContinuation(journey, guide, planReviewDue)
                    : undefined
                }
              />
              <nav className={styles.linkRow} aria-label="Xem thêm">
                <Link
                  href={
                    meaning
                      ? `/assessments/results/${meaning.supportEvaluationId}`
                      : '/assessments'
                  }
                >
                  {meaning
                    ? 'Xem kết quả sàng lọc liên kết'
                    : 'Xem lịch sử sàng lọc'}
                </Link>
                <Link href="/support-guides/history">Lịch sử gợi ý hỗ trợ</Link>
              </nav>
            </>
          ) : (
            !error && (
              <>
                <header data-user-page-header data-user-page-heading>
                  <span data-user-page-kicker>Hành trình 14 ngày</span>
                  <h1>Gợi ý hỗ trợ</h1>
                  <p>
                    Việc nên làm tiếp theo, dựa trên kết quả sàng lọc của bạn.
                  </p>
                </header>
                <section className={styles.empty}>
                  <h2>Với kết quả của mình, bạn nên làm gì tiếp theo?</h2>
                  <p>
                    Hoàn tất PHQ-9 và GAD-7 trong cùng lượt sàng lọc, gợi ý hỗ
                    trợ sẽ xuất hiện ngay sau phần kết quả.
                  </p>
                  <Link href="/initial-check">
                    {journey?.assessmentInProgress
                      ? 'Tiếp tục bài sàng lọc'
                      : 'Bắt đầu bài sàng lọc'}
                  </Link>
                </section>
              </>
            )
          )}
        </>
      )}
    </div>
  )
}
