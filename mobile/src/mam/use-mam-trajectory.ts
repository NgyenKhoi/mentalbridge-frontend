// Ported from mentalbridge/features/mam/use-mam-trajectory.ts; keep in sync.
import { useCallback, useEffect, useRef, useState } from 'react'

import type { HomeNextStep } from '@/home/home-contract'

import type { MamLineAction } from './core/mam-lines'
import type { MamTrajectoryView } from './core/mam-trajectory-source'
import type { JournalReply } from './core/companion-contract'
import { loadCompanionState } from './companion-state'
import { decideMamDaily } from './core/mam-decide'
import {
  mamEventBus,
  mamEventIsNew,
  mamEventReaction,
  parseMamEvent,
  type MamEmotion,
  type MamEventDetail,
  type MamEventType,
} from './core/mam-events'
import {
  bumpMamCount,
  mamBubbleCapped,
  mamDailyKey,
  mamSpacingWaitMs,
  readMamCount,
  readMamDaily,
  readMamIds,
  rememberMamId,
  writeMamDaily,
} from './core/mam-daily'
import {
  MAM_DIP_ASK,
  MAM_DIP_ASK_ACTION,
  MAM_JOURNAL_REPLY_ACTIONS,
  MAM_JOURNAL_REPLY_CLOSE,
  MAM_JOURNAL_REPLY_STAY,
  MAM_JOURNAL_SAFETY,
  MAM_JOURNAL_SAFETY_ACTION,
  lineKeyOfState,
  pickMamLine,
} from './core/mam-lines'
import { mamDaypart, mamDaypartLine } from './core/mam-daypart'
import type { MamGrade, MamIntent } from './core/mam-orchestrator'
import { mamSpeaks, type MamRouteMode } from './core/mam-routes'
import { mamToday } from './core/mam-time'
import {
  MAM_CELEBRATORY_STATES,
  MAM_EMOTION_LEVEL,
  MAM_STATE_REACTION,
  MAM_WINDOW_DAYS,
  daysBetween,
  mamTrajectory,
  type MamTrajectoryState,
} from './core/mam-trajectory'
import { mamCheerable } from './core/mam-trajectory-source'
import type { AiConsent } from './mam-consent'

// A reaction that waited for a FULL route (the journal and the plan are QUIET) or for the 60 s spacing is
// still about "just now" for this long, then it is dropped rather than shown out of the blue.
const PENDING_MS = 10 * 60_000
// Margin after a computed deadline, so the retry lands on the open side of it.
const RETRY_MARGIN_MS = 50

export type MamReaction = Readonly<{
  /** Unique per reaction: the host plays the animation once per key. */
  key: string
  intent: MamIntent
  grade?: MamGrade
  /** Looks to favour (`MamPlayOptions.prefer`). */
  prefer?: readonly string[]
  /** A celebration allowed on a QUIET route. */
  quiet?: true
  /** The answer to what the user just did (a check-in, a journal, a plan step or resource done): it always speaks, past the daily cap and the 60 s spacing (owner 2026-11-30). */
  direct?: true
  text: string
  /** Links under the line, the first one primary (D1 "Viết vài dòng", D4 chat and voice). */
  actions?: readonly MamLineAction[]
  /** The close button's own words, and what Mầm says once when the user picks it (D4 "Để Mầm ở đây thôi"). */
  close?: Readonly<{ label: string; then: string }>
}>

/** What the dock host reads for her: the data calls (mobile composes them from the backend, no BFF). */
export type MamReads = Readonly<{
  trajectory(signal: AbortSignal): Promise<MamTrajectoryView>
  journalReply(journalId: string): Promise<JournalReply | null>
  aiConsent(): Promise<AiConsent>
  homeNextStep(signal: AbortSignal): Promise<HomeNextStep>
}>

// A malformed answer is no answer: the trajectory stays silent.
const loadView = (reads: MamReads, signal: AbortSignal) =>
  reads
    .trajectory(signal)
    .then((view) =>
      Array.isArray(view?.days) && view.band && typeof view.band === 'object'
        ? view
        : null,
    )
    .catch(() => null)

/** What a state answers with; a celebration holds back unless the look-back allows cheering. */
function stateReaction(
  state: MamTrajectoryState,
  view: MamTrajectoryView,
  accountId: string,
  today: string,
): Omit<MamReaction, 'key'> | null {
  const timed = mamDaypartLine(state, mamDaypart(), mamCheerable(view))
  if (timed) {
    const key = mamDailyKey('daypart', accountId, today)
    const used = (readMamDaily(key) ?? '').split(',').filter(Boolean)
    if (!used.includes(timed.key)) {
      writeMamDaily(key, [...used, timed.key].join(','))
      return {
        ...MAM_STATE_REACTION[timed.voice]!,
        text: timed.line.text,
        ...(timed.line.action ? { actions: [timed.line.action] } : {}),
      }
    }
  }
  const reaction = MAM_STATE_REACTION[state]
  const line = lineKeyOfState(state)
  if (!reaction || !line) return null
  if (MAM_CELEBRATORY_STATES.has(state) && !mamCheerable(view)) return null
  return { ...reaction, text: pickMamLine(line, accountId) }
}

/**
 * Mầm's trajectory and verified-event reactions (MB-897): one bubble plus one animation intent at a time.
 * - the first FULL-route visit of each local day reads the 14-day series once and answers its state;
 * - a verified event (`mam:*`, stamped with the account) answers at once, or waits for the next FULL route
 *   when it happened on a QUIET one (10 minutes at most);
 * - at most 3 bubbles a day, shared with events; a second reaction within 60 s waits for the spacing (it is
 *   not dropped); `hard` (hidden, away, safety, muted, a broken renderer) drops everything, `ready` only waits.
 * The host plays `reaction.intent` and shows `reaction.text`; reduced motion still shows the bubble.
 */
export function useMamTrajectory({
  reads,
  accountId,
  mode,
  hard,
  ready,
  answered = false,
}: Readonly<{
  reads: MamReads
  accountId: string | null
  mode: MamRouteMode
  hard: boolean
  ready: boolean
  /** Mầm's first-run guide is speaking: it answers what was just done itself, so a waiting reaction is dropped, not repeated. */
  answered?: boolean
}>): {
  reaction: MamReaction | null
  /** `byClose`: the user picked the close button, so its `close.then` line plays once. */
  dismiss(byClose?: boolean): void
  /** D4: an entry Mầm asks the L2 consent for (the guide's consent bubble), else null. */
  consentFor: string | null
  answerConsent(result: AiConsent | 'later'): void
} {
  const [shown, setShown] = useState<{
    reaction: MamReaction
    accountId: string
  } | null>(null)
  const [wake, setWake] = useState(0)
  const pending = useRef<{
    reaction: MamReaction
    at: number
    onShown?: (() => void) | undefined
  } | null>(null)
  const lastShownAt = useRef<number | null>(null)
  const seen = useRef(new Map<string, number>())
  const cheering = useRef<boolean | null>(null)
  // The day's state is STEADY_GOOD: Mầm speaks once (comfort keeps the full cap).
  const steady = useRef(false)
  const tried = useRef(new Set<string>())
  const live = useRef({ hard })
  useEffect(() => {
    live.current = { hard }
  })
  // Read on every render, so a tab that stays on FULL routes across midnight asks again for the new day.
  const today = mamToday()

  // Another account, a hide zone or a route Mầm may not speak on ends what is on screen.
  if (
    shown &&
    (shown.accountId !== accountId ||
      hard ||
      !mamSpeaks(mode, shown.reaction.intent, shown.reaction.quiet))
  )
    setShown(null)

  useEffect(
    () => () => {
      pending.current = null
      lastShownAt.current = null
      cheering.current = null
      steady.current = false
      seen.current.clear()
      tried.current.clear()
    },
    [accountId],
  )

  // A new reaction waits for delivery; the daily one never replaces an event's that is already waiting.
  const offer = useCallback(
    (
      reaction: Omit<MamReaction, 'key'> | null,
      keepWaiting = false,
      onShown?: () => void,
    ) => {
      if (!reaction || (keepWaiting && pending.current)) return
      pending.current = {
        reaction: { ...reaction, key: `mam-reaction:${Date.now()}` },
        at: Date.now(),
        onShown,
      }
      setWake((value) => value + 1)
    },
    [],
  )

  // D4: the entry waiting for the consent question, asked once its template line closes; then the open question.
  const consentAfter = useRef<string | null>(null)
  const [consentFor, setConsentFor] = useState<string | null>(null)
  const journalScope = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    journalScope.current = controller
    return () => {
      controller.abort()
      consentAfter.current = null
      setConsentFor(null)
    }
  }, [accountId])

  /** D4: Mầm's reply to a hard entry, or the way to crisis help. False when nothing was offered (use the template). */
  const readJournal = useCallback(
    async (journalId: string) => {
      const scope = journalScope.current
      if (!scope || scope.signal.aborted) return false
      const reply = await reads.journalReply(journalId)
      if (scope.signal.aborted) return false
      if (reply?.delivery === 'GENERATED') {
        offer({
          intent: 'COMFORT',
          prefer: ['sit_hug', 'gentle'],
          direct: true,
          text: reply.text,
          actions: MAM_JOURNAL_REPLY_ACTIONS,
          close: {
            label: MAM_JOURNAL_REPLY_CLOSE,
            then: MAM_JOURNAL_REPLY_STAY,
          },
        })
        return true
      }
      if (reply?.delivery === 'TEMPLATE' && reply.reason === 'SAFETY') {
        offer({
          intent: 'COMFORT',
          prefer: ['gentle'],
          direct: true,
          text: MAM_JOURNAL_SAFETY,
          actions: [MAM_JOURNAL_SAFETY_ACTION],
        })
        return true
      }
      return false
    },
    [offer, reads],
  )

  // Delivery: the one place a reaction becomes a bubble. The daily cap drops it; the 60 s spacing only waits.
  useEffect(() => {
    const next = pending.current
    if (!next || shown || !accountId) return
    const now = Date.now()
    if (hard || answered || now - next.at > PENDING_MS) {
      pending.current = null
      return
    }
    if (!mamSpeaks(mode, next.reaction.intent, next.reaction.quiet) || !ready)
      return
    const countKey = mamDailyKey('bubbles', accountId, today)
    // The answer to the user's own save always speaks: comfort or praise in words, not only a look.
    const direct = next.reaction.direct === true
    if (
      !direct &&
      mamBubbleCapped(
        readMamCount(countKey),
        steady.current && next.reaction.intent !== 'COMFORT',
      )
    ) {
      pending.current = null
      return
    }
    const wait = direct ? 0 : mamSpacingWaitMs(lastShownAt.current, now)
    if (wait > 0) {
      const timer = setTimeout(
        () => setWake((value) => value + 1),
        wait + RETRY_MARGIN_MS,
      )
      return () => clearTimeout(timer)
    }
    pending.current = null
    bumpMamCount(countKey)
    lastShownAt.current = now
    next.onShown?.()
    setShown({ reaction: next.reaction, accountId })
  }, [wake, shown, hard, answered, mode, ready, accountId, today])

  useEffect(() => {
    if (!accountId) return
    const controller = new AbortController()
    const answer = async (event: MamEventDetail, supportToday: number) => {
      if (event.type === 'checkin-saved') {
        // The picked emotion always answers with a look and a line; the series, when it can be read, may give
        // its own reaction instead (same delivery, gates and caps).
        const own = mamEventReaction(event, {
          calm: null,
          supportToday: 0,
          daysSinceJournal: null,
        })!
        const fallback = () => ({
          intent: own.intent,
          ...(own.prefer ? { prefer: own.prefer } : {}),
          text: pickMamLine(own.line, accountId),
        })
        // The series is read after Care confirmed the save; today's level is also set from the event.
        const view = await loadView(reads, controller.signal)
        if (controller.signal.aborted) return
        if (!view) return offer({ ...fallback(), direct: true })
        const level = MAM_EMOTION_LEVEL[event.emotion]
        const days = view.days.map((day) => ({
          localDate: day.localDate,
          level: day.localDate === event.localDate ? level : day.emotionLevel,
        }))
        if (!days.some((day) => day.localDate === event.localDate))
          days.push({ localDate: event.localDate, level })
        cheering.current = mamCheerable(view)
        const state = mamTrajectory(days, event.localDate)
        steady.current = state === 'STEADY_GOOD'
        const reaction = stateReaction(state, view, accountId, today)
        offer({
          direct: true,
          ...(reaction
            ? {
                ...reaction,
                // D1: a dip after good days also asks why, once, with a way to the journal.
                ...(state === 'DIP_AFTER_GOOD'
                  ? {
                      text: `${reaction.text} ${MAM_DIP_ASK}`,
                      actions: [MAM_DIP_ASK_ACTION],
                    }
                  : {}),
                // Its own line may differ, but the emotion's look still goes with an intent it shares.
                ...(reaction.intent === own.intent && own.prefer
                  ? { prefer: own.prefer }
                  : {}),
              }
            : fallback()),
        })
        return
      }
      let daysSinceJournal: number | null = null
      let previousJournalMood: MamEmotion | null = null
      if (event.type === 'journal-saved') {
        const key = mamDailyKey('journal', event.accountId)
        const last = readMamDaily(key)
        daysSinceJournal = last ? daysBetween(last, event.localDate) : null
        writeMamDaily(key, event.localDate)
        // Stored as `date|MOOD`: only the picked level, never the entry text.
        const moodKey = mamDailyKey('journal-mood', event.accountId)
        const [moodDate, mood] = (readMamDaily(moodKey) ?? '').split('|')
        if (
          moodDate &&
          mood &&
          mood in MAM_EMOTION_LEVEL &&
          daysBetween(moodDate, event.localDate) < MAM_WINDOW_DAYS
        )
          previousJournalMood = mood as MamEmotion
        if (event.mood)
          writeMamDaily(moodKey, `${event.localDate}|${event.mood}`)
      }
      const context = {
        calm: cheering.current,
        supportToday,
        daysSinceJournal,
        previousJournalMood,
      }
      // A graded celebration, and a reassessment's encouragement, need a known calm (the journal's good-mood cheer
      // has no grade: it only yields to a known harder look-back). A reassessment always asks again (the band may
      // just have changed); a support step uses what this page load knows, else asks. A failed read is "not calm".
      if (
        event.type === 'reassessment-done' ||
        mamEventReaction(event, { ...context, calm: true })?.grade
      ) {
        if (event.type === 'reassessment-done' || context.calm === null) {
          const view = await loadView(reads, controller.signal)
          if (controller.signal.aborted) return
          context.calm = view ? mamCheerable(view) : false
          if (view) cheering.current = context.calm
        }
      }
      const reaction = mamEventReaction(event, context)
      // D4: a hard entry is read by journal-ai when the user allowed it (L2); otherwise, or on any failure, the
      // template below speaks. Without L2 Mầm asks once a day, after her line.
      let ask: string | null = null
      if (
        reaction &&
        event.type === 'journal-saved' &&
        event.journalId &&
        reaction.intent === 'COMFORT'
      ) {
        const consent = await reads.aiConsent().catch(() => null)
        if (controller.signal.aborted) return
        if (consent?.l2) {
          if (await readJournal(event.journalId)) return
          if (controller.signal.aborted) return
        } else if (consent) {
          const askKey = mamDailyKey('journal-consent', accountId)
          if (readMamDaily(askKey) !== event.localDate) {
            writeMamDaily(askKey, event.localDate)
            ask = event.journalId
          }
        }
      }
      if (reaction)
        offer(
          {
            intent: reaction.intent,
            ...(reaction.grade ? { grade: reaction.grade } : {}),
            ...(reaction.prefer ? { prefer: reaction.prefer } : {}),
            ...(reaction.quiet ? { quiet: true as const } : {}),
            // Every verified event is something the user just did (a save, a step done): its praise or comfort speaks.
            direct: true,
            text: pickMamLine(reaction.line, accountId),
          },
          false,
          // The consent question follows the line once it was really shown and closed.
          ask
            ? () => {
                consentAfter.current = ask
              }
            : undefined,
        )
    }

    const listener = (detail: unknown) => {
      const type = (detail as { type?: unknown } | null)?.type
      const event = parseMamEvent(type as MamEventType, detail, accountId)
      if (!event || live.current.hard) return
      // One reassessment answers once, also after a reload or another review of the same summary.
      const answered = mamDailyKey('reassessment', accountId)
      if (
        event.type === 'reassessment-done' &&
        readMamIds(answered).includes(event.id)
      )
        return
      // A finished day is praised once, also after a reload of the plan that reports it again.
      if (event.type === 'support-done' && event.dayDone) {
        const dayKey = mamDailyKey('day-done', event.accountId, event.localDate)
        if (readMamCount(dayKey) > 0) return
        bumpMamCount(dayKey)
      }
      // A step done a moment after another still counts toward the day's third, though it plays no line.
      const supportToday =
        event.type === 'support-done'
          ? bumpMamCount(
              mamDailyKey('support', event.accountId, event.localDate),
            )
          : 0
      if (!mamEventIsNew(seen.current, event)) return
      if (event.type === 'reassessment-done') rememberMamId(answered, event.id)
      void answer(event, supportToday)
    }
    const unsubscribe = mamEventBus.subscribe(listener)
    const listeners = [unsubscribe]
    return () => {
      controller.abort()
      listeners.forEach((remove) => remove())
    }
  }, [accountId, offer, readJournal, reads, today])

  // The first FULL-route visit of the local day: read the series once. A request cut short by leaving the
  // route is tried again on the next FULL visit; a failed one waits for the next load, never loops.
  useEffect(() => {
    if (!accountId || hard || mode !== 'full') return
    const key = mamDailyKey('daily', accountId, today)
    const attempts = tried.current
    if (readMamDaily(key) || attempts.has(key)) return
    attempts.add(key)
    const controller = new AbortController()
    let finished = false
    // The decision table (mam-decide.ts) also reads the focus goal, the lời hẹn and Care's Home step; a failed
    // read of either only silences the rows that need it.
    void Promise.all([
      loadView(reads, controller.signal),
      loadCompanionState(accountId),
      reads.homeNextStep(controller.signal).catch(() => null),
    ]).then(([view, companion, home]) => {
      finished = true
      if (controller.signal.aborted || !view) return
      writeMamDaily(key, '1')
      cheering.current = mamCheerable(view)
      const days = view.days.map((day) => ({
        localDate: day.localDate,
        level: day.emotionLevel,
      }))
      const state = mamTrajectory(days, view.asOfLocalDate)
      steady.current = state === 'STEADY_GOOD'
      const askKey = mamDailyKey('focus-ask', accountId)
      const decision = decideMamDaily({
        state,
        cheerable: cheering.current,
        companion,
        // No Home read means the safety state is unknown: stay on the quiet side.
        safety: !home || home.journey.nextAction === 'REVIEW_SAFETY_SUPPORT',
        reviewDue: home?.plan?.focus === 'REVIEW_DUE',
        hasScreening: !!home && home.journey.stage !== 'ASSESSMENT_REQUIRED',
        focusAskedOn: readMamDaily(askKey),
        today,
      })
      if (!decision) return
      if (decision.kind === 'state') {
        const reaction = stateReaction(state, view, accountId, today)
        // Coming back after days away is answered like a save: the greeting stays its few seconds beside a page
        // action instead of stepping aside (owner 2026-12-02); every other daily line still steps aside.
        return offer(
          reaction && state === 'WELCOME_BACK'
            ? { ...reaction, direct: true }
            : reaction,
          true,
        )
      }
      // The invite counts as asked only once the bubble is really shown.
      offer(
        { intent: decision.intent, text: decision.text },
        true,
        decision.row === 4 ? () => writeMamDaily(askKey, today) : undefined,
      )
    })
    return () => {
      controller.abort()
      if (!finished) attempts.delete(key)
    }
  }, [accountId, hard, mode, offer, today, reads])

  return {
    reaction: shown?.reaction ?? null,
    dismiss: (byClose = false) => {
      const close = shown?.reaction.close
      setShown(null)
      if (byClose && close)
        offer({
          intent: 'COMFORT',
          prefer: ['sit_hug'],
          direct: true,
          text: close.then,
        })
      if (consentAfter.current) {
        setConsentFor(consentAfter.current)
        consentAfter.current = null
      }
    },
    consentFor,
    answerConsent: (result: AiConsent | 'later') => {
      const journalId = consentFor
      setConsentFor(null)
      if (journalId && result !== 'later' && result.l2)
        void readJournal(journalId)
    },
  }
}
