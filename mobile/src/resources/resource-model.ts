import type { PlanResourceAction } from './resource-hub-api'
import type {
  ResourceCategory,
  ResourceDetail,
  ResourceProgressItem,
  ResourceSummary,
} from './resource-contract'

export function resourceFormat(resource: ResourceSummary) {
  if (resource.interactionType === 'VIDEO_TRANSCRIPT') return 'Video'
  if (resource.interactionType === 'STRUCTURED_READER') return 'Bài đọc'
  return 'Thực hành'
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : undefined
}

function textList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry) => {
    const direct = text(entry)
    if (direct) return [direct]
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return []
    const label = text((entry as Record<string, unknown>).label)
    return label ? [label] : []
  })
}

export function structuredResourceContent(resource: ResourceDetail) {
  const content = resource.structuredContent
  const overview = text(content.overview) ?? text(resource.contentBody)
  return {
    overview,
    whenUseful: text(content.whenUseful),
    keyIdeas: textList(content.keyIdeas),
    steps: textList(content.steps),
    cautions: textList(content.cautions),
    nextStep: text(content.nextStep),
  }
}

export type ResourceAction = Readonly<{
  id: string
  label: string
  seconds?: number
}>

export function resourceActions(resource: ResourceDetail): ResourceAction[] {
  const steps = resource.interactionConfig.steps
  if (!Array.isArray(steps)) return []
  return steps.flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return []
    const value = entry as Record<string, unknown>
    const id = text(value.id)
    const label = text(value.label)
    if (!id || !/^[A-Za-z0-9:_-]{1,64}$/.test(id) || !label) return []
    const seconds = value.seconds
    return [
      {
        id,
        label,
        ...(Number.isSafeInteger(seconds) &&
        (seconds as number) > 0 &&
        (seconds as number) <= 7200
          ? { seconds: seconds as number }
          : {}),
      },
    ]
  })
}

function boundedInteger(value: unknown, minimum: number, maximum: number) {
  return Number.isSafeInteger(value) &&
    (value as number) >= minimum &&
    (value as number) <= maximum
    ? (value as number)
    : undefined
}

export function resourceTimerSeconds(resource: ResourceDetail) {
  if (resource.completionMode !== 'TIMED') return undefined
  const configured = boundedInteger(
    resource.interactionConfig.durationSeconds,
    1,
    7200,
  )
  if (configured) return configured

  if (resource.interactionType === 'BREATHING_PACER') {
    const inhale = boundedInteger(
      resource.interactionConfig.inhaleSeconds,
      1,
      60,
    )
    const exhale = boundedInteger(
      resource.interactionConfig.exhaleSeconds,
      1,
      60,
    )
    const hold =
      boundedInteger(resource.interactionConfig.holdSeconds, 0, 60) ?? 0
    const cycles = boundedInteger(resource.interactionConfig.cycles, 1, 120)
    if (inhale && exhale && cycles) {
      return Math.min(7200, (inhale + hold + exhale) * cycles)
    }
  }

  const actionSeconds = resourceActions(resource).reduce(
    (total, action) => total + (action.seconds ?? 0),
    0,
  )
  return actionSeconds > 0 ? Math.min(7200, actionSeconds) : undefined
}

export function breathingPractice(resource: ResourceDetail) {
  const config = resource.interactionConfig
  const inhale = boundedInteger(config.inhaleSeconds, 1, 60) ?? 4
  const hold = boundedInteger(config.holdSeconds, 0, 60) ?? 0
  const exhale = boundedInteger(config.exhaleSeconds, 1, 60) ?? 6
  const phases = [
    { id: 'inhale', label: 'Hít vào', hint: 'Nhẹ qua mũi', seconds: inhale },
    ...(hold
      ? [
          {
            id: 'hold',
            label: 'Giữ nhẹ',
            hint: 'Không gắng sức',
            seconds: hold,
          },
        ]
      : []),
    {
      id: 'exhale',
      label: 'Thở ra',
      hint: 'Chậm và tự nhiên',
      seconds: exhale,
    },
  ]
  // The web breathing experience uses the published session length, which may
  // end partway through the final cycle.
  const durationSeconds = Math.min(7200, resource.expectedDurationMinutes * 60)
  const cycleSeconds = inhale + hold + exhale
  return {
    phases,
    durationSeconds,
    cycleSeconds,
    cycleCount: Math.floor(durationSeconds / cycleSeconds),
  }
}

export function breathingPhase(
  practice: ReturnType<typeof breathingPractice>,
  remainingSeconds: number,
) {
  const elapsed = Math.max(0, practice.durationSeconds - remainingSeconds)
  let position = elapsed % practice.cycleSeconds
  for (const phase of practice.phases) {
    if (position < phase.seconds)
      return { ...phase, remaining: Math.ceil(phase.seconds - position) }
    position -= phase.seconds
  }
  return { ...practice.phases[0]!, remaining: practice.phases[0]!.seconds }
}

export function localDateInTimeZone(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

export function shiftLocalDate(localDate: string, days: number) {
  const [year, month, day] = localDate.split('-').map(Number)
  const value = new Date(Date.UTC(year!, month! - 1, day! + days))
  return value.toISOString().slice(0, 10)
}

export function recentLocalDates(today: string) {
  return Array.from({ length: 7 }, (_, index) =>
    shiftLocalDate(today, index - 6),
  )
}

export function progressFor(
  progress: readonly ResourceProgressItem[],
  resourceId: string,
  localDate: string,
) {
  return progress.find(
    (item) => item.resourceId === resourceId && item.localDate === localDate,
  )
}

export type DifficultyFilter = 'all' | 'short' | 'medium' | 'challenge'
export type ResourceDifficulty = 'GENTLE' | 'BALANCED' | 'CHALLENGE'

// Web `resourcePresentation`: difficulty follows the category, minutes the published duration.
const difficultyByCategory: Readonly<
  Record<ResourceCategory, ResourceDifficulty>
> = {
  BREATHING: 'GENTLE',
  MEDITATION: 'BALANCED',
  ARTICLE: 'GENTLE',
  VIDEO: 'BALANCED',
  JOURNALING: 'CHALLENGE',
  COMMUNITY: 'CHALLENGE',
}

export const difficultyFilters: readonly {
  value: DifficultyFilter
  label: string
}[] = [
  { value: 'all', label: 'Tất cả kho báu' },
  { value: 'short', label: 'Dễ chịu (<5p)' },
  { value: 'medium', label: 'Vừa sức (5–10p)' },
  { value: 'challenge', label: 'Thử thách nhẹ' },
]

export const difficultyPills: Readonly<
  Record<ResourceDifficulty, { label: string; background: string; ink: string }>
> = {
  GENTLE: { label: 'Dễ chịu', background: '#E3F6EE', ink: '#127A58' },
  BALANCED: { label: 'Vừa sức', background: '#FFF2D6', ink: '#9A6200' },
  CHALLENGE: { label: 'Thử thách nhẹ', background: '#FFF0E3', ink: '#8C4F20' },
}

export function resourceDifficulty(resource: ResourceSummary) {
  return difficultyByCategory[resource.category]
}

export function matchesDifficultyFilter(
  resource: ResourceSummary,
  filter: DifficultyFilter,
) {
  const minutes = resource.expectedDurationMinutes
  if (filter === 'short') return minutes < 5
  if (filter === 'medium') return minutes >= 5 && minutes <= 10
  if (filter === 'challenge')
    return resourceDifficulty(resource) === 'CHALLENGE'
  return true
}

const typeBadges: Readonly<Record<ResourceCategory, string>> = {
  VIDEO: 'XEM & NGHE',
  ARTICLE: 'BÀI ĐỌC',
  BREATHING: 'HƠI THỞ',
  COMMUNITY: 'VẬN ĐỘNG NHẸ',
  MEDITATION: 'THỰC HÀNH',
  JOURNALING: 'THỰC HÀNH',
}
export const resourceTypeBadge = (resource: ResourceSummary) =>
  typeBadges[resource.category]

/** Web hub: the highlighted practice, else the first practice, else the first resource. */
export function pickFeature(resources: readonly ResourceSummary[]) {
  return (
    resources.find((resource) =>
      resource.title
        .toLocaleLowerCase('vi-VN')
        .includes('ba phút nhận biết hiện tại'),
    ) ??
    resources.find((resource) => resource.resourceKind === 'PRACTICE') ??
    resources[0]
  )
}

export function heroTitle(resource: ResourceSummary) {
  return resource.title === 'Ba phút nhận biết hiện tại'
    ? 'Ba phút nhận biết hiện tại: Đón năng lượng an yên'
    : resource.title
}

/** One breathing, meditation, community, article and video first, then the rest, without repeats. */
export function curateResources(resources: readonly ResourceSummary[]) {
  const first = (category: ResourceCategory) =>
    resources.filter((resource) => resource.category === category).slice(0, 1)
  return [
    ...first('BREATHING'),
    ...first('MEDITATION'),
    ...first('COMMUNITY'),
    ...first('ARTICLE'),
    ...first('VIDEO'),
    ...resources,
  ].filter(
    (resource, index, all) =>
      all.findIndex((entry) => entry.id === resource.id) === index,
  )
}

export function heroDateLabel(localDate: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${localDate}T12:00:00.000Z`))
}

export function weekdayShort(localDate: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${localDate}T12:00:00.000Z`))
}

export function planResourceStatus(action: PlanResourceAction) {
  if (!action.today) return 'Không có lịch hôm nay'
  if (action.today.displayState === 'SKIPPED') return 'Để hôm khác'
  return action.today.displayState === 'COMPLETED' ? 'Đã ghi nhận' : 'Chưa làm'
}

export function planResourceSchedule(action: PlanResourceAction) {
  if (action.today) return 'Hôm nay'
  const schedule = action.schedule
  if (!schedule) return 'Không có lịch hôm nay'
  if (schedule.recurrenceType === 'DAILY') return 'Hằng ngày'
  if (schedule.recurrenceType === 'WEEKLY')
    return schedule.daysOfWeek
      .map((day) => (day === 7 ? 'Chủ nhật' : `Thứ ${day + 1}`))
      .join(', ')
  return new Intl.DateTimeFormat('vi-VN', {
    day: 'numeric',
    month: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${schedule.effectiveFrom}T12:00:00Z`))
}
