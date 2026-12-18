import type {
  CompanionChapter,
  CompanionStressFactor,
  CompanionStressSession,
  CompanionStressTool,
} from '@/mam/core/companion-contract'
import { daysBetween } from '@/mam/core/mam-trajectory'

export const STRESS_DAYS = 7
export const MAX_STRESS_FACTORS = 3
export const STRESS_FACTORS: readonly {
  value: CompanionStressFactor
  label: string
}[] = [
  { value: 'sleep', label: 'Ngủ' },
  { value: 'work', label: 'Công việc' },
  { value: 'study', label: 'Học' },
  { value: 'family', label: 'Gia đình' },
  { value: 'friends', label: 'Bạn bè' },
  { value: 'health', label: 'Sức khỏe' },
  { value: 'other', label: 'Khác' },
]
export const WHO5_ITEMS = [
  'Tôi thấy vui vẻ, tinh thần phấn chấn.',
  'Tôi thấy bình tĩnh, thư thái.',
  'Tôi thấy năng động, có sức sống.',
  'Tôi thức dậy thấy khoẻ khoắn, được nghỉ ngơi đủ.',
  'Ngày thường của tôi có nhiều điều tôi quan tâm.',
] as const
export const WHO5_OPTIONS = [
  { value: 5, label: 'Mọi lúc' },
  { value: 4, label: 'Hầu hết thời gian' },
  { value: 3, label: 'Hơn nửa thời gian' },
  { value: 2, label: 'Ít hơn nửa thời gian' },
  { value: 1, label: 'Thỉnh thoảng' },
  { value: 0, label: 'Không lúc nào' },
] as const
export const TOOL_LABEL: Record<NonNullable<CompanionStressTool>, string> = {
  BREATHE: 'Thở chậm',
  STRETCH: 'Thả lỏng cơ thể',
  WRITE_OFF: 'Viết ra điều đang nặng lòng',
  NONE: 'Không dùng bài tập',
}
export type QuickTool = 'BREATHE' | 'STRETCH'
export const isQuickTool = (tool: CompanionStressTool): tool is QuickTool =>
  tool === 'BREATHE' || tool === 'STRETCH'
export const who5Score = (items: readonly number[]) =>
  items.reduce((sum, value) => sum + value, 0) * 4

export function activeStressChapter(
  chapters: readonly CompanionChapter[],
  today: string,
) {
  return (
    chapters
      .filter((chapter) => chapter.kind === 'STRESS' && !chapter.who5End)
      .filter((chapter) => {
        const age = daysBetween(chapter.startedOn, today)
        return age >= 0 && age <= 13
      })
      .sort((a, b) => a.startedOn.localeCompare(b.startedOn))
      .at(-1) ?? null
  )
}

export const chapterDay = (startedOn: string, today: string) =>
  daysBetween(startedOn, today) + 1
export const sessionDay = (startedOn: string, localDate: string) =>
  daysBetween(startedOn, localDate) + 1
export function chapterSessions(
  sessions: readonly CompanionStressSession[],
  startedOn: string,
) {
  return sessions
    .filter(
      (item): item is CompanionStressSession & { after: number } =>
        item.after !== null &&
        sessionDay(startedOn, item.localDate) >= 1 &&
        sessionDay(startedOn, item.localDate) <= STRESS_DAYS,
    )
    .sort(
      (a, b) =>
        a.localDate.localeCompare(b.localDate) ||
        a.createdAt.localeCompare(b.createdAt),
    )
}
export function recallSession(
  sessions: readonly CompanionStressSession[],
  today: string,
) {
  return (
    sessions
      .filter(
        (item) =>
          item.after !== null &&
          daysBetween(item.localDate, today) === 1 &&
          item.before - item.after >= 2,
      )
      .sort(
        (a, b) =>
          a.localDate.localeCompare(b.localDate) ||
          a.createdAt.localeCompare(b.createdAt),
      )
      .at(-1) ?? null
  )
}
export function previousFinished(
  sessions: readonly CompanionStressSession[],
  exceptId?: string,
) {
  return (
    sessions
      .filter((item) => item.after !== null && item.id !== exceptId)
      .sort(
        (a, b) =>
          b.localDate.localeCompare(a.localDate) ||
          b.createdAt.localeCompare(a.createdAt),
      )
      .at(0) ?? null
  )
}
export function bestTool(sessions: readonly CompanionStressSession[]) {
  const scores = new Map<QuickTool, { total: number; count: number }>()
  for (const item of sessions) {
    if (item.after === null || !isQuickTool(item.tool)) continue
    const current = scores.get(item.tool) ?? { total: 0, count: 0 }
    current.total += item.before - item.after
    current.count += 1
    scores.set(item.tool, current)
  }
  return [...scores.entries()]
    .filter(([, value]) => value.count >= 2)
    .sort((a, b) => b[1].total / b[1].count - a[1].total / a[1].count)
    .at(0)?.[0] ?? null
}
export const todayOpenSession = (
  sessions: readonly CompanionStressSession[],
  today: string,
  startedOn?: string | null,
) =>
  sessions
    .filter(
      (item) =>
        item.localDate === today &&
        item.after === null &&
        (!startedOn ||
          (sessionDay(startedOn, item.localDate) >= 1 &&
            sessionDay(startedOn, item.localDate) <= STRESS_DAYS)),
    )
    .at(-1) ?? null
export const needsHelp = (before: number, after: number) =>
  after >= 9 || before === 10
export function resultCopy(
  before: number,
  after: number,
): { text: string; action?: { href: string; label: string } } {
  const drop = before - after
  if (drop >= 2) return { text: `Nhẹ đi ${drop} bậc.` }
  if (drop === 1) return { text: 'Nhẹ đi chút xíu.' }
  if (drop === 0)
    return { text: 'Vẫn vậy. Có hôm cần nhiều hơn một lần, không sao cả.' }
  return {
    text: 'Căng hơn lúc đầu. Mình nói tiếp với Mầm nhé?',
    action: { href: '/ai-companion', label: 'Nói với Mầm' },
  }
}
