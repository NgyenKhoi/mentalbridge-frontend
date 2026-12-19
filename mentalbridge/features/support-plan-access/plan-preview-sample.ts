/**
 * Fixed sample data and maths for the locked Plan preview. Nothing here comes
 * from, or can reach, the user's own plan.
 */

export interface PreviewTask {
  id: string
  title: string
  category: string
  durationMinutes: number
}

export type PreviewDayStatus =
  'done' | 'today-active' | 'today-done' | 'upcoming' | 'milestone'

export interface PreviewDay {
  dayNumber: number
  week: 1 | 2
  status: PreviewDayStatus
  label: string
}

export interface PreviewMetrics {
  dayNumber: number
  totalDays: number
  doneToday: number
  totalToday: number
  totalDoneActions: number
  dayProgressPct: number
  journeyProgressPct: number
  isDayComplete: boolean
  mamMessage: string
  mamMood: 'idle' | 'happy' | 'proud'
}

const BASE_COMPLETED_ACTIONS = 4
export const PREVIEW_DAY = 3
export const PREVIEW_TOTAL_DAYS = 14

export const PREVIEW_TASKS: readonly PreviewTask[] = [
  {
    id: 'sleep-article',
    title: 'Đọc một bài ngắn về giấc ngủ',
    category: 'Kiến thức nhẹ',
    durationMinutes: 5,
  },
  {
    id: 'evening-mood',
    title: 'Ghi lại cảm xúc buổi tối',
    category: 'Nhật ký',
    durationMinutes: 2,
  },
  {
    id: 'box-breath',
    title: 'Thở chậm 4 nhịp trước khi ngủ',
    category: 'Thực hành',
    durationMinutes: 3,
  },
]

export function togglePreviewTask(
  completedIds: readonly string[],
  taskId: string,
): string[] {
  return completedIds.includes(taskId)
    ? completedIds.filter((id) => id !== taskId)
    : [...completedIds, taskId]
}

export function computePlanPreviewMetrics(
  completedIds: readonly string[],
  tasks: readonly PreviewTask[] = PREVIEW_TASKS,
): PreviewMetrics {
  const known = new Set(tasks.map((task) => task.id))
  const doneToday = completedIds.filter((id) => known.has(id)).length
  const totalToday = tasks.length
  const share = totalToday > 0 ? doneToday / totalToday : 0
  const isDayComplete = totalToday > 0 && doneToday === totalToday

  let mamMessage =
    'Chạm thử một việc ở khung “Hôm nay” để xem tiến triển 14 ngày tự động cập nhật.'
  let mamMood: PreviewMetrics['mamMood'] = 'idle'
  if (isDayComplete) {
    mamMessage =
      'Xong trọn hôm nay rồi! Khi dùng Plus, từng bước nhỏ như vậy sẽ tự kết thành bản đồ chòm sao ở ngày 14.'
    mamMood = 'proud'
  } else if (doneToday > 0) {
    mamMessage = `Hay lắm, đã cộng thêm ${doneToday} việc vào cột mốc Tuần 1. Bạn có thể đánh dấu tiếp hoặc đặt lại bản thử.`
    mamMood = 'happy'
  }

  return {
    dayNumber: PREVIEW_DAY,
    totalDays: PREVIEW_TOTAL_DAYS,
    doneToday,
    totalToday,
    totalDoneActions: BASE_COMPLETED_ACTIONS + doneToday,
    dayProgressPct: Math.round(share * 100),
    journeyProgressPct: Math.min(
      100,
      Math.round(((PREVIEW_DAY - 1 + share) / PREVIEW_TOTAL_DAYS) * 100),
    ),
    isDayComplete,
    mamMessage,
    mamMood,
  }
}

export function buildPreviewJourneyDays(isDayComplete: boolean): PreviewDay[] {
  return Array.from({ length: PREVIEW_TOTAL_DAYS }, (_, index) => {
    const dayNumber = index + 1
    const week = dayNumber <= 7 ? 1 : 2
    if (dayNumber < PREVIEW_DAY) {
      return {
        dayNumber,
        week,
        status: 'done',
        label: `Ngày ${dayNumber}: đã hoàn thành`,
      }
    }
    if (dayNumber === PREVIEW_DAY) {
      return {
        dayNumber,
        week,
        status: isDayComplete ? 'today-done' : 'today-active',
        label: isDayComplete
          ? `Ngày ${dayNumber} (hôm nay): đã hoàn thành hết việc`
          : `Ngày ${dayNumber} (hôm nay): đang diễn ra`,
      }
    }
    if (dayNumber === PREVIEW_TOTAL_DAYS) {
      return {
        dayNumber,
        week,
        status: 'milestone',
        label: `Ngày ${dayNumber}: mốc xem lại sau 14 ngày`,
      }
    }
    return {
      dayNumber,
      week,
      status: 'upcoming',
      label: `Ngày ${dayNumber}: sắp tới`,
    }
  })
}
