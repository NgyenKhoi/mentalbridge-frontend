// /resources (Mầm assist v1): one catalogue item that fits the minutes the user picked, by the category of today's
// emotion level. Deterministic, no model; only the level is read, never factors or notes.
import type { PublicResourceSummary } from '@/features/resources/api/browser-resources'
import type { Emotion } from '@/lib/emotion-check-in/contract'

export const BUDGETS = [3, 5, 10] as const

type Category = PublicResourceSummary['category']

const BY_EMOTION: Record<
  Emotion,
  Readonly<{ categories: readonly Category[]; reason: string }>
> = {
  VERY_LOW: {
    categories: ['BREATHING', 'MEDITATION'],
    reason: 'Bài ngắn, hợp để thả lỏng.',
  },
  LOW: {
    categories: ['BREATHING', 'MEDITATION'],
    reason: 'Bài ngắn, hợp để thả lỏng.',
  },
  OKAY: {
    categories: ['JOURNALING'],
    reason: 'Vài dòng để nhìn lại một ngày.',
  },
  GOOD: {
    categories: ['JOURNALING', 'ARTICLE'],
    reason: 'Bài nhẹ để giữ đà hôm nay.',
  },
  GREAT: {
    categories: ['JOURNALING', 'ARTICLE'],
    reason: 'Bài nhẹ để giữ đà hôm nay.',
  },
}

export type ResourcePick = Readonly<{
  resource: PublicResourceSummary
  reason: string
}>

/**
 * Published items within `budget` minutes, the matching categories first (the longest one that still fits comes
 * first), then any other item within budget. Empty only when nothing fits the minutes.
 */
export function rankResources(
  items: readonly PublicResourceSummary[],
  emotion: Emotion,
  budget: number,
): ResourcePick[] {
  const fits = items.filter(
    (item) =>
      item.status === 'PUBLISHED' && item.expectedDurationMinutes <= budget,
  )
  const { categories, reason } = BY_EMOTION[emotion]
  const order = (a: PublicResourceSummary, b: PublicResourceSummary) =>
    b.expectedDurationMinutes - a.expectedDurationMinutes ||
    a.title.localeCompare(b.title, 'vi')
  const matching = categories.flatMap((category) =>
    fits.filter((item) => item.category === category).sort(order),
  )
  const rest = fits.filter((item) => !matching.includes(item)).sort(order)
  return [
    ...matching.map((resource) => ({ resource, reason })),
    ...rest.map((resource) => ({
      resource,
      reason: `Vừa với ${budget} phút của bạn.`,
    })),
  ]
}
