'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  createReassessmentSelfReport,
  getCurrentReassessmentSelfReport,
  getReassessmentContext,
  replaceReassessmentSelfReport,
} from '@/features/assessment/api/browser-care'
import type {
  ReassessmentCurrentExperience,
  ReassessmentSelfReport,
} from '@/features/assessment/api/care-contract'
import { dispatchMamEvent } from '@/features/mam/mam-events'
import { useMamSuppress } from '@/features/mam/mam-suppression'
import { useMamAccountId } from '@/features/mam/MamDockSlot'
import { useCompanionState } from '@/features/mam/use-companion-state'
import { ApiError } from '@/lib/api/api-error'
import type { CompanionChapterRating } from '@/lib/companion-state/contract'

import { getLookBack } from './browser-look-back'
import { hasHardNews } from './look-back-chapters'
import type { LookBack } from './look-back-model'
import { useResourceTitles } from './use-resource-titles'
import {
  companionChapterFor,
  toLookBackView,
} from './view/look-back-view-adapter'
import type { ConnectionChoice } from './view/look-back-view-model'
import type { ChapterCloseDraft } from './view/ChapterCloseStep'
import { LookBackView, type CloseIntent } from './view/LookBackView'

const SCREENING_HREF = '/initial-check?purpose=reassessment'
const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

// Mầm's look-back reaction still speaks the companion rating words.
const RATING_OF: Record<ReassessmentCurrentExperience, CompanionChapterRating> =
  {
    BETTER: 'LIGHTER',
    ABOUT_THE_SAME: 'SAME',
    MORE_DIFFICULT: 'HEAVIER',
    UNSURE: 'UNSURE',
  }

type State =
  | Readonly<{ phase: 'loading' }>
  | Readonly<{ phase: 'error' }>
  | Readonly<{ phase: 'ready'; data: LookBack }>

export function LookBackPage() {
  const router = useRouter()
  const [state, setState] = useState<State>({ phase: 'loading' })
  const [attempt, setAttempt] = useState(0)
  // Per closed chặng; null when its window could not be read (opening a day asks again).
  const [windows, setWindows] = useState<ReadonlyMap<number, LookBack | null>>(
    () => new Map(),
  )
  const loadingWindows = useRef(new Set<number>())
  const [report, setReport] = useState<ReassessmentSelfReport | null>(null)
  // Home's "Khép chặng" lands here with ?close=1; read once on the client (the server render shows the loading state either way).
  const [startClosing] = useState(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has('close'),
  )
  const accountId = useMamAccountId()
  const { state: companion, patch } = useCompanionState(accountId)
  const lookBack = state.phase === 'ready' ? state.data : null
  const journey = lookBack?.journey ?? null
  const titles = useResourceTitles(
    !!journey?.chapters.some((chapter) => chapter.reflections.length > 0),
  )

  const newest = journey?.chapters.at(-1)
  // No celebration or queued award while loading or beside hard news (host gates honour this zone).
  useMamSuppress(
    lookBack === null ||
      lookBack.professionalPointer ||
      (newest !== undefined && hasHardNews(newest)),
  )

  useEffect(() => {
    const controller = new AbortController()
    getLookBack(timezone(), controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        // The default window is the newest closed chặng when nothing runs: keep it for that tab.
        const shown = data.journey?.chapters.find(
          (chapter) => chapter.startLocalDate === data.startLocalDate,
        )
        if (shown) setWindows(new Map([[shown.number, data]]))
        setState({ phase: 'ready', data })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ phase: 'error' })
      })
    return () => controller.abort()
  }, [attempt])

  const due = journey?.running?.state === 'REVIEW_DUE' ? journey.running : null
  // The closing step copies the saved answers once, so it must not open before they are read.
  const [reportRead, setReportRead] = useState(false)
  useEffect(() => {
    if (!due) return
    let active = true
    getCurrentReassessmentSelfReport()
      .then((value) => {
        if (active) setReport(value)
      })
      // None yet is normal; another failure only skips the prefill.
      .catch(() => undefined)
      .finally(() => {
        if (active) setReportRead(true)
      })
    return () => {
      active = false
    }
  }, [due])

  const openChapter = useCallback(
    (number: number) => {
      const chapter = journey?.chapters.find((item) => item.number === number)
      if (
        !chapter?.days ||
        windows.get(number) ||
        loadingWindows.current.has(number)
      )
        return
      loadingWindows.current.add(number)
      getLookBack(timezone(), undefined, {
        from: chapter.startLocalDate,
        to: chapter.endLocalDate,
      })
        .then((data) =>
          setWindows((current) => new Map(current).set(number, data)),
        )
        // The chặng still shows from the journey; its insight stays out and its days say what is missing.
        .catch(() =>
          setWindows((current) => new Map(current).set(number, null)),
        )
        .finally(() => loadingWindows.current.delete(number))
    },
    [journey, windows],
  )

  const view = useMemo(
    () =>
      lookBack
        ? toLookBackView({
            lookBack,
            companion: companion?.chapters ?? null,
            titles,
            windows,
            report,
          })
        : null,
    [lookBack, companion, titles, windows, report],
  )

  const saveClose = async (draft: ChapterCloseDraft, intent: CloseIntent) => {
    if (!due || !lookBack) return
    const answers = {
      currentExperience: draft.feeling,
      helpfulContext: draft.helpfulContext.trim() || null,
      difficultContext: draft.difficultContext.trim() || null,
    }
    let saved: ReassessmentSelfReport
    try {
      // The summary only takes a report of its exact window: today's window is the one the screening will use.
      const context = await getReassessmentContext()
      const sameWindow =
        report !== null &&
        report.currentPeriod.startAt === context.currentPeriod.startAt &&
        report.currentPeriod.endAt === context.currentPeriod.endAt
      saved = sameWindow
        ? await replaceReassessmentSelfReport(report, answers)
        : await createReassessmentSelfReport(
            { currentPeriod: context.currentPeriod, ...answers },
            crypto.randomUUID(),
          )
    } catch (error) {
      throw new Error(
        error instanceof ApiError && error.status === 409
          ? 'Cảm nhận vừa được cập nhật ở nơi khác. Bạn tải lại trang rồi thử lại nhé.'
          : 'Chưa lưu được cảm nhận. Bạn thử lại nhé.',
      )
    }
    setReport(saved)
    const next = await patch({
      chapter: { startedOn: due.startLocalDate, changes: draft.changedAspects },
    })
    if (!next)
      throw new Error(
        'Đã lưu cảm nhận, nhưng chưa lưu được "Điều gì đã khác đi". Bạn thử lại nhé.',
      )
    // Mầm hears the answer (enum values only, never free text).
    dispatchMamEvent({
      type: 'lookback-answer',
      kind: 'rating',
      value: RATING_OF[draft.feeling],
      moderatePlus: lookBack.professionalPointer,
    })
    if (intent === 'screening') router.push(SCREENING_HREF)
  }

  const changeConnection = (number: number, choice: ConnectionChoice) => {
    const chapter = journey?.chapters.find((item) => item.number === number)
    if (!chapter || !lookBack) return
    const startedOn =
      companionChapterFor(
        companion?.chapters ?? [],
        chapter.startLocalDate,
        chapter.endLocalDate,
      )?.startedOn ?? chapter.startLocalDate
    void patch({ chapter: { startedOn, connected: choice } }).then((next) => {
      if (next)
        dispatchMamEvent({
          type: 'lookback-answer',
          kind: 'connected',
          value: choice,
          moderatePlus: lookBack.professionalPointer,
        })
    })
  }

  return (
    // The page owns its entrance, so the shell's page entrance stays off.
    <div data-page-motion="off">
      <LookBackView
        reportPending={due !== null && !reportRead}
        data={view}
        loadState={state.phase}
        onRetry={() => {
          setState({ phase: 'loading' })
          setAttempt((value) => value + 1)
        }}
        onSaveClose={saveClose}
        onConnectionChange={companion ? changeConnection : undefined}
        onOpenChapter={openChapter}
        startClosing={startClosing}
      />
    </div>
  )
}
