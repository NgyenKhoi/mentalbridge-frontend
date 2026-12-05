import { describe, expect, it } from 'vitest'
import { parseAchievementCollection } from '@/lib/content/content-validation'
import { gardenFixture } from '../testing/garden-fixture'

describe('garden collection contract', () => {
  it('accepts the expanded catalog and distinct-day progress without loosening source-state invariants', () => {
    const collection = gardenFixture()
    expect(parseAchievementCollection(collection)).toEqual(collection)
    const legacy = {
      ...collection,
      sources: collection.sources.filter(
        (source) => source.domain !== 'COMPANION',
      ),
      items: [...collection.items.slice(0, 10), collection.items[20]],
    }
    expect(parseAchievementCollection(legacy)).toEqual(legacy)
    expect(
      parseAchievementCollection({
        ...collection,
        sources: collection.sources.filter(
          (source) => source.domain !== 'JOURNAL',
        ),
      }),
    ).toBeNull()

    expect(
      parseAchievementCollection({
        ...collection,
        items: collection.items.slice(0, 12),
      }),
    ).not.toBeNull()
    expect(
      parseAchievementCollection({
        ...collection,
        items: collection.items.slice(0, 10),
      }),
    ).toBeNull()
    expect(
      parseAchievementCollection({
        ...collection,
        items: [...collection.items, collection.items[0]],
      }),
    ).toBeNull()
    collection.items[11] = {
      ...collection.items[11],
      status: 'SOURCE_UNAVAILABLE',
      unlockedAt: null,
    }
    expect(parseAchievementCollection(collection)).toBeNull()
    collection.items[11] = { ...collection.items[11], progress: null }
    expect(parseAchievementCollection(collection)).not.toBeNull()
  })
})
