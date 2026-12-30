// One definition of "this achievement is new to the user", shared by the
// gallery's page-local modal and the shell-wide celebration host.
import type {
  AchievementCollection,
  AchievementItem,
} from './api/browser-achievements'

const SEEN_PREFIX = 'mentalbridge_seen_achievements'
const NOTICE_PREFIX = 'mentalbridge_achievement_notice_shown'
export const seenAchievementsKey = (accountId: string) =>
  `${SEEN_PREFIX}:${accountId}`
export const achievementNoticeKey = (accountId: string) =>
  `${NOTICE_PREFIX}:${accountId}`
/** Dispatched after an action that may earn something (a Mầm AI message). */
export const ACHIEVEMENT_RECHECK_EVENT = 'mentalbridge:achievements-recheck'

/**
 * Set when the shell's "new achievement" dialog (a server notification) has
 * already celebrated. The gallery then records what is earned instead of
 * celebrating the same flower a second time.
 */
export function noteAchievementNoticeShown(accountId: string | null) {
  if (!accountId) return
  try {
    localStorage.setItem(achievementNoticeKey(accountId), '1')
  } catch {
    // Storage blocked: the gallery may celebrate once more, harmless.
  }
}

function takeAchievementNotice(accountId: string | null) {
  if (!accountId) return false
  try {
    const key = achievementNoticeKey(accountId)
    const shown = localStorage.getItem(key) !== null
    if (shown) localStorage.removeItem(key)
    return shown
  } catch {
    return false
  }
}

export const isEarned = (item: AchievementItem) =>
  item.status === 'EARNED' || item.status === 'GRANDFATHERED'

export const achievementSeenKey = (item: AchievementItem) =>
  `${item.definitionId}:${item.unlockedAt}`

/** Null when nothing was ever stored (first run) or storage is unreadable. */
export function readSeenAchievements(
  accountId: string | null,
): Set<string> | null {
  if (!accountId) return null
  try {
    const stored = localStorage.getItem(seenAchievementsKey(accountId))
    const parsed: unknown = stored ? JSON.parse(stored) : null
    return Array.isArray(parsed)
      ? new Set(parsed.filter((key) => typeof key === 'string'))
      : null
  } catch {
    return null
  }
}

/** Merges into what is stored now, so two tabs or surfaces never overwrite each other. */
export function markAchievementsSeen(
  accountId: string | null,
  keys: readonly string[],
) {
  if (!accountId) return
  try {
    localStorage.setItem(
      seenAchievementsKey(accountId),
      JSON.stringify([...(readSeenAchievements(accountId) ?? []), ...keys]),
    )
  } catch {
    // Storage blocked: the worst case is that the next read celebrates again.
  }
}

/**
 * Earned achievements the user has not been shown, oldest first. The first
 * read on a device only records what is already earned (no celebration of
 * old achievements); a hidden collection never celebrates.
 */
export function findNewAchievements(
  collection: AchievementCollection,
  accountId: string | null,
): AchievementItem[] {
  // Keys from before accounts were separated belong to nobody in particular.
  try {
    localStorage.removeItem(SEEN_PREFIX)
    localStorage.removeItem(NOTICE_PREFIX)
  } catch {
    // Storage blocked: nothing was kept either.
  }
  if (collection.visibilityState !== 'VISIBLE') return []
  const earned = collection.items
    .filter((item) => isEarned(item) && item.unlockedAt)
    .sort((a, b) => Date.parse(a.unlockedAt!) - Date.parse(b.unlockedAt!))
  const seen = readSeenAchievements(accountId)
  const noticed = takeAchievementNotice(accountId)
  if (seen === null || noticed) {
    markAchievementsSeen(accountId, earned.map(achievementSeenKey))
    return []
  }
  return earned.filter((item) => !seen.has(achievementSeenKey(item)))
}
