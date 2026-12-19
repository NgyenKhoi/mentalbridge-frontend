import { levelLabels } from '@/features/assessment/components/assessment-meanings'
import type { CompanionChapterConnected } from '@/lib/companion-state/contract'

import { moodLabel } from '../look-back-copy'

export type ScreeningInstrument = 'PHQ9' | 'GAD7'

export type ScreeningLevel =
  'MINIMAL' | 'MILD' | 'MODERATE' | 'MODERATELY_SEVERE' | 'SEVERE'

export type ScreeningDirection = 'DECREASED' | 'INCREASED' | 'UNCHANGED'

export type FeelingOption =
  'BETTER' | 'ABOUT_THE_SAME' | 'MORE_DIFFICULT' | 'UNSURE'

export type ChangedAspect =
  | 'UNDERSTAND_SELF'
  | 'CALM_FASTER'
  | 'DAILY_EASIER'
  | 'LESS_SELF_BLAME'
  | 'KNOW_NEXT_STEP'
  | 'NOTHING_YET'

export type EmotionLevel = 1 | 2 | 3 | 4 | 5

export type NextStepAction = 'PLAN' | 'SUPPORT' | 'CHECK_IN'

export type ConnectionChoice = CompanionChapterConnected

export interface BaselineReading {
  instrument: ScreeningInstrument
  level: ScreeningLevel
  score: number
}

export interface ChapterDayEntry {
  localDate: string
  emotionLevel: EmotionLevel | null
  /** From the chặng's own window: undefined while it loads, null when it could not be read. */
  journalEntries?: number | null
  supportCompleted?: number | null
  talks?: ReadonlyArray<{ id: string; title: string | null }> | null
}

export interface ChapterScreeningEntry {
  instrument: ScreeningInstrument
  previous: {
    level: ScreeningLevel
    score: number
  }
  current: {
    level: ScreeningLevel
    score: number
  }
  direction: ScreeningDirection
}

export interface HelpfulActivityEntry {
  title: string
  helpfulness: 'VERY_HELPFUL' | 'HELPFUL'
  reflection: string
}

export interface ChapterConversationEntry {
  title: string
  localDate: string
}

export interface ChapterData {
  number: number
  startLocalDate: string
  endLocalDate: string
  closed: boolean
  days: ChapterDayEntry[]
  weekMood?: {
    first: string
    second: string
  }
  checkInDays?: number
  screening: ChapterScreeningEntry[]
  feeling: FeelingOption | null
  changedAspects: ChangedAspect[]
  helpfulContext?: string
  difficultContext?: string
  helpfulActivities?: HelpfulActivityEntry[]
  insight?: string
  support?: {
    completed: number
    skipped: number
  }
  connected?: ConnectionChoice | null
  conversations?: ChapterConversationEntry[]
}

export interface RunningChapterData {
  number: number
  startLocalDate: string
  currentDay: number
  lengthDays: number
  supportCompleted: number | null
  days?: ChapterDayEntry[]
  paused?: boolean
}

export interface ReviewDueChapter {
  chapterNumber: number
  startLocalDate: string
  endLocalDate: string
  /** Answers already saved for this chặng (prefill); null before the close step. */
  saved: {
    feeling: FeelingOption
    changedAspects: ChangedAspect[]
    helpfulContext?: string
    difficultContext?: string
  } | null
  /** The screening is already retaken; only its comparison is left to open. */
  retakeDone?: boolean
}

export interface LookBackPayload {
  /** The running chặng that reached day 14 and waits for the close step and the screening. */
  reviewDue: ReviewDueChapter | null
  /** A reassessment closed the chặng; the plan waits for the keep/change choice. */
  pendingChoice: { chapterNumber: number } | null
  baseline: BaselineReading[]
  chapters: ChapterData[]
  running: RunningChapterData | null
  nextStep: NextStepAction
  professionalPointer: boolean
  partial: boolean
}

export const FEELING_LABELS: Record<FeelingOption, string> = {
  BETTER: 'Dễ chịu hơn trước',
  ABOUT_THE_SAME: 'Gần như không thay đổi',
  MORE_DIFFICULT: 'Khó khăn hơn trước',
  UNSURE: 'Tôi chưa chắc',
}

export const CHANGED_ASPECT_LABELS: Record<ChangedAspect, string> = {
  UNDERSTAND_SELF: 'Hiểu mình hơn',
  CALM_FASTER: 'Bình tĩnh lại nhanh hơn',
  DAILY_EASIER: 'Việc hằng ngày dễ hơn',
  LESS_SELF_BLAME: 'Bớt tự trách mình',
  KNOW_NEXT_STEP: 'Biết bước tiếp theo',
  NOTHING_YET: 'Chưa thấy gì',
}

export const LEVEL_LABELS: Record<ScreeningLevel, string> = levelLabels

export const EMOTION_LABELS = Object.fromEntries(
  ([1, 2, 3, 4, 5] as const).map((level) => [
    level,
    moodLabel(level).label.toLowerCase(),
  ]),
) as Record<EmotionLevel, string>

export const INSTRUMENT_LABELS: Record<ScreeningInstrument, string> = {
  PHQ9: 'PHQ-9',
  GAD7: 'GAD-7',
}

export const CHANGED_ASPECT_ORDER: ChangedAspect[] = [
  'UNDERSTAND_SELF',
  'CALM_FASTER',
  'DAILY_EASIER',
  'LESS_SELF_BLAME',
  'KNOW_NEXT_STEP',
  'NOTHING_YET',
]

export const FEELING_ORDER: FeelingOption[] = [
  'BETTER',
  'ABOUT_THE_SAME',
  'MORE_DIFFICULT',
  'UNSURE',
]
