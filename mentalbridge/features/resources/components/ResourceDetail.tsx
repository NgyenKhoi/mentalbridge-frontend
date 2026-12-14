'use client'

import Link from 'next/link'
import { CircleAlert, CloudOff } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'

import { Dialog } from '@/components/ui/Dialog'
import { toApiError } from '@/lib/api/api-error'
import { reconcileResourceOccurrence } from '@/features/support-plan/api/browser-support-plan-actions'
import type { EmotionPlanOrigin } from '@/features/support-plan/emotion-plan-origin'
import {
  hasContentCompletion,
  reconcileTodayResourceCompletion,
  resolveResourcePlanOrigin,
} from '@/features/support-plan/resource-plan-origin'
import {
  guideReturnHref,
  type GuideReturnContext,
} from '@/features/support-guide/components/guided-continuation'

import {
  getResourceProgress,
  saveResourceProgress,
} from '../api/browser-resource-progress'
import {
  getResourceCatalogue,
  getResourceDetail,
  ResourceBrowserError,
  type PublicResourceDetail,
  type PublicResourceSummary,
} from '../api/browser-resources'
import {
  difficultyLabels,
  formatLabels,
  localDate,
  resourcePresentation,
} from '../model/resource-experience'
import { vietnameseVideoCues } from '../model/vietnamese-video-cues'
import { resourceInteraction } from '../model/resource-interactions'
import { structuredResourceContent } from '../model/structured-resource-content'
import { AnimatedResourceSticker } from './AnimatedResourceSticker'
import { BreathingResourceDetail } from './BreathingResourceDetail'
import { MindfulnessResourceDetail } from './MindfulnessResourceDetail'
import { ProblemSolvingResourceDetail } from './ProblemSolvingResourceDetail'
import { ProgressiveRelaxationResourceDetail } from './ProgressiveRelaxationResourceDetail'
import { SleepRoutineResourceDetail } from './SleepRoutineResourceDetail'
import { SmallStepsResourceDetail } from './SmallStepsResourceDetail'
import { dispatchMamEvent } from '@/features/mam/mam-events'
import { StretchResourceDetail } from './StretchResourceDetail'
import { PurposeShapedActions } from './PurposeShapedActions'
import { VietnameseCaptionedVideo } from './VietnameseCaptionedVideo'
import styles from './resource-detail.module.css'
import { ResourcePlanNotice, type ReconcileState } from './ResourcePlanNotice'

// Past the confirmation's close, so Mầm's host is back from "away" before she hears the completion.
const MAM_AFTER_CONFIRM_MS = 500

function safeHttpUrl(value: string | null | undefined) {
  if (!value) return null
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.toString()
      : null
  } catch {
    return null
  }
}

function videoEmbedUrl(value: string | null | undefined) {
  const safeUrl = safeHttpUrl(value)
  if (!safeUrl) return null
  const url = new URL(safeUrl)
  const host = url.hostname.replace(/^www\./, '')
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0]
    return id
      ? `https://www.youtube-nocookie.com/embed/${id}?cc_load_policy=0&rel=0&modestbranding=1&enablejsapi=1`
      : null
  }
  if (host === 'youtube.com' || host === 'm.youtube.com') {
    const id = url.pathname.startsWith('/embed/')
      ? url.pathname.split('/')[2]
      : url.searchParams.get('v')
    return id
      ? `https://www.youtube-nocookie.com/embed/${id}?cc_load_policy=0&rel=0&modestbranding=1&enablejsapi=1`
      : null
  }
  if (host === 'vimeo.com') {
    const id = url.pathname.split('/').filter(Boolean)[0]
    return id ? `https://player.vimeo.com/video/${id}` : null
  }
  return null
}

function isVideoResource(resource: PublicResourceDetail) {
  return (
    resource.interactionType === 'VIDEO_TRANSCRIPT' ||
    (!resource.interactionType && resource.category === 'VIDEO')
  )
}

function contentParagraphs(resource: PublicResourceDetail) {
  const structured = structuredResourceContent(resource)
  const reviewedParagraphs = [structured.overview].filter(
    (paragraph): paragraph is string => Boolean(paragraph),
  )
  if (reviewedParagraphs.length > 0) return reviewedParagraphs
  const paragraphs = resource.contentBody
    ?.split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
  return paragraphs?.length ? paragraphs : [resource.summary]
}

type PracticeCue = Readonly<{
  id: string
  label: string
  seconds: number
  start: number
  end: number
}>

type PracticeSessionDraft = Readonly<{
  practiceSessionId: string
  practiceStartedAt: string
}>

function newPracticeSession(): PracticeSessionDraft {
  return {
    practiceSessionId: crypto.randomUUID(),
    practiceStartedAt: new Date().toISOString(),
  }
}

function practiceTimeline(
  phases: readonly { id: string; label: string; seconds?: number }[],
  totalSeconds: number,
) {
  if (phases.length === 0 || totalSeconds <= 0) return []
  const explicitSeconds = phases.reduce(
    (total, phase) => total + (phase.seconds ?? 0),
    0,
  )
  const missingCount = phases.filter((phase) => !phase.seconds).length
  const sharedSeconds =
    missingCount > 0
      ? Math.max(1, (totalSeconds - explicitSeconds) / missingCount)
      : 0
  let boundary = 0
  return phases.map((phase) => {
    const seconds = phase.seconds ?? sharedSeconds
    const start = boundary
    boundary += seconds
    return { ...phase, seconds, start, end: boundary } as PracticeCue
  })
}

function practiceCueForElapsed(
  timeline: readonly PracticeCue[],
  elapsed: number,
) {
  const cycleSeconds = timeline.at(-1)?.end ?? 0
  if (cycleSeconds <= 0) return null
  const cycleElapsed = elapsed % cycleSeconds
  const index = timeline.findIndex(
    (cue) => cycleElapsed >= cue.start && cycleElapsed < cue.end,
  )
  const resolvedIndex = index >= 0 ? index : timeline.length - 1
  const cue = timeline[resolvedIndex]
  return {
    cue,
    index: resolvedIndex,
    cycle: Math.floor(elapsed / cycleSeconds) + 1,
    remainingSeconds: Math.max(1, Math.ceil(cue.end - cycleElapsed)),
  }
}

function practiceDurationLabel(seconds: number) {
  const rounded = Math.round(seconds)
  const minutes = Math.floor(rounded / 60)
  const remainingSeconds = rounded % 60
  if (minutes === 0) return `${remainingSeconds} giây`
  if (remainingSeconds === 0) return `${minutes} phút`
  return `${minutes} phút ${remainingSeconds} giây`
}

type Props = Readonly<{
  resourceId: string
  /** Exact plan return, carrying the occurrence the user left from. */
  supportPlanReturnHref?: string
  supportPlanOrigin?: EmotionPlanOrigin
  returnSupportGuideId?: string
  returnGuideContext?: GuideReturnContext
  activityDate?: string
  contentVersion?: string
}>

type LoadResult = Readonly<{
  requestKey: string
  state: 'success' | 'not-found' | 'error'
  resource?: PublicResourceDetail
}>

type ProgressLoadResult = Readonly<{
  requestKey: string
  state: 'ready' | 'error'
}>

export default function ResourceDetail({
  resourceId,
  supportPlanReturnHref,
  supportPlanOrigin,
  returnSupportGuideId,
  returnGuideContext,
  activityDate,
  contentVersion,
}: Props) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(activityDate ?? '')
    ? (activityDate as string)
    : localDate()
  const requestKey = `${resourceId}:${contentVersion ?? ''}:${date}`
  const reconcileKey = `${requestKey}:${supportPlanOrigin?.occurrenceId ?? ''}`
  const [result, setResult] = useState<LoadResult>()
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [catalogueResult, setCatalogueResult] = useState<{
    requestKey: string
    items: PublicResourceSummary[]
    unavailable: boolean
  }>()
  const [progressResult, setProgressResult] = useState<ProgressLoadResult>()
  const [progressRetryCount, setProgressRetryCount] = useState(0)
  const [completedActionIds, setCompletedActionIds] = useState<string[]>([])
  const [status, setStatus] = useState<'IN_PROGRESS' | 'COMPLETED'>(
    'IN_PROGRESS',
  )
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [reconciliation, setReconciliation] = useState<{
    contextKey: string
    state: ReconcileState
  }>()
  const [noOriginVersion, setNoOriginVersion] = useState<string | null>(null)
  const reconcileState =
    reconciliation?.contextKey === reconcileKey ? reconciliation.state : 'idle'
  const [reward, setReward] = useState(false)
  const [quizOpen, setQuizOpen] = useState(false)
  const [completionConfirmation, setCompletionConfirmation] = useState<
    string[] | null
  >(null)
  // Mầm hears a completion only once its confirmation has closed: an open modal sends her away and drops her answer.
  const [mamDonePending, setMamDonePending] = useState(false)
  useEffect(() => {
    if (!mamDonePending || completionConfirmation) return
    const timer = window.setTimeout(() => {
      setMamDonePending(false)
      dispatchMamEvent({ type: 'resource-done' })
    }, MAM_AFTER_CONFIRM_MS)
    return () => window.clearTimeout(timer)
  }, [mamDonePending, completionConfirmation])
  const [quizAnswers, setQuizAnswers] = useState({ watched: '', next: '' })
  const [quizMessage, setQuizMessage] = useState('')
  const [activeSection, setActiveSection] = useState('summary')
  const [visitedSections, setVisitedSections] = useState<string[]>(['summary'])
  const [videoSeekRequest, setVideoSeekRequest] = useState<{
    seconds: number
    key: number
  } | null>(null)
  const [timer, setTimer] = useState<number | null>(null)
  const [timerRunning, setTimerRunning] = useState(false)
  const [recordingPracticeSession, setRecordingPracticeSession] =
    useState(false)
  const timerRef = useRef<number | null>(null)
  const practiceSessionRef = useRef<PracticeSessionDraft | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    void getResourceDetail(resourceId, contentVersion, controller.signal)
      .then((resource) => {
        if (active) setResult({ requestKey, state: 'success', resource })
      })
      .catch((error: unknown) => {
        if (
          !active ||
          (error instanceof Error && error.name === 'AbortError')
        ) {
          return
        }
        setResult({
          requestKey,
          state:
            error instanceof ResourceBrowserError && error.status === 404
              ? 'not-found'
              : 'error',
        })
      })

    void getResourceCatalogue(controller.signal, 'vi-VN')
      .then((catalogue) => {
        if (active) {
          setCatalogueResult({
            requestKey,
            items: catalogue.unavailable ? [] : catalogue.items,
            unavailable: Boolean(catalogue.unavailable),
          })
        }
      })
      .catch(() => {
        if (active) {
          setCatalogueResult({ requestKey, items: [], unavailable: true })
        }
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [contentVersion, date, loadAttempt, requestKey, resourceId])

  useEffect(() => {
    let active = true
    void getResourceProgress(date, date)
      .then((progress) => {
        if (!active) return
        const saved = progress.find((entry) => entry.resourceId === resourceId)
        setCompletedActionIds(saved?.completedActionIds ?? [])
        setStatus(saved?.status ?? 'IN_PROGRESS')
        setProgressResult({ requestKey, state: 'ready' })
      })
      .catch(() => {
        if (active) setProgressResult({ requestKey, state: 'error' })
      })
    return () => {
      active = false
    }
  }, [date, progressRetryCount, requestKey, resourceId])

  const loadState = result?.requestKey === requestKey ? result.state : 'loading'
  const resource =
    result?.requestKey === requestKey ? result.resource : undefined
  const catalogue =
    catalogueResult?.requestKey === requestKey ? catalogueResult.items : []
  const catalogueUnavailable =
    catalogueResult?.requestKey === requestKey && catalogueResult.unavailable
  const progressLoadState =
    progressResult?.requestKey === requestKey ? progressResult.state : 'loading'
  const progressReady = progressLoadState === 'ready'
  const interaction = useMemo(
    () => (resource ? resourceInteraction(resource) : null),
    [resource],
  )
  const isFeaturedBreathing =
    resource?.id === '00000000-0000-4000-8000-000000000201' ||
    resource?.interactionType === 'BREATHING_PACER' ||
    (interaction?.mode === 'breathing' &&
      resource?.title.trim().toLocaleLowerCase('vi-VN').includes('thở chậm')) ||
    resource?.title.trim().toLocaleLowerCase('vi-VN').includes('thở chậm')
  const isFeaturedMindfulness =
    resource?.id === '00000000-0000-4000-8000-000000000222' ||
    resource?.title
      .trim()
      .toLocaleLowerCase('vi-VN')
      .includes('nhận biết hiện tại')
  const isFeaturedStretch =
    resource?.id === '00000000-0000-4000-8000-000000000218' ||
    resource?.interactionType === 'STRETCH_SEQUENCE' ||
    resource?.title.trim().toLocaleLowerCase('vi-VN').includes('giãn cơ')
  const isFeaturedProgressiveRelaxation =
    resource?.id === '00000000-0000-4000-8000-000000000215' ||
    resource?.id === '00000000-0000-4000-8000-000000000216' ||
    resource?.interactionType === 'PROGRESSIVE_RELAXATION' ||
    resource?.title.trim().toLocaleLowerCase('vi-VN').includes('thả lỏng cơ') ||
    resource?.title.trim().toLocaleLowerCase('vi-VN').includes('thư giãn cơ')
  const isFeaturedSleep =
    resource?.id === '00000000-0000-4000-8000-000000000207' ||
    resourceId === 'sleep-routine' ||
    resource?.title.trim().toLocaleLowerCase('vi-VN').includes('nhịp ngủ') ||
    resource?.title.trim().toLocaleLowerCase('vi-VN').includes('giấc ngủ')
  const isProblemSolving =
    resource?.id === '00000000-0000-4000-8000-000000000209' ||
    resource?.id === '00000000-0000-4000-8000-000000000219' ||
    resourceId === 'problem-solving' ||
    resource?.title
      .trim()
      .toLocaleLowerCase('vi-VN')
      .includes('giải quyết một vấn đề')
  const isSmallSteps =
    resource?.id === '00000000-0000-4000-8000-000000000208' ||
    resource?.id === '00000000-0000-4000-8000-000000000104' ||
    resourceId === 'small-steps' ||
    Boolean(
      resource?.title
        .trim()
        .toLocaleLowerCase('vi-VN')
        .includes('hành động nhỏ') ||
      resource?.title
        .trim()
        .toLocaleLowerCase('vi-VN')
        .includes('hoạt động nhỏ'),
    )
  const totalPracticeSeconds = isFeaturedBreathing
    ? 300
    : (interaction?.durationSeconds ?? 0)
  const requiredActions = useMemo(
    () => interaction?.actions.map((action) => action.id) ?? [],
    [interaction],
  )
  const completionPercent =
    status === 'COMPLETED'
      ? 100
      : requiredActions.length === 0
        ? 0
        : Math.round(
            (completedActionIds.filter((id) => requiredActions.includes(id))
              .length /
              requiredActions.length) *
              100,
          )

  useEffect(() => {
    if (!resource || typeof IntersectionObserver === 'undefined') return
    const sectionIds = [
      'summary',
      interaction?.mode === 'video'
        ? 'watch'
        : interaction?.mode === 'breathing' || interaction?.mode === 'timed'
          ? 'practice'
          : 'content',
      'actions',
      'source',
    ]
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (left, right) => right.intersectionRatio - left.intersectionRatio,
          )[0]
        if (!visible?.target.id) return
        setActiveSection(visible.target.id)
        setVisitedSections((current) =>
          current.includes(visible.target.id)
            ? current
            : [...current, visible.target.id],
        )
      },
      { rootMargin: '-22% 0px -58% 0px', threshold: [0.08, 0.35, 0.6] },
    )
    for (const id of sectionIds) {
      const section = document.getElementById(id)
      if (section) observer.observe(section)
    }
    return () => observer.disconnect()
  }, [interaction?.mode, resource])

  const reconcilePlanProgress = useCallback(async () => {
    if (!resource || !supportPlanOrigin) return
    const setReconcileState = (state: ReconcileState) =>
      setReconciliation({ contextKey: reconcileKey, state })
    setReconcileState('pending')
    try {
      const occurrence = await resolveResourcePlanOrigin(
        supportPlanOrigin,
        resource.id,
        contentVersion ?? resource.contentVersion,
      )
      if (!occurrence) {
        setReconcileState('idle')
        return
      }
      if (occurrence.state === 'COMPLETED') {
        setReconcileState(
          hasContentCompletion(occurrence) ? 'recorded' : 'done',
        )
        return
      }
      const recorded = await reconcileResourceOccurrence(
        occurrence.occurrenceId,
        occurrence.version,
      )
      // Only the saved Care response can confirm the plan activity.
      setReconcileState(hasContentCompletion(recorded) ? 'recorded' : 'done')
    } catch (error: unknown) {
      const problem = toApiError(error)
      if (problem.status === 409 && problem.code === 'OCCURRENCE_NOT_OPEN') {
        try {
          const occurrence = await resolveResourcePlanOrigin(
            supportPlanOrigin,
            resource.id,
            contentVersion ?? resource.contentVersion,
          )
          setReconcileState(
            occurrence && hasContentCompletion(occurrence)
              ? 'recorded'
              : 'done',
          )
        } catch {
          setReconcileState('unavailable')
        }
        return
      }
      setReconcileState(
        problem.status === 412
          ? 'stale'
          : problem.status === 409
            ? 'missing'
            : 'unavailable',
      )
    }
  }, [contentVersion, reconcileKey, resource, supportPlanOrigin])

  const reconcileWithoutOrigin = useCallback(
    async (version: string) => {
      if (!resource) return
      setReconciliation({ contextKey: reconcileKey, state: 'pending' })
      const result = await reconcileTodayResourceCompletion(
        resource.id,
        version,
      )
      setReconciliation({
        contextKey: reconcileKey,
        state:
          result === 'recorded'
            ? 'recorded'
            : result === 'not-recorded'
              ? 'missing'
              : result === 'stale'
                ? 'stale'
                : result === 'unavailable'
                  ? 'unavailable'
                  : 'idle',
      })
    },
    [reconcileKey, resource],
  )

  const persistProgress = useCallback(
    async (
      nextActions: string[],
      nextStatus: 'IN_PROGRESS' | 'COMPLETED',
      practice?: PracticeSessionDraft & {
        practiceDurationSeconds?: number
      },
    ) => {
      if (!resource || !progressReady || saving) return false
      // Mầm hears only the move to completed: a re-save of a finished resource (an unchecked action, another
      // practice round) is not a completion.
      const wasCompleted = status === 'COMPLETED'
      setSaving(true)
      setMessage('')
      try {
        const saved = await saveResourceProgress(resource.id, date, {
          status: nextStatus,
          completedActionIds: nextActions,
          resourceVersion: contentVersion ?? resource.contentVersion,
          ...practice,
        })
        setCompletedActionIds(saved.completedActionIds)
        setStatus(saved.status)
        window.dispatchEvent(new CustomEvent('mb:resource-progress-updated'))
        if (saved.status === 'COMPLETED') {
          setReward(true)
          if (!wasCompleted) setMamDonePending(true)
        }
        if (saved.status === 'COMPLETED' || practice?.practiceDurationSeconds) {
          if (supportPlanOrigin) await reconcilePlanProgress()
          else {
            setNoOriginVersion(saved.contentVersion)
            await reconcileWithoutOrigin(saved.contentVersion)
          }
        }
        return true
      } catch {
        setMessage('Chưa thể lưu tiến độ. Bạn thử lại sau một chút nhé.')
        return false
      } finally {
        setSaving(false)
      }
    },
    [
      contentVersion,
      date,
      progressReady,
      reconcilePlanProgress,
      reconcileWithoutOrigin,
      resource,
      saving,
      status,
      supportPlanOrigin,
    ],
  )

  useEffect(() => {
    if (timer === null || !timerRunning) return
    timerRef.current = window.setTimeout(() => {
      if (timer <= 1) {
        setTimer(isFeaturedBreathing ? 0 : null)
        setTimerRunning(false)
        if (isFeaturedBreathing) return
        const practice = practiceSessionRef.current
        practiceSessionRef.current = null
        void persistProgress(
          [...requiredActions],
          'COMPLETED',
          practice
            ? {
                ...practice,
                practiceDurationSeconds: interaction?.durationSeconds,
              }
            : undefined,
        )
        return
      }
      setTimer(timer - 1)
    }, 1000)
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [
    interaction?.durationSeconds,
    isFeaturedBreathing,
    persistProgress,
    requiredActions,
    timer,
    timerRunning,
  ])

  const backHref = supportPlanReturnHref
    ? supportPlanReturnHref
    : returnSupportGuideId
      ? guideReturnHref(returnSupportGuideId, returnGuideContext)
      : '/resources'
  const backLabel = supportPlanReturnHref
    ? 'Quay lại kế hoạch hỗ trợ'
    : returnSupportGuideId
      ? 'Quay lại gợi ý hỗ trợ'
      : 'Quay lại Tài nguyên'

  const planNotice =
    supportPlanReturnHref || reconcileState !== 'idle' ? (
      <ResourcePlanNotice
        state={reconcileState}
        returnHref={supportPlanReturnHref ?? '/support-plan'}
        onRetry={() => {
          if (supportPlanOrigin) void reconcilePlanProgress()
          else if (noOriginVersion) void reconcileWithoutOrigin(noOriginVersion)
        }}
      />
    ) : null

  if (loadState === 'loading') {
    return (
      <div className={styles.page} aria-busy="true">
        <section className={styles.state} role="status">
          <span className={styles.loader} aria-hidden="true" />
          <h1>Đang chuẩn bị nội dung…</h1>
          <p>Một khoảng nhỏ dành cho bạn sắp sẵn sàng.</p>
        </section>
      </div>
    )
  }

  if (loadState !== 'success' || !resource) {
    const notFound = loadState === 'not-found'
    const fromGuide = Boolean(returnSupportGuideId)
    return (
      <div className={styles.page}>
        <section className={styles.state} role="alert">
          <span className={styles.stateIcon} aria-hidden="true">
            {notFound ? <CloudOff /> : <CircleAlert />}
          </span>
          <h1>
            {notFound
              ? fromGuide
                ? 'Bài tập này không còn mở được'
                : 'Không tìm thấy tài nguyên'
              : 'Tài nguyên này tạm thời chưa tải được'}
          </h1>
          <p>
            {notFound
              ? fromGuide
                ? 'Nội dung đã được cập nhật hoặc ngừng phát hành. Gợi ý hỗ trợ của bạn vẫn được giữ nguyên.'
                : 'Nội dung có thể đã được lưu trữ hoặc không còn trong thời gian phát hành.'
              : 'Tiến độ đã lưu của bạn vẫn an toàn. Vui lòng thử lại sau.'}
          </p>
          {!notFound && (
            <button
              type="button"
              className={styles.backButton}
              onClick={() => {
                setResult(undefined)
                setLoadAttempt((attempt) => attempt + 1)
              }}
            >
              Thử lại
            </button>
          )}
          <Link
            className={notFound ? styles.backButton : styles.stateLink}
            href={backHref}
          >
            {backLabel}
          </Link>
        </section>
      </div>
    )
  }

  const loadedResource = resource
  const meta = resourcePresentation(resource)
  const paragraphs = contentParagraphs(resource)
  const structured = structuredResourceContent(resource)
  const midpoint = Math.max(1, Math.ceil(paragraphs.length / 2))
  const externalUrl = safeHttpUrl(resource.externalUrl)
  const sourceUrl = safeHttpUrl(resource.sourceUrl)
  const embedUrl = videoEmbedUrl(resource.externalUrl ?? resource.sourceUrl)
  const resourceIndex = catalogue.findIndex((item) => item.id === resource.id)
  const previous = resourceIndex > 0 ? catalogue[resourceIndex - 1] : undefined
  const next =
    resourceIndex >= 0 && resourceIndex < catalogue.length - 1
      ? catalogue[resourceIndex + 1]
      : undefined
  const isBreathing = interaction?.mode === 'breathing'
  const isTimed = interaction?.mode === 'timed'
  const isPractice = isBreathing || isTimed
  const configuredPhases = interaction?.actions ?? []
  const elapsed = timer === null ? 0 : totalPracticeSeconds - timer
  const practiceCues = practiceTimeline(configuredPhases, totalPracticeSeconds)
  const activePracticeCue =
    timer === null ? null : practiceCueForElapsed(practiceCues, elapsed)
  const practiceCycleSeconds = practiceCues.at(-1)?.end ?? 0
  const practiceCycles =
    practiceCycleSeconds > 0
      ? Math.max(1, Math.ceil(totalPracticeSeconds / practiceCycleSeconds))
      : 1
  const progressStyle = {
    '--resource-progress': `${completionPercent}%`,
  } as CSSProperties

  async function toggleAction(actionId: string) {
    if (
      loadedResource.repeatability === 'REPEATABLE' &&
      (status !== 'COMPLETED' || recordingPracticeSession) &&
      practiceSessionRef.current === null
    ) {
      practiceSessionRef.current = newPracticeSession()
    }
    const nextActions = completedActionIds.includes(actionId)
      ? completedActionIds.filter((id) => id !== actionId)
      : [...completedActionIds, actionId]
    if (status === 'COMPLETED' && !recordingPracticeSession) {
      await persistProgress(nextActions, 'COMPLETED')
      return
    }
    const complete = requiredActions.every((id) => nextActions.includes(id))
    if (complete) {
      setCompletionConfirmation(nextActions)
      return
    }
    await persistProgress(
      nextActions,
      status === 'COMPLETED' ? 'COMPLETED' : 'IN_PROGRESS',
    )
  }

  async function markComplete() {
    if (interaction?.mode === 'video') {
      if (!completedActionIds.includes('video-viewed')) {
        const saved = await persistProgress(
          [...completedActionIds, 'video-viewed'],
          'IN_PROGRESS',
        )
        if (!saved) return
      }
      setQuizOpen(true)
      return
    }
    if (
      loadedResource.repeatability === 'REPEATABLE' &&
      practiceSessionRef.current === null
    ) {
      practiceSessionRef.current = newPracticeSession()
    }
    setCompletionConfirmation([...requiredActions])
  }

  async function confirmCompletion() {
    if (!completionConfirmation) return
    const practice =
      loadedResource.repeatability === 'REPEATABLE'
        ? (practiceSessionRef.current ?? newPracticeSession())
        : undefined
    const saved = await persistProgress(
      completionConfirmation,
      'COMPLETED',
      practice &&
        interaction?.mode === 'breathing' &&
        loadedResource.title.trim().toLocaleLowerCase('vi-VN') ===
          'thở chậm trong 5 phút'
        ? {
            ...practice,
            practiceDurationSeconds:
              timer === null
                ? totalPracticeSeconds
                : totalPracticeSeconds - timer,
          }
        : practice,
    )
    if (saved) {
      practiceSessionRef.current = null
      setRecordingPracticeSession(false)
      setCompletionConfirmation(null)
    }
  }

  function startAnotherPractice() {
    practiceSessionRef.current = newPracticeSession()
    setRecordingPracticeSession(true)
    setCompletedActionIds([])
  }

  async function submitQuiz() {
    if (quizAnswers.watched !== 'complete' || quizAnswers.next !== 'gentle') {
      setQuizMessage(
        'Mình chưa thể đánh dấu hoàn thành. Hãy xem lại phần chính rồi thử lại nhé.',
      )
      return
    }
    setQuizMessage('')
    await persistProgress([...requiredActions], 'COMPLETED')
    setQuizOpen(false)
  }

  function reviewVideoAt(seconds: number) {
    setQuizOpen(false)
    setVideoSeekRequest({ seconds, key: Date.now() })
    setActiveSection('watch')
    window.setTimeout(() => {
      const watchSection = document.getElementById('watch')
      if (typeof watchSection?.scrollIntoView !== 'function') return

      watchSection.scrollIntoView({
        block: 'start',
        behavior:
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'auto'
            : 'smooth',
      })
    }, 0)
  }

  const completedRequiredCount = requiredActions.filter((id) =>
    completedActionIds.includes(id),
  ).length
  const tocItems = [
    { id: 'summary', label: 'Tóm tắt' },
    interaction?.mode === 'video'
      ? { id: 'watch', label: 'Xem video' }
      : isPractice
        ? { id: 'practice', label: 'Thực hành' }
        : { id: 'content', label: 'Nội dung' },
    { id: 'actions', label: 'Các bước nhỏ' },
    { id: 'source', label: 'Nguồn tham khảo' },
  ]

  function sectionCompleted(sectionId: string) {
    if (!progressReady) return false
    if (status === 'COMPLETED') return true
    if (sectionId === 'watch') {
      return completedActionIds.includes('video-viewed')
    }
    if (sectionId === 'actions') {
      return (
        requiredActions.length > 0 &&
        requiredActions.every((id) => completedActionIds.includes(id))
      )
    }
    return visitedSections.includes(sectionId) && sectionId !== activeSection
  }

  if (isFeaturedSleep) {
    return (
      <SleepRoutineResourceDetail
        resource={resource}
        date={date}
        backHref={backHref}
        backLabel={backLabel}
        status={status}
        progressLoadState={progressLoadState}
        saving={saving}
        message={message}
        planNotice={planNotice}
        onRetryProgress={() => {
          setMessage('')
          setProgressResult(undefined)
          setProgressRetryCount((count) => count + 1)
        }}
        onConfirmCompletion={() => {
          const actionsToComplete =
            requiredActions.length > 0
              ? requiredActions
              : ['video-viewed', 'routine-completed']
          return persistProgress([...actionsToComplete], 'COMPLETED')
        }}
      />
    )
  }

  if (isFeaturedProgressiveRelaxation) {
    return (
      <ProgressiveRelaxationResourceDetail
        resource={resource}
        date={date}
        backHref={backHref}
        backLabel={backLabel}
        embedUrl={embedUrl}
        status={status}
        progressLoadState={progressLoadState}
        saving={saving}
        message={message}
        planNotice={planNotice}
        onRetryProgress={() => {
          setMessage('')
          setProgressResult(undefined)
          setProgressRetryCount((count) => count + 1)
        }}
        onMarkViewed={() => {
          const viewedAction = requiredActions[0] ?? 'video-viewed'
          return completedActionIds.includes(viewedAction)
            ? Promise.resolve(true)
            : persistProgress(
                [...completedActionIds, viewedAction],
                'IN_PROGRESS',
              )
        }}
        onConfirmCompletion={() => {
          const actionsToComplete =
            requiredActions.length > 0
              ? requiredActions
              : ['video-viewed', 'video-reflected']
          return persistProgress([...actionsToComplete], 'COMPLETED')
        }}
      />
    )
  }

  if (isProblemSolving) {
    return (
      <ProblemSolvingResourceDetail
        resource={resource}
        backHref={backHref}
        backLabel={backLabel}
        status={status}
        progressLoadState={progressLoadState}
        saving={saving}
        message={message}
        planNotice={planNotice}
        planCompletionRecorded={reconcileState === 'recorded'}
        onRetryProgress={() => {
          setMessage('')
          setProgressResult(undefined)
          setProgressRetryCount((count) => count + 1)
        }}
        onRecord={(watchedSeconds) =>
          persistProgress([...requiredActions], 'COMPLETED', {
            ...newPracticeSession(),
            practiceDurationSeconds: Math.round(watchedSeconds),
          })
        }
      />
    )
  }

  if (isSmallSteps) {
    return (
      <SmallStepsResourceDetail
        resource={resource}
        backHref={backHref}
        backLabel={backLabel}
        status={status}
        progressLoadState={progressLoadState}
        saving={saving}
        message={message}
        planNotice={planNotice}
        onRetryProgress={() => {
          setMessage('')
          setProgressResult(undefined)
          setProgressRetryCount((count) => count + 1)
        }}
        onRecord={(watchedSeconds) =>
          persistProgress([...requiredActions], 'COMPLETED', {
            ...newPracticeSession(),
            practiceDurationSeconds: Math.round(watchedSeconds),
          })
        }
        onConfirmCompletion={() =>
          persistProgress([...requiredActions], 'COMPLETED')
        }
      />
    )
  }

  if (isFeaturedStretch) {
    return (
      <StretchResourceDetail
        resource={resource}
        backHref={backHref}
        backLabel={backLabel}
        status={status}
        progressLoadState={progressLoadState}
        saving={saving}
        message={message}
        planNotice={planNotice}
        onRetryProgress={() => {
          setMessage('')
          setProgressResult(undefined)
          setProgressRetryCount((count) => count + 1)
        }}
        onRecord={(watchedSeconds) =>
          persistProgress([...requiredActions], 'COMPLETED', {
            ...newPracticeSession(),
            practiceDurationSeconds: Math.round(watchedSeconds),
          })
        }
      />
    )
  }

  if (isFeaturedBreathing) {
    return (
      <BreathingResourceDetail
        resource={resource}
        backHref={backHref}
        backLabel={backLabel}
        durationSeconds={totalPracticeSeconds}
        timer={timer}
        timerRunning={timerRunning}
        phase={activePracticeCue}
        inhaleSeconds={practiceCues[0]?.seconds ?? 4}
        exhaleSeconds={practiceCues.at(-1)?.seconds ?? 6}
        cycleSeconds={practiceCycleSeconds}
        status={status}
        progressLoadState={progressLoadState}
        onRetryProgress={() => {
          setMessage('')
          setProgressResult(undefined)
          setProgressRetryCount((count) => count + 1)
        }}
        saving={saving}
        message={message}
        planNotice={planNotice}
        confirmationOpen={completionConfirmation !== null}
        onConfirmationOpenChange={(open) => {
          if (!open && !saving) setCompletionConfirmation(null)
        }}
        onStartPause={() => {
          if (timer === null || timer === 0) {
            setTimer(totalPracticeSeconds)
            practiceSessionRef.current = newPracticeSession()
          }
          setTimerRunning((running) => !running)
        }}
        onConfirm={() => void markComplete()}
        onConfirmCompletion={() => void confirmCompletion()}
      />
    )
  }

  if (isFeaturedMindfulness) {
    return (
      <MindfulnessResourceDetail
        resource={resource}
        actions={interaction?.mode === 'steps' ? interaction.actions : []}
        backHref={backHref}
        backLabel={backLabel}
        status={status}
        progressLoadState={progressLoadState}
        saving={saving}
        message={message}
        planNotice={planNotice}
        confirmationOpen={completionConfirmation !== null}
        onConfirmationOpenChange={(open) => {
          if (!open && !saving) setCompletionConfirmation(null)
        }}
        onRetryProgress={() => {
          setMessage('')
          setProgressResult(undefined)
          setProgressRetryCount((count) => count + 1)
        }}
        onConfirm={() => void markComplete()}
        onConfirmCompletion={() => void confirmCompletion()}
      />
    )
  }

  return (
    <div className={styles.page}>
      <article
        className={`${styles.article} ${isVideoResource(resource) ? styles.videoArticle : ''}`}
      >
        <div
          className={
            isVideoResource(resource) ? styles.videoStickyHeader : undefined
          }
        >
          <nav className={styles.breadcrumb} aria-label="Đường dẫn">
            <Link href={backHref}>{backLabel}</Link>
            {isVideoResource(resource) && (
              <>
                <span aria-hidden="true">›</span>
                <span>Video</span>
              </>
            )}
            <span aria-hidden="true">›</span>
            <span aria-current="page">{resource.title}</span>
          </nav>

          <header
            className={`${styles.hero} ${styles[`accent${meta.accent}`]}`}
          >
            <div className={styles.cover} aria-hidden="true">
              <AnimatedResourceSticker variant={meta.sticker} size="large" />
              <i>✦</i>
            </div>
            <div className={styles.heroCopy}>
              <div className={styles.badges}>
                <span>{formatLabels[meta.format]}</span>
                <span>{difficultyLabels[meta.difficulty]}</span>
                <span>◷ {meta.minutes} phút</span>
              </div>
              <h1>{resource.title}</h1>
              <p>{resource.summary}</p>
              {!progressReady && (
                <div className={styles.progressUnavailable} role="status">
                  {progressLoadState === 'loading'
                    ? 'Đang tải tiến độ đã lưu của bạn…'
                    : 'Chưa tải được tiến độ đã lưu. Bạn vẫn có thể đọc nội dung; hãy tải lại trang trước khi ghi nhận hoàn thành.'}
                </div>
              )}
              {!isVideoResource(resource) && (
                <button
                  type="button"
                  className={styles.completeButton}
                  disabled={!progressReady || saving || status === 'COMPLETED'}
                  onClick={() => void markComplete()}
                >
                  {!progressReady
                    ? 'Chưa thể ghi nhận tiến độ'
                    : status === 'COMPLETED'
                      ? '✓ Đã hoàn thành'
                      : saving
                        ? 'Đang lưu…'
                        : 'Đánh dấu hoàn thành'}
                </button>
              )}
              {isVideoResource(resource) && progressReady && (
                <div
                  className={styles.progressOverview}
                  role="progressbar"
                  aria-label="Tiến độ resource"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={completionPercent}
                >
                  <span>
                    <i style={{ width: `${completionPercent}%` }} />
                  </span>
                  <small>
                    {completionPercent}% · {completedRequiredCount}/
                    {requiredActions.length} mục hoàn thành
                  </small>
                </div>
              )}
            </div>
            {progressReady && (
              <div className={styles.progressCard} style={progressStyle}>
                <div>
                  <strong>{completionPercent}%</strong>
                  <span>tiến độ</span>
                </div>
              </div>
            )}
          </header>
        </div>

        <div className={styles.layout}>
          <aside className={styles.toc} aria-label="Mục lục">
            <strong>Mục lục</strong>
            {tocItems.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className={activeSection === item.id ? styles.activeToc : ''}
                aria-current={
                  activeSection === item.id ? 'location' : undefined
                }
                onClick={() => {
                  setActiveSection(item.id)
                  setVisitedSections((current) =>
                    current.includes(item.id) ? current : [...current, item.id],
                  )
                }}
              >
                <span>{item.label}</span>
                {sectionCompleted(item.id) && (
                  <b aria-label="Đã hoàn thành">✓</b>
                )}
              </a>
            ))}
          </aside>

          <div className={styles.body}>
            <section id="summary" className={styles.contentSection}>
              <span className={styles.eyebrow}>Tóm tắt dịu dàng</span>
              <h2>Điều bạn cần biết</h2>
              {paragraphs.slice(0, midpoint).map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              {structured.whenUseful && (
                <aside className={styles.callout}>
                  <span aria-hidden="true">✦</span>
                  <div>
                    <strong>Khi nào nội dung này có thể hữu ích?</strong>
                    <p>{structured.whenUseful}</p>
                  </div>
                </aside>
              )}
              {structured.keyIdeas.length > 0 && (
                <div className={styles.keyIdeas}>
                  <strong>Những ý chính</strong>
                  <ul>
                    {structured.keyIdeas.map((idea) => (
                      <li key={idea}>{idea}</li>
                    ))}
                  </ul>
                </div>
              )}
              {structured.steps.length > 0 && (
                <div className={styles.structuredSteps}>
                  <strong>Hướng dẫn từng bước</strong>
                  <ol>
                    {structured.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}
              {structured.cautions.length > 0 && (
                <aside className={styles.cautions}>
                  <strong>Lưu ý an toàn</strong>
                  <ul>
                    {structured.cautions.map((caution) => (
                      <li key={caution}>{caution}</li>
                    ))}
                  </ul>
                </aside>
              )}
              {structured.nextStep && (
                <p className={styles.nextStep}>
                  <strong>Bước tiếp theo:</strong> {structured.nextStep}
                </p>
              )}
              <aside className={styles.callout}>
                <span aria-hidden="true">🌱</span>
                <p>
                  Không cần làm mọi thứ cùng lúc. Một ý hữu ích hoặc một nhịp
                  thở chậm cũng đã là tiến bộ.
                </p>
              </aside>
            </section>

            {isVideoResource(resource) && (
              <section id="watch" className={styles.contentSection}>
                <span className={styles.eyebrow}>Xem và suy ngẫm</span>
                <h2>Dành vài phút cho nội dung này</h2>
                {embedUrl ? (
                  <VietnameseCaptionedVideo
                    embedUrl={embedUrl}
                    title={resource.title}
                    cues={vietnameseVideoCues(
                      resource.externalUrl ?? resource.sourceUrl,
                    )}
                    seekRequest={videoSeekRequest}
                  />
                ) : externalUrl ? (
                  <a
                    className={styles.externalButton}
                    href={externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Mở video từ nguồn đã duyệt <span aria-hidden="true">↗</span>
                  </a>
                ) : (
                  <div className={styles.inlineEmpty}>
                    Video đang được cập nhật. Bạn vẫn có thể đọc phần tóm tắt.
                  </div>
                )}
              </section>
            )}

            {isPractice && (
              <section id="practice" className={styles.practiceSection}>
                <div>
                  <span className={styles.eyebrow}>Thực hành tương tác</span>
                  <h2>{interaction?.heading}</h2>
                  <p>
                    {isBreathing
                      ? 'Ngồi hoặc đứng ở tư thế dễ chịu. Không cần hít thật sâu; dừng lại nếu bạn thấy không thoải mái.'
                      : 'Chọn nhịp vừa sức. Bạn có thể tạm dừng, bỏ qua một bước hoặc kết thúc sớm.'}
                  </p>
                  <button
                    type="button"
                    disabled={
                      !progressReady || saving || totalPracticeSeconds <= 0
                    }
                    onClick={() => {
                      if (timer === null) {
                        setTimer(totalPracticeSeconds)
                        practiceSessionRef.current = newPracticeSession()
                      }
                      setTimerRunning((running) => !running)
                    }}
                  >
                    {timer === null
                      ? `Bắt đầu ${totalPracticeSeconds} giây`
                      : timerRunning
                        ? 'Tạm dừng'
                        : 'Tiếp tục'}
                  </button>
                </div>
                <div
                  className={`${styles.breathOrb} ${isBreathing && timerRunning ? styles.isBreathing : ''}`}
                  aria-live="polite"
                >
                  <span>{timer ?? totalPracticeSeconds}</span>
                  <strong>
                    {timer === null
                      ? 'Sẵn sàng'
                      : timerRunning
                        ? activePracticeCue?.cue.label
                        : 'Đã tạm dừng'}
                  </strong>
                  {activePracticeCue && (
                    <small>
                      Bước {activePracticeCue.index + 1}/{practiceCues.length}
                      {practiceCycles > 1
                        ? ` · vòng ${Math.min(activePracticeCue.cycle, practiceCycles)}/${practiceCycles}`
                        : ''}
                    </small>
                  )}
                </div>
                <ol>
                  {practiceCues.map((phase, index) => {
                    const complete = completedActionIds.includes(phase.id)
                    const active = activePracticeCue?.index === index
                    const passedInSession =
                      timer !== null &&
                      practiceCycles === 1 &&
                      activePracticeCue !== null &&
                      index < activePracticeCue.index
                    return (
                      <li
                        key={phase.id}
                        className={[
                          complete || passedInSession ? styles.done : '',
                          active ? styles.activePracticeCue : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        aria-current={active ? 'step' : undefined}
                      >
                        <span aria-hidden="true">
                          {complete || passedInSession
                            ? '✓'
                            : active
                              ? '●'
                              : '○'}
                        </span>
                        <b>{phase.label}</b>
                        <small>{practiceDurationLabel(phase.seconds)}</small>
                        {active && (
                          <em>
                            {timerRunning
                              ? `Đang thực hiện · còn ${activePracticeCue?.remainingSeconds ?? 0} giây`
                              : 'Đang tạm dừng ở bước này'}
                          </em>
                        )}
                      </li>
                    )
                  })}
                </ol>
              </section>
            )}

            {!isPractice && !isVideoResource(resource) && (
              <section id="content" className={styles.contentSection}>
                <span className={styles.eyebrow}>Nội dung hướng dẫn</span>
                <h2>Thử mang theo một điều nhỏ</h2>
                {paragraphs.slice(midpoint).map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {externalUrl && (
                  <a
                    className={styles.externalButton}
                    href={externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Mở nội dung đầy đủ <span aria-hidden="true">↗</span>
                  </a>
                )}
              </section>
            )}

            <section id="actions" className={styles.actionsSection}>
              <span className={styles.eyebrow}>Các bước nhỏ</span>
              <h2>Theo dõi tiến độ của bạn</h2>
              {isVideoResource(resource) ? (
                <ul className={styles.videoSteps}>
                  <li>
                    <label>
                      <input
                        type="checkbox"
                        checked={completedActionIds.includes('video-viewed')}
                        disabled={!progressReady || saving}
                        onChange={() => void toggleAction('video-viewed')}
                      />
                      <span aria-hidden="true">
                        {completedActionIds.includes('video-viewed') ? '✓' : ''}
                      </span>
                      <span>
                        <b>Theo dõi phần chính của video</b>
                        <small>
                          Bạn có thể đánh dấu khi đã xem ở nhịp độ phù hợp.
                        </small>
                      </span>
                    </label>
                  </li>
                  <li>
                    <label>
                      <input
                        type="checkbox"
                        checked={completedActionIds.includes('video-reflected')}
                        disabled={!progressReady || saving}
                        onChange={() => {
                          if (completedActionIds.includes('video-reflected')) {
                            void toggleAction('video-reflected')
                          } else {
                            setQuizOpen(true)
                          }
                        }}
                      />
                      <span aria-hidden="true">
                        {completedActionIds.includes('video-reflected')
                          ? '✓'
                          : ''}
                      </span>
                      <span>
                        <b>Hoàn thành 2 câu kiểm tra</b>
                        <small>
                          Trả lời đúng đa số để xác nhận bạn đã nắm ý chính.
                        </small>
                      </span>
                    </label>
                  </li>
                </ul>
              ) : isPractice ? (
                <p>Bộ đếm sẽ ghi nhận từng nhịp khi bài thực hành kết thúc.</p>
              ) : (
                <PurposeShapedActions
                  interactionType={resource.interactionType}
                  actions={interaction?.actions ?? []}
                  selectedActionIds={
                    completionConfirmation ?? completedActionIds
                  }
                  disabled={!progressReady || saving}
                  onToggle={(actionId) => void toggleAction(actionId)}
                />
              )}
              {planNotice}
              {message && (
                <p className={styles.error} role="alert">
                  {message}
                </p>
              )}
              {progressReady &&
                status === 'COMPLETED' &&
                reconcileState !== 'recorded' && (
                  <p className={styles.completionRecorded} role="status">
                    Kết quả hoàn thành đã được ghi nhận. Bạn vẫn có thể điều
                    chỉnh các dấu tick mà không làm mất kết quả này.
                  </p>
                )}
              {progressReady &&
                status === 'COMPLETED' &&
                resource.repeatability === 'REPEATABLE' &&
                !isPractice &&
                !recordingPracticeSession && (
                  <button
                    type="button"
                    className={styles.repeatPracticeButton}
                    disabled={saving}
                    onClick={startAnotherPractice}
                  >
                    Thực hành lại và ghi một lần mới
                  </button>
                )}
            </section>

            {isVideoResource(resource) && (
              <section className={styles.completionPanel}>
                <div>
                  <span className={styles.eyebrow}>Xác nhận hoàn thành</span>
                  <h2>
                    {status === 'COMPLETED'
                      ? 'Nội dung đã được ghi nhận'
                      : 'Bạn đã sẵn sàng khép lại video?'}
                  </h2>
                  <p>
                    {status === 'COMPLETED'
                      ? 'Bạn có thể xem lại video hoặc transcript bất cứ lúc nào.'
                      : 'Hai câu hỏi ngắn giúp bạn kiểm tra lại ý chính trước khi lưu kết quả.'}
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.reflectionButton}
                  disabled={!progressReady || saving || status === 'COMPLETED'}
                  onClick={() => void markComplete()}
                >
                  {!progressReady
                    ? 'Chưa thể ghi nhận tiến độ'
                    : status === 'COMPLETED'
                      ? '✓ Đã hoàn thành'
                      : saving
                        ? 'Đang lưu…'
                        : 'Đánh dấu đã xem xong · Trả lời 2 câu'}
                </button>
              </section>
            )}

            <aside id="source" className={styles.source}>
              <span className={styles.eyebrow}>Nguồn đã rà soát</span>
              <h2>
                {resource.sourceTitle ??
                  resource.sourceOrganization ??
                  'Thông tin tham khảo'}
              </h2>
              {resource.sourceOrganization && (
                <p>{resource.sourceOrganization}</p>
              )}
              {resource.sourceReviewNote && <p>{resource.sourceReviewNote}</p>}
              {sourceUrl && (
                <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
                  Xem nguồn tham khảo <span aria-hidden="true">↗</span>
                </a>
              )}
            </aside>

            {(resource.safetyNotes ?? []).length > 0 && (
              <aside className={styles.callout} aria-label="Lưu ý an toàn">
                <span aria-hidden="true">ⓘ</span>
                <div>
                  {(resource.safetyNotes ?? []).map((note) => (
                    <p key={note}>{note}</p>
                  ))}
                </div>
              </aside>
            )}

            <p className={styles.boundary}>
              Nội dung này hỗ trợ tự chăm sóc, không dùng để chẩn đoán hoặc thay
              thế đánh giá và điều trị từ chuyên gia.
            </p>
          </div>
        </div>

        <nav className={styles.resourceNavigation} aria-label="Tài nguyên khác">
          {catalogueUnavailable && (
            <p role="status">Chưa tải được danh sách tài nguyên khác.</p>
          )}
          {previous ? (
            <Link
              href={`/resources/${previous.id}?from=resources&date=${date}`}
            >
              <span>← Resource trước</span>
              <strong>{previous.title}</strong>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link href={`/resources/${next.id}?from=resources&date=${date}`}>
              <span>Resource tiếp theo →</span>
              <strong>{next.title}</strong>
            </Link>
          )}
        </nav>
      </article>

      <Dialog
        open={quizOpen}
        onOpenChange={setQuizOpen}
        labelledBy="resource-reflection-title"
        describedBy="resource-reflection-description"
        className={styles.quizDialog}
      >
        <div className={styles.quizContent}>
          <AnimatedResourceSticker variant="video" size="medium" />
          <h2 id="resource-reflection-title">
            Hai câu để giữ lại điều hữu ích
          </h2>
          <p id="resource-reflection-description">
            Chọn đáp án phù hợp với thông điệp an toàn trong video. Bạn cần trả
            lời đúng cả hai câu để lưu hoàn thành.
          </p>
          <fieldset>
            <legend>
              Khi một hướng dẫn khiến cơ thể không thoải mái, bạn nên làm gì?
            </legend>
            <label>
              <input
                type="radio"
                name="watched"
                value="complete"
                checked={quizAnswers.watched === 'complete'}
                onChange={(event) =>
                  setQuizAnswers((value) => ({
                    ...value,
                    watched: event.target.value,
                  }))
                }
              />
              Dừng lại hoặc giảm cường độ về mức dễ chịu
            </label>
            <label>
              <input
                type="radio"
                name="watched"
                value="partial"
                checked={quizAnswers.watched === 'partial'}
                onChange={(event) =>
                  setQuizAnswers((value) => ({
                    ...value,
                    watched: event.target.value,
                  }))
                }
              />
              Cố tiếp tục để hoàn thành đủ bài
            </label>
          </fieldset>
          <fieldset>
            <legend>Bước phù hợp nhất sau nội dung này là gì?</legend>
            <label>
              <input
                type="radio"
                name="next"
                value="gentle"
                checked={quizAnswers.next === 'gentle'}
                onChange={(event) =>
                  setQuizAnswers((value) => ({
                    ...value,
                    next: event.target.value,
                  }))
                }
              />
              Chọn một bước nhỏ, an toàn và vừa sức
            </label>
            <label>
              <input
                type="radio"
                name="next"
                value="all"
                checked={quizAnswers.next === 'all'}
                onChange={(event) =>
                  setQuizAnswers((value) => ({
                    ...value,
                    next: event.target.value,
                  }))
                }
              />
              Cố gắng làm tất cả ngay lập tức
            </label>
          </fieldset>
          {quizMessage && (
            <div className={styles.quizFeedback} role="alert">
              <p>{quizMessage}</p>
              <button type="button" onClick={() => reviewVideoAt(40)}>
                ↺ Xem lại từ 0:40
              </button>
            </div>
          )}
          <div className={styles.quizActions}>
            <button type="button" onClick={() => setQuizOpen(false)}>
              Để sau
            </button>
            <button
              type="button"
              disabled={!quizAnswers.watched || !quizAnswers.next || saving}
              onClick={() => void submitQuiz()}
            >
              {saving ? 'Đang lưu…' : 'Hoàn tất'}
            </button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={completionConfirmation !== null}
        onOpenChange={(open) => {
          if (!open && !saving) setCompletionConfirmation(null)
        }}
        labelledBy="resource-completion-title"
        describedBy="resource-completion-description"
        className={styles.confirmDialog}
      >
        <div className={styles.confirmContent}>
          <AnimatedResourceSticker variant="complete" size="large" />
          <span className={styles.eyebrow}>Ghi nhận một cột mốc nhỏ</span>
          <h2 id="resource-completion-title">
            Bạn muốn xác nhận đã hoàn thành?
          </h2>
          <p id="resource-completion-description">
            MentalBridge sẽ lưu kết quả hoàn thành cho ngày này. Sau đó bạn vẫn
            có thể tick hoặc untick từng bước để tự theo dõi, nhưng kết quả đã
            hoàn thành sẽ không bị mất.
          </p>
          <div className={styles.confirmActions}>
            <button
              type="button"
              disabled={saving}
              onClick={() => setCompletionConfirmation(null)}
            >
              Xem lại các bước
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void confirmCompletion()}
            >
              {saving ? 'Đang ghi nhận…' : 'Xác nhận hoàn thành'}
            </button>
          </div>
        </div>
      </Dialog>

      {reward && !supportPlanOrigin && (
        <div className={styles.reward} role="status">
          <div aria-hidden="true">
            {Array.from({ length: 10 }, (_, index) => (
              <i key={index} />
            ))}
          </div>
          <AnimatedResourceSticker variant="complete" size="small" />
          <p>
            <strong>Một bước nhỏ đã hoàn thành!</strong>
            <small>Cảm ơn bạn đã dành thời gian cho chính mình.</small>
          </p>
          <button
            type="button"
            aria-label="Đóng lời chúc"
            onClick={() => setReward(false)}
          >
            ×
          </button>
        </div>
      )}
    </div>
  )
}
