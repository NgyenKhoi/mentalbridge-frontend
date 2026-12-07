// Phiếu kết chặng: what a finished chặng says about "bạn có khá hơn không?". Pure: levels, enums and dates only.
import type {
  ChapterDay,
  LookBackChapter,
} from '@/features/look-back/look-back-chapters'
import { daysBetween } from '@/features/mam/mam-trajectory'
import type {
  CompanionChapter,
  CompanionChapterRating,
  CompanionStressFactor,
  CompanionStressSession,
} from '@/lib/companion-state/contract'
import { STRESS_FACTORS } from '@/features/stress/stress-model'

export const STRESS_CHAPTER_DAYS = 7
/** An open stress chặng is offered for this many days after it starts; later it is a forgotten one. */
const ACTIVE_WITHIN_DAYS = 13

export const RATING_LABEL: Record<CompanionChapterRating, string> = {
  LIGHTER: 'Nhẹ hơn',
  SAME: 'Như cũ',
  HEAVIER: 'Nặng hơn',
  UNSURE: 'Chưa chắc',
}

/** One decimal with the Vietnamese comma: 7,4. */
export const decimal = (value: number) =>
  (Math.round(value * 10) / 10).toFixed(1).replace('.', ',')
const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length

// ---- WHO-5 --------------------------------------------------------------------------------------------------

export const WHO5_ITEMS = [
  'Tôi thấy vui vẻ, tinh thần phấn chấn.',
  'Tôi thấy bình tĩnh, thư thái.',
  'Tôi thấy năng động, có sức sống.',
  'Tôi thức dậy thấy khoẻ khoắn, được nghỉ ngơi đủ.',
  'Ngày thường của tôi có nhiều điều tôi quan tâm.',
] as const
/** Answers in the order shown, each worth its number (0-5). */
export const WHO5_OPTIONS = [
  { value: 5, label: 'Mọi lúc' },
  { value: 4, label: 'Hầu hết thời gian' },
  { value: 3, label: 'Hơn nửa thời gian' },
  { value: 2, label: 'Ít hơn nửa thời gian' },
  { value: 1, label: 'Thỉnh thoảng' },
  { value: 0, label: 'Không lúc nào' },
] as const

/** WHO-5 on its 0-100 scale: the raw sum times four. */
export const who5Score = (items: readonly number[]) =>
  items.reduce((sum, item) => sum + item, 0) * 4

export type Who5Verdict =
  'CLEARLY_BETTER' | 'A_BIT_BETTER' | 'SAME' | 'A_BIT_WORSE' | 'WORSE'

/** Start and end are 0-100 scores; a change of ten points or more is a clear one. */
export function who5Verdict(start: number, end: number): Who5Verdict {
  const change = end - start
  if (change >= 10) return 'CLEARLY_BETTER'
  if (change > 0) return 'A_BIT_BETTER'
  if (change === 0) return 'SAME'
  return change > -10 ? 'A_BIT_WORSE' : 'WORSE'
}
export const isWorse = (verdict: Who5Verdict) =>
  verdict === 'A_BIT_WORSE' || verdict === 'WORSE'
/** The end score at or below this asks for a person's help, whatever the change. */
export const lowWellbeing = (end: number) => end <= 28

export const VERDICT_SENTENCE: Record<Who5Verdict, string> = {
  CLEARLY_BETTER: 'Có. Chỉ số an lạc tăng rõ.',
  A_BIT_BETTER: 'Khá hơn một chút.',
  SAME: 'Chưa đổi nhiều.',
  A_BIT_WORSE: 'Tuần này nặng hơn lúc đầu.',
  WORSE: 'Tuần này nặng hơn lúc đầu.',
}

// ---- the stress chặng itself --------------------------------------------------------------------------------

const shift = (date: string, days: number) => {
  const day = new Date(`${date}T00:00:00.000Z`)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}
export const chapterEnd = (startedOn: string) =>
  shift(startedOn, STRESS_CHAPTER_DAYS - 1)

/** The open stress chặng: the latest one with no closing WHO-5, started at most 13 days ago. */
export function activeStressChapter(
  chapters: readonly CompanionChapter[],
  today: string,
): CompanionChapter | null {
  const open = chapters
    .filter((item) => item.kind === 'STRESS' && !item.who5End)
    .filter((item) => {
      const age = daysBetween(item.startedOn, today)
      return age >= 0 && age <= ACTIVE_WITHIN_DAYS
    })
    .sort((a, b) => a.startedOn.localeCompare(b.startedOn))
  return open.at(-1) ?? null
}
/** Day n of an open chặng: 1 on the day it starts. */
export const chapterDay = (startedOn: string, today: string) =>
  daysBetween(startedOn, today) + 1

type Done = CompanionStressSession & { after: number }
const drop = (item: Done) => item.before - item.after

/** The finished sessions of the first seven days, oldest first. */
export function chapterSessions(
  sessions: readonly CompanionStressSession[],
  startedOn: string,
): Done[] {
  const last = chapterEnd(startedOn)
  return sessions
    .filter(
      (item): item is Done =>
        item.after !== null &&
        item.localDate >= startedOn &&
        item.localDate <= last,
    )
    .sort(
      (a, b) =>
        a.localDate.localeCompare(b.localDate) ||
        a.createdAt.localeCompare(b.createdAt),
    )
}

const halves = <T>(list: readonly T[]) => {
  const cut = Math.floor(list.length / 2)
  return [list.slice(0, cut), list.slice(cut)] as const
}

export const sessionAverages = (list: readonly Done[]) =>
  list.length
    ? {
        count: list.length,
        before: mean(list.map((item) => item.before)),
        after: mean(list.map((item) => item.after)),
      }
    : null

/** Stress below this counts as settled; sessions that began below it have nothing to settle. */
const SETTLED_BELOW = 5

export type Settled = Readonly<{ settled: number; total: number }>
/**
 * Of the sessions that began at 5 or more, how many ended below 5, in the first half of the chặng (days 1-3) and the
 * second (days 4-7). Null when either half has no such session: nothing to compare.
 */
export function coolDown(
  list: readonly Done[],
  startedOn: string,
): { first: Settled; second: Settled } | null {
  const half = (late: boolean) => {
    const eligible = list.filter(
      (item) =>
        item.before >= SETTLED_BELOW &&
        daysBetween(startedOn, item.localDate) >= 3 === late,
    )
    return {
      settled: eligible.filter((item) => item.after < SETTLED_BELOW).length,
      total: eligible.length,
    }
  }
  const first = half(false)
  const second = half(true)
  return first.total === 0 || second.total === 0 ? null : { first, second }
}

/** The change as a signed number of levels: positive went down. Zero after rounding is "no change". */
export const changeText = (down: number) =>
  Math.round(down * 10) === 0
    ? 'không đổi'
    : down > 0
      ? `hạ trung bình ${decimal(down)} bậc`
      : `tăng trung bình ${decimal(-down)} bậc`

export function toolRanking(list: readonly Done[]) {
  const tools = ['BREATHE', 'STRETCH', 'WRITE_OFF', 'NONE'] as const
  return tools
    .flatMap((tool) => {
      const own = list.filter((item) => item.tool === tool)
      return own.length
        ? [{ tool, count: own.length, drop: mean(own.map(drop)) }]
        : []
    })
    .sort((a, b) => b.drop - a.drop || b.count - a.count)
}

export type Trigger = Readonly<{
  factor: CompanionStressFactor
  label: string
  count: number
  /** Fewer in the second half than in the first. */
  fewer: boolean
}>
/** The three factors named most often, with how the halves compare. */
export function triggers(list: readonly Done[]): Trigger[] {
  const [first, second] = halves(list)
  const times = (part: readonly Done[], factor: CompanionStressFactor) =>
    part.filter((item) => item.factors.includes(factor)).length
  return STRESS_FACTORS.map(({ value, label }) => ({
    factor: value,
    label,
    count: times(list, value),
    fewer: times(second, value) < times(first, value),
  }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
}

// ---- the plan chặng (14 days) -------------------------------------------------------------------------------

const levelsOf = (days: readonly ChapterDay[], from: number, to: number) =>
  days
    .slice(from, to)
    .flatMap((day) => (day.emotionLevel === null ? [] : [day.emotionLevel]))

/** Average emotion level of days 1-7 against 8-14; null when a half has fewer than two check-ins. */
export function moodHalves(days: readonly ChapterDay[] | null) {
  if (!days) return null
  const first = levelsOf(days, 0, 7)
  const second = levelsOf(days, 7, 14)
  return first.length < 2 || second.length < 2
    ? null
    : { first: mean(first), second: mean(second) }
}

/**
 * Days from a low check-in (2 or less) to the next one of 3 or more, averaged per half by the low day. A half with no
 * recovered low day is null; both null is null.
 */
export function recovery(days: readonly ChapterDay[] | null) {
  if (!days) return null
  const taken = days.flatMap((day, index) =>
    day.emotionLevel === null ? [] : [{ index, level: day.emotionLevel }],
  )
  const spans: { half: 0 | 1; days: number }[] = []
  taken.forEach((point, at) => {
    if (point.level > 2) return
    const next = taken.slice(at + 1).find((later) => later.level >= 3)
    if (next)
      spans.push({
        half: point.index < 7 ? 0 : 1,
        days: next.index - point.index,
      })
  })
  const of = (half: 0 | 1) => {
    const own = spans
      .filter((item) => item.half === half)
      .map((item) => item.days)
    return own.length ? mean(own) : null
  }
  const result = { first: of(0), second: of(1) }
  return result.first === null && result.second === null ? null : result
}

export type PlanVerdict = 'BETTER' | 'SAME' | 'WORSE' | 'UNKNOWN'
export function planVerdict(chapter: LookBackChapter): PlanVerdict {
  const mood = moodHalves(chapter.days)
  const up = chapter.screening.some((item) => item.direction === 'INCREASED')
  const down = chapter.screening.some((item) => item.direction === 'DECREASED')
  const compared =
    mood !== null ||
    chapter.screening.some((item) => item.direction !== 'INSUFFICIENT_DATA')
  const moodUp = !!mood && mood.second >= mood.first + 0.5
  const moodDown = !!mood && mood.second <= mood.first - 0.5
  // Any sign of getting worse wins, even against a band going down: a missed decline costs more than a missed gain.
  if (up || moodDown) return 'WORSE'
  if (moodUp || down) return 'BETTER'
  return compared ? 'SAME' : 'UNKNOWN'
}
export const PLAN_VERDICT_SENTENCE: Record<
  Exclude<PlanVerdict, 'UNKNOWN'>,
  string
> = {
  BETTER: 'Có, nhẹ hơn tuần đầu.',
  SAME: 'Chưa đổi nhiều.',
  WORSE: 'Chặng này nặng hơn. Nói chuyện với chuyên gia có thể giúp.',
}

/** The user's own rating and the WHO-5 change point opposite ways: both are shown, neither is corrected. */
export const ratingDisagrees = (
  rating: CompanionChapterRating | null,
  verdict: Who5Verdict,
) =>
  (rating === 'LIGHTER' && isWorse(verdict)) ||
  (rating === 'HEAVIER' && !isWorse(verdict) && verdict !== 'SAME')
