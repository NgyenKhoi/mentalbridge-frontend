import { beforeEach, describe, expect, it } from 'vitest'

import {
  achievementSeenKey,
  findNewAchievements as findFor,
  markAchievementsSeen as markFor,
  noteAchievementNoticeShown as noteFor,
  readSeenAchievements as readFor,
  seenAchievementsKey,
} from './achievement-celebration'
import type {
  AchievementCollection,
  AchievementItem,
} from './api/browser-achievements'

const item = (
  definitionId: string,
  status: AchievementItem['status'],
  unlockedAt: string | null,
) => ({ definitionId, status, unlockedAt }) as AchievementItem

const collection = (
  items: AchievementItem[],
  visibilityState: 'VISIBLE' | 'HIDDEN' = 'VISIBLE',
) => ({ visibilityState, items }) as AchievementCollection

const findNewAchievements = (value: AchievementCollection) =>
  findFor(value, 'user-a')
const markAchievementsSeen = (keys: string[]) => markFor('user-a', keys)
const noteAchievementNoticeShown = () => noteFor('user-a')
const readSeenAchievements = () => readFor('user-a')
const SEEN_ACHIEVEMENTS_KEY = seenAchievementsKey('user-a')

const first = item('journal.first-entry', 'EARNED', '2026-11-01T05:00:00Z')
const second = item('companion.first-message', 'EARNED', '2026-11-14T05:00:00Z')
const open = item('journal.streak-3-days', 'UNEARNED', null)

describe('findNewAchievements', () => {
  beforeEach(() => localStorage.clear())

  it('records what is already earned on first read and celebrates nothing', () => {
    expect(findNewAchievements(collection([first, open]))).toEqual([])
    expect(readSeenAchievements()).toEqual(new Set([achievementSeenKey(first)]))
  })

  it('seeds an empty record for a user with nothing earned, so the first award fires', () => {
    expect(findNewAchievements(collection([open]))).toEqual([])
    expect(localStorage.getItem(SEEN_ACHIEVEMENTS_KEY)).toBe('[]')
    expect(findNewAchievements(collection([first]))).toEqual([first])
  })

  it('returns a new earned achievement until it is marked seen, oldest first', () => {
    findNewAchievements(collection([open]))
    const items = collection([second, first, open])
    expect(findNewAchievements(items)).toEqual([first, second])
    markAchievementsSeen([achievementSeenKey(first)])
    expect(findNewAchievements(items)).toEqual([second])
    markAchievementsSeen([achievementSeenKey(second)])
    expect(findNewAchievements(items)).toEqual([])
  })

  it('stands down once after the shell notice celebrated, and records what is earned', () => {
    findNewAchievements(collection([open]))
    noteAchievementNoticeShown()
    expect(findNewAchievements(collection([first]))).toEqual([])
    expect(readSeenAchievements()).toEqual(new Set([achievementSeenKey(first)]))
    expect(findNewAchievements(collection([first, second]))).toEqual([second])
  })

  it('keeps the notice flag while the collection is hidden', () => {
    findNewAchievements(collection([open]))
    noteAchievementNoticeShown()
    expect(findNewAchievements(collection([first], 'HIDDEN'))).toEqual([])
    expect(findNewAchievements(collection([first]))).toEqual([])
    expect(findNewAchievements(collection([first, second]))).toEqual([second])
  })

  it('never celebrates a hidden collection and leaves the record alone', () => {
    expect(findNewAchievements(collection([first], 'HIDDEN'))).toEqual([])
    expect(localStorage.getItem(SEEN_ACHIEVEMENTS_KEY)).toBeNull()
  })

  it('keeps the record of one account away from the next', () => {
    localStorage.setItem('mentalbridge_seen_achievements', '["a:1"]')
    findNewAchievements(collection([open]))
    expect(findFor(collection([first, second]), 'user-b')).toEqual([])
    expect(readFor('user-b')).toEqual(
      new Set([achievementSeenKey(first), achievementSeenKey(second)]),
    )
    expect(localStorage.getItem('mentalbridge_seen_achievements')).toBeNull()
  })

  it('merges marks into what other tabs stored', () => {
    localStorage.setItem(SEEN_ACHIEVEMENTS_KEY, '["a:1"]')
    markAchievementsSeen(['b:2'])
    expect(readSeenAchievements()).toEqual(new Set(['a:1', 'b:2']))
  })
})
