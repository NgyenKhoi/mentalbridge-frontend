import type {
  AchievementCollection,
  AchievementItem,
} from '../api/browser-achievements'

const ids = [
  'journal.first-entry',
  'journal.streak-3-days',
  'journal.streak-7-days',
  'emotion.first-check-in',
  'emotion.streak-3-days',
  'emotion.streak-7-days',
  'resource.first-completion',
  'resource.variety-3',
  'resource.practice-3-days',
  'resource.practice-7-days',
  'companion.first-message',
  'journal.days-3',
  'journal.days-7',
  'journal.days-14',
  'emotion.days-3',
  'emotion.days-7',
  'emotion.days-14',
  'resource.variety-5',
  'resource.variety-7',
  'resource.practice-14-days',
  'journey.new-chapter',
] as const
const names = [
  'Trang viết đầu tiên',
  'Một nhịp viết ba ngày',
  'Một nhịp viết bảy ngày',
  'Lắng nghe cảm xúc đầu tiên',
  'Ba ngày lắng nghe cảm xúc',
  'Bảy ngày lắng nghe cảm xúc',
  'Tài nguyên đầu tiên đã hoàn thành',
  'Khám phá ba tài nguyên khác nhau',
  'Thực hành trong ba ngày khác nhau',
  'Thực hành trong bảy ngày khác nhau',
  'Lời chào đầu tiên với Mầm',
  'Ba ngày viết Nhật ký theo nhịp của bạn',
  'Bảy ngày viết Nhật ký theo nhịp của bạn',
  'Mười bốn ngày viết Nhật ký theo nhịp của bạn',
  'Ba ngày check-in theo nhịp của bạn',
  'Bảy ngày check-in theo nhịp của bạn',
  'Mười bốn ngày check-in theo nhịp của bạn',
  'Khám phá năm tài nguyên khác nhau',
  'Khám phá bảy tài nguyên khác nhau',
  'Thực hành trong mười bốn ngày khác nhau',
  'Một chương mới',
]

export function gardenFixture(earned = true): AchievementCollection {
  const items: AchievementItem[] = ids.map((definitionId, index) => {
    const deferred = definitionId === 'journey.new-chapter'
    const domain: AchievementItem['domain'] = definitionId.startsWith(
      'journal.',
    )
      ? 'JOURNAL'
      : definitionId.startsWith('emotion.')
        ? 'EMOTION_CHECK_IN'
        : definitionId.startsWith('resource.')
          ? 'RESOURCE'
          : definitionId.startsWith('companion.')
            ? 'COMPANION'
            : 'JOURNEY'
    const target = Number(
      definitionId.match(/(?:days-|variety-|practice-)(\d+)/)?.[1] ?? 1,
    )
    return {
      definitionId,
      domain,
      kind: deferred ? 'JOURNEY' : 'MILESTONE',
      tier: deferred ? 'JOURNEY' : 'FIRST_STEP',
      title: names[index],
      description: deferred
        ? 'Chỉ mở sau xác nhận chủ động phù hợp trong kế hoạch hỗ trợ.'
        : 'Một bước chăm sóc bản thân đã được lưu theo nhịp của bạn.',
      status: deferred ? 'DEFERRED' : earned ? 'EARNED' : 'UNEARNED',
      evidenceClass: deferred ? 'USER_CONFIRMED_JOURNEY' : 'OWNER_SOURCE_FACT',
      unlockedAt:
        earned && !deferred
          ? `2026-11-${String(index + 1).padStart(2, '0')}T05:00:00.000Z`
          : null,
      ruleVersion: 'achievement-rules-v1',
      privacy: 'PRIVATE',
      progress: deferred
        ? null
        : {
            current: earned ? target : 0,
            target,
            unit: definitionId.includes('.days-')
              ? 'DISTINCT_DAY'
              : definitionId.includes('streak-')
                ? 'CONSECUTIVE_DAY'
                : definitionId.includes('variety-')
                  ? 'DISTINCT_RESOURCE'
                  : definitionId.includes('practice-')
                    ? 'PRACTICE_DAY'
                    : 'EVENT',
          },
    }
  })
  return {
    visibilityState: 'VISIBLE',
    preferenceVersion: '0',
    policyVersion: 'achievement-rules-v1',
    calculatedAt: '2026-12-05T05:00:00.000Z',
    sources: (
      [
        'JOURNAL',
        'EMOTION_CHECK_IN',
        'RESOURCE',
        'COMPANION',
        'JOURNEY',
      ] as const
    ).map((domain) => ({
      domain,
      availability: domain === 'JOURNEY' ? 'DEFERRED' : 'AVAILABLE',
      asOfLocalDate: null,
    })),
    items,
  }
}
