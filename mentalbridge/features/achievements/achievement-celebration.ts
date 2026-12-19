// One definition of "this achievement is new to the user", shared by the
// gallery's page-local modal and the shell-wide celebration host.
import type {
  AchievementCollection,
  AchievementItem,
} from './api/browser-achievements'

export const SEEN_ACHIEVEMENTS_KEY = 'mentalbridge_seen_achievements'
/** Dispatched after an action that may earn something (a Mầm AI message). */
export const ACHIEVEMENT_RECHECK_EVENT = 'mentalbridge:achievements-recheck'

/**
 * Set when the shell's "new achievement" dialog (a server notification) has
 * already celebrated. The gallery then records what is earned instead of
 * celebrating the same flower a second time.
 */
export const ACHIEVEMENT_NOTICE_KEY = 'mentalbridge_achievement_notice_shown'

export function noteAchievementNoticeShown() {
  try {
    localStorage.setItem(ACHIEVEMENT_NOTICE_KEY, '1')
  } catch {
    // Storage blocked: the gallery may celebrate once more, harmless.
  }
}

function takeAchievementNotice() {
  try {
    const shown = localStorage.getItem(ACHIEVEMENT_NOTICE_KEY) !== null
    if (shown) localStorage.removeItem(ACHIEVEMENT_NOTICE_KEY)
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
export function readSeenAchievements(): Set<string> | null {
  try {
    const stored = localStorage.getItem(SEEN_ACHIEVEMENTS_KEY)
    const parsed: unknown = stored ? JSON.parse(stored) : null
    return Array.isArray(parsed)
      ? new Set(parsed.filter((key) => typeof key === 'string'))
      : null
  } catch {
    return null
  }
}

/** Merges into what is stored now, so two tabs or surfaces never overwrite each other. */
export function markAchievementsSeen(keys: readonly string[]) {
  try {
    localStorage.setItem(
      SEEN_ACHIEVEMENTS_KEY,
      JSON.stringify([...(readSeenAchievements() ?? []), ...keys]),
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
): AchievementItem[] {
  if (collection.visibilityState !== 'VISIBLE') return []
  const earned = collection.items
    .filter((item) => isEarned(item) && item.unlockedAt)
    .sort((a, b) => Date.parse(a.unlockedAt!) - Date.parse(b.unlockedAt!))
  const seen = readSeenAchievements()
  const noticed = takeAchievementNotice()
  if (seen === null || noticed) {
    markAchievementsSeen(earned.map(achievementSeenKey))
    return []
  }
  return earned.filter((item) => !seen.has(achievementSeenKey(item)))
}
