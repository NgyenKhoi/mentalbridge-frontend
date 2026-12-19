import type { AchievementItem } from '../api/browser-achievements'
import { isEarned } from '../achievement-celebration'
import type { FlowerSpecies, MilestoneAchievement } from '../types/achievements'

const appearances: readonly [
  FlowerSpecies,
  string,
  string,
  number,
  number,
  number,
][] = [
  ['chamomile', '#F59E0B', '#78350F', -4.45, 1.85, 1.08],
  ['sunburst', '#F97316', '#5C2D11', -2.2, 0.55, 1.12],
  ['chamomile', '#FACC15', '#854D0E', -1.85, 2.35, 1.04],
  ['camellia', '#EC4899', '#FDE047', -0.2, -0.95, 1.24],
  ['wildrose', '#FB7185', '#FEF08A', 0.75, 2.2, 1.04],
  ['lavender', '#8B5CF6', '#F3E8FF', 2.35, -1.75, 1.1],
  ['lotus', '#0EA5E9', '#FDE68A', 1.35, -0.05, 1.1],
  ['bellflower', '#6366F1', '#FEF9C3', 3.15, 1.35, 1.08],
  ['camellia', '#FB923C', '#FEF08A', 3.95, -0.95, 1.14],
  ['wildrose', '#E11D48', '#FDE047', 5.05, 0.65, 1.12],
  ['lotus', '#7C3AED', '#FDE68A', 0.2, -2.65, 1.2],
]

type GardenEntry = readonly [
  id: string,
  appearance: number,
  reward: string,
  label: string,
  position?: readonly [number, number],
]
const entries: readonly GardenEntry[] = [
  ['journal.first-entry', 0, 'tree-west', 'Cây hoa vàng phía tây'],
  ['journal.streak-3-days', 1, 'butterfly-gold-0', 'Bướm vàng dạo vườn'],
  ['journal.streak-7-days', 2, 'bird', 'Chim nhỏ trên ghế gỗ'],
  ['emotion.first-check-in', 3, 'butterfly-rose-0', 'Bướm hồng bên hoa trà'],
  ['emotion.streak-3-days', 4, 'koi-kohaku-0', 'Cá Koi Kohaku trắng cam'],
  ['emotion.streak-7-days', 5, 'bunny', 'Thỏ trắng trên đồi'],
  ['resource.first-completion', 6, 'koi-gold', 'Cá Koi vàng Yamabuki'],
  ['resource.variety-3', 7, 'dragonfly-0', 'Chuồn chuồn ánh xanh'],
  ['resource.practice-3-days', 8, 'tree-east-0', 'Cây anh đào hồng'],
  ['resource.practice-7-days', 9, 'koi-crimson', 'Cá Koi Crimson đỏ trắng'],
  ['journey.new-chapter', 10, '', 'Đóa hoa cho một chương mới'],
  [
    'companion.first-message',
    3,
    'butterfly-rose-1',
    'Bướm ngọc bên đồi',
    [-3.5, 3.1],
  ],
  ['journal.days-3', 1, 'butterfly-gold-1', 'Bướm cam dạo vườn', [-5.4, 0.3]],
  ['journal.days-7', 8, 'tree-east-1', 'Cây hoa mơ phía đông', [-2.8, 1.4]],
  ['journal.days-14', 10, 'koi-royal', 'Cá Royal Koi vàng lớn', [-0.65, 3.15]],
  [
    'emotion.days-3',
    4,
    'koi-kohaku-1',
    'Cá Koi Kohaku cam trắng',
    [1.65, 3.35],
  ],
  ['emotion.days-7', 5, 'deer', 'Hươu sao nhìn mặt hồ', [3.75, 2.65]],
  ['emotion.days-14', 10, 'swan-0', 'Thiên nga trắng trên hồ', [5.15, 1.95]],
  [
    'resource.variety-5',
    7,
    'dragonfly-1',
    'Chuồn chuồn thứ hai',
    [-1.1, -1.25],
  ],
  [
    'resource.variety-7',
    6,
    'koi-emerald',
    'Cá chép ngọc lục bảo',
    [1.65, -2.85],
  ],
  [
    'resource.practice-14-days',
    9,
    'swan-1',
    'Thiên nga trắng đồng hành',
    [3.4, -2.9],
  ],
]

export const GARDEN_REWARDS = entries
  .filter((entry) => entry[2])
  .map((entry) => entry[2])

export const statusLabel: Record<AchievementItem['status'], string> = {
  EARNED: 'Đã ghi nhận',
  GRANDFATHERED: 'Được giữ theo quy tắc trước',
  UNEARNED: 'Đang ươm mầm',
  SOURCE_UNAVAILABLE: 'Chưa thể xác minh',
  DEFERRED: 'Chưa mở trong phiên bản này',
}

export const domainLabel: Record<AchievementItem['domain'], string> = {
  JOURNAL: 'Nhật ký',
  EMOTION_CHECK_IN: 'Cảm xúc',
  RESOURCE: 'Tài nguyên',
  COMPANION: 'Trò chuyện với Mầm',
  JOURNEY: 'Chặng mới',
}

export const unitLabel: Record<
  NonNullable<AchievementItem['progress']>['unit'],
  string
> = {
  EVENT: 'lần đã lưu',
  CONSECUTIVE_DAY: 'ngày liền nhau từng ghi nhận',
  DISTINCT_DAY: 'ngày khác nhau',
  DISTINCT_RESOURCE: 'tài nguyên khác nhau',
  PRACTICE_DAY: 'ngày thực hành khác nhau',
}

export function localDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

export function toGardenMilestones(
  items: readonly AchievementItem[],
): MilestoneAchievement[] {
  const latest = items
    .filter((item) => isEarned(item) && item.unlockedAt)
    .sort(
      (a, b) => Date.parse(b.unlockedAt!) - Date.parse(a.unlockedAt!),
    )[0]?.definitionId
  return items.map((item) => {
    const entry = entries.find(([id]) => id === item.definitionId)
    const appearance = appearances[entry?.[1] ?? 0]
    const [species, petalColor, centerColor, x, z, scale] = appearance
    const stage = isEarned(item)
      ? 'bloomed'
      : item.status === 'UNEARNED' && (item.progress?.current ?? 0) > 0
        ? 'sprouting'
        : 'locked'
    return {
      id: item.definitionId,
      order: entry ? entries.indexOf(entry) + 1 : 22,
      title: item.title,
      shortLabel: item.title,
      category:
        item.domain === 'JOURNAL' || item.domain === 'COMPANION'
          ? 'journal'
          : item.domain === 'EMOTION_CHECK_IN'
            ? 'emotion'
            : item.domain === 'JOURNEY'
              ? 'chapter'
              : item.definitionId.includes('practice')
                ? 'practice'
                : 'resource',
      species,
      petalColor,
      centerColor,
      stage,
      backendStatus: item.status,
      rewardIds: entry?.[2] ? [entry[2]] : [],
      sourceHref:
        item.status !== 'UNEARNED'
          ? null
          : item.domain === 'JOURNAL'
            ? '/journal'
            : item.domain === 'EMOTION_CHECK_IN'
              ? '/dashboard'
              : item.domain === 'RESOURCE'
                ? '/resources'
                : item.domain === 'COMPANION'
                  ? '/ai-companion'
                  : null,
      unlockedAt: item.unlockedAt ? localDate(item.unlockedAt) : undefined,
      story: item.description,
      promptHint: item.progress
        ? `${item.progress.current}/${item.progress.target} ${unitLabel[item.progress.unit]}`
        : statusLabel[item.status],
      reward: {
        kind: 'flora',
        label: entry?.[3] ?? 'Đóa hoa trong vườn',
        detail: entry?.[3] ?? 'Đóa hoa trong vườn',
      },
      isLatest: item.definitionId === latest,
      gardenPos: { x: entry?.[4]?.[0] ?? x, z: entry?.[4]?.[1] ?? z, scale },
    }
  })
}

export function gardenStats(milestones: readonly MilestoneAchievement[]) {
  const rewards = milestones
    .filter((item) => item.stage === 'bloomed')
    .flatMap((item) => item.rewardIds)
  return {
    bloomed: milestones.filter((item) => item.stage === 'bloomed').length,
    fish: 2 + rewards.filter((id) => id.startsWith('koi-')).length,
    wildlife:
      2 +
      rewards.filter((id) => !id.startsWith('koi-') && !id.startsWith('tree-'))
        .length,
    trees: rewards.filter((id) => id.startsWith('tree-')).length,
  }
}
