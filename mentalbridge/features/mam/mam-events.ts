// Verified-success events for Mầm (MB-897). A feature dispatches one only after the server confirmed the
// save (never a pending or failed one). The detail carries enums and dates, never text, and is stamped with
// the signed-in account: the host drops an event from another account and plays a duplicate once.
import type { ReassessmentSummary } from '@/features/assessment/api/care-contract'
import { localDateInTimeZone } from '@/lib/emotion-check-in/presentation'

import { slottedMamAccountId } from './MamDockSlot'
import type { MamLineKey } from './mam-lines'
import type { MamGrade, MamIntent } from './mam-orchestrator'
import { MAM_EMOTION_LEVEL } from './mam-trajectory'

export type MamEmotion = keyof typeof MAM_EMOTION_LEVEL
export type MamBandChange = 'LOWER' | 'SAME' | 'HIGHER'

export type MamEvent =
  /** `journalId`: the saved entry, so Mầm can ask journal-ai to read it (D4); an id, never the text. */
  | Readonly<{ type: 'journal-saved'; mood?: MamEmotion; journalId?: string }>
  | Readonly<{
      type: 'checkin-saved'
      emotion: MamEmotion
      intensity: number
      localDate: string
    }>
  /** `dayDone`: this step left nothing open in today's plan. */
  | Readonly<{ type: 'support-done'; dayDone?: true }>
  | Readonly<{ type: 'resource-done' }>
  /** The user answered "Xong rồi" to a lời hẹn (Home card). */
  | Readonly<{ type: 'commitment-done' }>
  /** A stress session ended lower by two or more (LOWER) or higher than it began (HIGHER); never the vented text, never a level. */
  | Readonly<{ type: 'stress-done'; change: 'LOWER' | 'HIGHER' }>
  /** A saved look-back answer (enum value only); `moderatePlus` keeps it from ever cheering. */
  | Readonly<{
      type: 'lookback-answer'
      kind: 'rating' | 'obstacle' | 'connected'
      value: string
      moderatePlus: boolean
    }>
  | Readonly<{
      type: 'reassessment-done'
      band: MamBandChange
      moderatePlus: boolean
      /** The summary it came from: one reassessment reacts once. */
      id: string
    }>

export type MamEventType = MamEvent['type']
export const MAM_EVENT_TYPES: readonly MamEventType[] = [
  'journal-saved',
  'checkin-saved',
  'support-done',
  'resource-done',
  'commitment-done',
  'stress-done',
  'lookback-answer',
  'reassessment-done',
]
export const mamEventName = (type: MamEventType) => `mam:${type}`

export type MamEventDetail = MamEvent &
  Readonly<{ accountId: string; localDate: string }>

const browserDate = () =>
  localDateInTimeZone(
    new Date(),
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  )

/** Dispatches a verified success. Nobody to hear it (no signed-in slot) means nothing is sent. */
export function dispatchMamEvent(event: MamEvent) {
  const accountId = slottedMamAccountId()
  if (!accountId || typeof window === 'undefined') return
  const detail: MamEventDetail = {
    localDate: browserDate(),
    ...event,
    accountId,
  }
  window.dispatchEvent(new CustomEvent(mamEventName(event.type), { detail }))
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const BANDS: readonly string[] = ['LOWER', 'SAME', 'HIGHER']
const ANSWER_VALUE = /^[A-Z_]{1,20}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The detail of an event for this account, or null: another account, an unknown shape or a stray field. */
export function parseMamEvent(
  type: MamEventType,
  detail: unknown,
  accountId: string,
): MamEventDetail | null {
  if (!detail || typeof detail !== 'object') return null
  const value = detail as Record<string, unknown>
  if (value.accountId !== accountId) return null
  if (typeof value.localDate !== 'string' || !DATE.test(value.localDate))
    return null
  const base = { accountId, localDate: value.localDate }
  switch (type) {
    case 'journal-saved':
      return {
        ...base,
        type,
        ...(typeof value.mood === 'string' && value.mood in MAM_EMOTION_LEVEL
          ? { mood: value.mood as MamEmotion }
          : {}),
        ...(typeof value.journalId === 'string' && UUID.test(value.journalId)
          ? { journalId: value.journalId }
          : {}),
      }
    case 'support-done':
      return value.dayDone === true
        ? { ...base, type, dayDone: true }
        : { ...base, type }
    case 'resource-done':
    case 'commitment-done':
      return { ...base, type }
    case 'stress-done':
      return value.change === 'LOWER' || value.change === 'HIGHER'
        ? { ...base, type, change: value.change }
        : null
    case 'lookback-answer':
      return (value.kind === 'rating' ||
        value.kind === 'obstacle' ||
        value.kind === 'connected') &&
        typeof value.value === 'string' &&
        ANSWER_VALUE.test(value.value) &&
        typeof value.moderatePlus === 'boolean'
        ? {
            ...base,
            type,
            kind: value.kind,
            value: value.value,
            moderatePlus: value.moderatePlus,
          }
        : null
    case 'checkin-saved':
      return typeof value.emotion === 'string' &&
        value.emotion in MAM_EMOTION_LEVEL &&
        typeof value.intensity === 'number' &&
        Number.isFinite(value.intensity)
        ? {
            ...base,
            type,
            emotion: value.emotion as MamEmotion,
            intensity: value.intensity,
          }
        : null
    case 'reassessment-done':
      return typeof value.band === 'string' &&
        BANDS.includes(value.band) &&
        typeof value.moderatePlus === 'boolean' &&
        typeof value.id === 'string' &&
        value.id
        ? {
            ...base,
            type,
            band: value.band as MamBandChange,
            moderatePlus: value.moderatePlus,
            id: value.id,
          }
        : null
  }
}

export const MAM_DEDUPE_MS = 10_000

/**
 * One event plays once: the same id ever, or the same type and local date within 10 s. `seen` is the
 * caller's own memory (one per signed-in account); returns whether this event is new.
 */
export function mamEventIsNew(
  seen: Map<string, number>,
  event: MamEventDetail,
  now = Date.now(),
) {
  const byId = 'id' in event ? `${event.type}:id:${event.id}` : null
  const byDate = `${event.type}:${event.localDate}${event.type === 'support-done' && event.dayDone ? ':day-done' : ''}`
  const last = seen.get(byDate)
  if (
    (byId && seen.has(byId)) ||
    (last !== undefined && now - last < MAM_DEDUPE_MS)
  )
    return false
  seen.set(byDate, now)
  if (byId) seen.set(byId, now)
  return true
}

const LEVELS = ['MINIMAL', 'MILD', 'MODERATE', 'MODERATELY_SEVERE', 'SEVERE']

/**
 * One reassessment, whatever snapshot of it Care returns: its PHQ-9/GAD-7 pair. Care composes a new immutable summary
 * when the self-report changes, and every producer (the result step, a replacement compare) answers it once.
 */
export const mamReassessmentId = (
  summary: Pick<ReassessmentSummary, 'screening' | 'summaryId'>,
) =>
  summary.screening.trends
    .map((trend) => trend.current.assessmentId)
    .sort()
    .join(':') || summary.summaryId

/**
 * The band change Care reported for a reassessment: worse on any instrument is HIGHER, otherwise better on
 * any is LOWER, else SAME. `moderatePlus` is true when any instrument's current band is moderate or higher,
 * with or without a previous point (it then comforts, whatever moved). Null, so silent, when a level is not
 * one this client knows (never read as LOWER) or when nothing could be compared and no band is moderate+.
 */
export function mamBandChange(
  summary: Pick<ReassessmentSummary, 'screening'>,
): Readonly<{ band: MamBandChange; moderatePlus: boolean }> | null {
  const trends = summary.screening.trends
  const levels = trends.flatMap((trend) => [
    trend.current.screeningLevel,
    ...(trend.previous ? [trend.previous.screeningLevel] : []),
  ])
  if (levels.some((level) => !LEVELS.includes(level))) return null
  const moderatePlus = trends.some(
    (trend) =>
      LEVELS.indexOf(trend.current.screeningLevel) >=
      LEVELS.indexOf('MODERATE'),
  )
  const steps = trends.flatMap((trend) =>
    trend.state === 'AVAILABLE' && trend.previous
      ? [
          {
            from: LEVELS.indexOf(trend.previous.screeningLevel),
            to: LEVELS.indexOf(trend.current.screeningLevel),
          },
        ]
      : [],
  )
  if (!steps.length) return moderatePlus ? { band: 'SAME', moderatePlus } : null
  return {
    band: steps.some((s) => s.to > s.from)
      ? 'HIGHER'
      : steps.some((s) => s.to < s.from)
        ? 'LOWER'
        : 'SAME',
    moderatePlus,
  }
}

export type MamEventReaction = Readonly<{
  intent: MamIntent
  grade?: MamGrade
  line: MamLineKey
  /** Looks to favour for the intent (`MamPlayOptions.prefer`). */
  prefer?: readonly string[]
  /** A celebration the owner allows on a QUIET route (a good journal mood). */
  quiet?: true
}>

// Owner animation map 2026-11-30: the cheers of a good journal mood, the comfort and the encouragement each trigger may take.
const JOURNAL_CHEER = [
  'cheer_sign',
  'clap',
  'light_success',
  'kpop_cheer',
] as const
const SOFT_CHEER = ['celebrate_soft', 'clap'] as const
const NOD_OR_THUMB = ['nod', 'thumbs_up'] as const
const GENTLE_OR_HUG = ['gentle', 'sit_hug'] as const
const LISTENING = ['listening'] as const

export const MAM_RETURN_DAYS = 3
export const MAM_SUPPORT_CELEBRATE_EVERY = 3

/**
 * What an event answers with. `calm` is whether the last look-back allowed cheering (not harder, no
 * moderate-or-higher band, nothing missing); null is unknown. Both celebrations (the third support step and a
 * lower reassessment band) need a known calm, so neither ever rests on a guess.
 * `daysSinceJournal` is null for a first entry or an unknown history, which is a plain nod.
 * `previousJournalMood` is the mood the user picked on their previous entry within the 14-day window, else null:
 * a low mood picked now comforts, as a dip when that previous entry was good (only the picked level is read,
 * never the text).
 */
export function mamEventReaction(
  event: MamEvent,
  context: Readonly<{
    calm: boolean | null
    supportToday: number
    daysSinceJournal: number | null
    previousJournalMood?: MamEmotion | null
  }>,
): MamEventReaction | null {
  switch (event.type) {
    case 'journal-saved':
      if (event.mood && MAM_EMOTION_LEVEL[event.mood] <= 2) {
        const previous = context.previousJournalMood
        return previous && MAM_EMOTION_LEVEL[previous] >= 4
          ? { intent: 'COMFORT', line: 'DIP_AFTER_GOOD' }
          : { intent: 'COMFORT', line: 'FIRST_LOW' }
      }
      // A good picked mood cheers where it was picked (owner, 2026-11-30) unless the look-back is known to be
      // harder or moderate-or-higher; an unknown one does not hold it back.
      // A good entry after a low one (D2) encourages the lift itself; it is no celebration, so the look-back
      // does not hold it back.
      if (
        event.mood &&
        MAM_EMOTION_LEVEL[event.mood] >= 4 &&
        context.previousJournalMood &&
        MAM_EMOTION_LEVEL[context.previousJournalMood] <= 2
      )
        return {
          intent: 'ENCOURAGE',
          line: 'JOURNAL_LIFT',
          prefer: NOD_OR_THUMB,
        }
      if (
        event.mood &&
        MAM_EMOTION_LEVEL[event.mood] >= 4 &&
        context.calm !== false
      )
        return {
          intent: 'CELEBRATE',
          line: 'JOURNAL_GOOD',
          prefer: JOURNAL_CHEER,
          quiet: true,
        }
      return context.daysSinceJournal !== null &&
        context.daysSinceJournal >= MAM_RETURN_DAYS
        ? { intent: 'ENCOURAGE', line: 'JOURNAL_RETURN' }
        : { intent: 'LISTEN', line: 'JOURNAL_SAVED' }
    case 'support-done':
      // The last open activity of the day: praise the whole day, in words that also fit a hard day.
      if (event.dayDone)
        return {
          intent: 'ENCOURAGE',
          line: 'SUPPORT_DAY_DONE',
          prefer: NOD_OR_THUMB,
        }
      return context.calm === true &&
        context.supportToday > 0 &&
        context.supportToday % MAM_SUPPORT_CELEBRATE_EVERY === 0
        ? {
            intent: 'CELEBRATE',
            grade: 'soft',
            line: 'SUPPORT_THIRD',
            prefer: SOFT_CHEER,
          }
        : { intent: 'ENCOURAGE', line: 'SUPPORT_DONE', prefer: NOD_OR_THUMB }
    case 'resource-done':
      return { intent: 'ENCOURAGE', line: 'RESOURCE_DONE' }
    case 'commitment-done':
      return {
        intent: 'ENCOURAGE',
        line: 'COMMITMENT_DONE',
        prefer: NOD_OR_THUMB,
      }
    case 'stress-done':
      // The result screen is a QUIET route: a soft cheer is the owner's allowance there (a drop of two or more).
      return event.change === 'LOWER'
        ? {
            intent: 'CELEBRATE',
            line: 'STRESS_LOWER',
            prefer: SOFT_CHEER,
            quiet: true,
          }
        : {
            intent: 'COMFORT',
            line: 'STRESS_HIGHER',
            prefer: GENTLE_OR_HUG,
          }
    case 'reassessment-done':
      if (event.moderatePlus || event.band === 'HIGHER')
        return {
          intent: 'COMFORT',
          line: 'REASSESSMENT_CARE',
          prefer: GENTLE_OR_HUG,
        }
      // D5 (owner 2026-12-02): it answers on the screening result itself, a QUIET route where no celebration plays
      // (UI rule 13): a lower band gets warm encouragement, never confetti.
      return event.band === 'LOWER' && context.calm === true
        ? {
            intent: 'ENCOURAGE',
            line: 'REASSESSMENT_LOWER',
            prefer: NOD_OR_THUMB,
          }
        : { intent: 'LISTEN', line: 'REASSESSMENT_SAME', prefer: LISTENING }
    case 'lookback-answer':
      // Never a celebration: a lighter chặng gets a soft happy only when no band is moderate or higher.
      if (event.kind === 'rating' && event.value === 'HEAVIER')
        return {
          intent: 'COMFORT',
          line: 'LOOKBACK_HEAVIER',
          prefer: GENTLE_OR_HUG,
        }
      return event.kind === 'rating' &&
        event.value === 'LIGHTER' &&
        !event.moderatePlus
        ? { intent: 'HAPPY', line: 'LOOKBACK_LIGHTER', prefer: ['happy'] }
        : { intent: 'LISTEN', line: 'LOOKBACK_LISTEN', prefer: LISTENING }
    case 'checkin-saved': {
      // What the picked emotion alone answers; the trajectory's own reaction replaces it when there is one.
      const level = MAM_EMOTION_LEVEL[event.emotion]
      if (level >= 4) return { intent: 'HAPPY', line: 'CHECKIN_GOOD' }
      if (level === 3)
        return {
          intent: 'LISTEN',
          line: 'CHECKIN_OKAY',
          prefer: ['listen_nod'],
        }
      return {
        intent: 'COMFORT',
        line: 'FIRST_LOW',
        // "Không tốt" opens the umbrella (owner 2026-12-03); "Rất không tốt" sits and hugs.
        prefer: level === 2 ? ['umbrella'] : ['sit_hug_gentle'],
      }
    }
  }
}
