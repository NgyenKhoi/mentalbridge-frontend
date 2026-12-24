// Gỡ stress session: copy and the few rules that read the saved sessions. Pure, levels and enums only.
import type {
  CompanionStressFactor,
  CompanionStressSession,
  CompanionStressTool,
} from '@/lib/companion-state/contract'
import { daysBetween } from '@/features/mam/mam-trajectory'

export const STRESS_FACTORS: readonly Readonly<{
  value: CompanionStressFactor
  label: string
}>[] = [
  { value: 'sleep', label: 'Ngủ' },
  { value: 'work', label: 'Công việc' },
  { value: 'study', label: 'Học' },
  { value: 'family', label: 'Gia đình' },
  { value: 'friends', label: 'Bạn bè' },
  { value: 'health', label: 'Sức khỏe' },
  { value: 'other', label: 'Khác' },
]
export const MAX_STRESS_FACTORS = 3

type Tool = NonNullable<CompanionStressTool>
export const TOOL_LABEL: Record<Tool, string> = {
  BREATHE: 'Thở chậm',
  STRETCH: 'Giãn người',
  WRITE_OFF: 'Viết rồi đốt',
  NONE: 'Ngồi yên',
}

/** Calming tools that can run on their own ("Cứu nguy 2 phút"). */
export type QuickTool = 'BREATHE' | 'STRETCH'
export const isQuickTool = (value: unknown): value is QuickTool =>
  value === 'BREATHE' || value === 'STRETCH'

export const STRESS_HREF = '/go-stress'
export const quickStressHref = (tool: QuickTool) =>
  `${STRESS_HREF}?tool=${tool}&quick=1`

export type StressResult = Readonly<{
  text: string
  /** The one next step the line offers, when there is one. */
  action?: Readonly<{ href: string; label: string }>
}>

export function resultCopy(before: number, after: number): StressResult {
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

const SEVERE = 9
/** The result shows the way to people who help now: the level now is severe, or the session began at the top (10). */
export const needsHelp = (before: number, after: number) =>
  after >= SEVERE || before === 10

const finished = (sessions: readonly CompanionStressSession[]) =>
  sessions.filter(
    (item): item is CompanionStressSession & { after: number } =>
      item.after !== null,
  )
const dropOf = (item: { before: number; after: number }) =>
  item.before - item.after

/** The tool that took the stress down most on average, once two sessions went down at all; ties go to breathing. */
export function bestTool(
  sessions: readonly CompanionStressSession[],
): QuickTool | null {
  const done = finished(sessions)
  if (done.filter((item) => dropOf(item) >= 1).length < 2) return null
  const average = (tool: QuickTool) => {
    const own = done.filter((item) => item.tool === tool)
    return own.length
      ? own.reduce((sum, item) => sum + dropOf(item), 0) / own.length
      : null
  }
  const breathe = average('BREATHE')
  const stretch = average('STRETCH')
  if (breathe === null) return stretch === null ? null : 'STRETCH'
  return stretch !== null && stretch > breathe ? 'STRETCH' : 'BREATHE'
}

/** Yesterday's latest finished session that took the stress down by two or more, or null. */
export function recallSession(
  sessions: readonly CompanionStressSession[],
  today: string,
): (CompanionStressSession & { after: number }) | null {
  const matches = finished(sessions).filter(
    (item) => daysBetween(item.localDate, today) === 1 && dropOf(item) >= 2,
  )
  return matches.length ? matches[matches.length - 1] : null
}

/** The session before this one, for the "Lần trước" line. */
export const previousFinished = (
  sessions: readonly CompanionStressSession[],
  exceptId: string | null,
) => finished(sessions.filter((item) => item.id !== exceptId)).at(-1) ?? null
