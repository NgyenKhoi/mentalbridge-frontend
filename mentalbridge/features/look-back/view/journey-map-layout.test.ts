import { describe, expect, it } from 'vitest'

import {
  DAY_STEP,
  layoutJourneyMap,
  roadPath,
  type MapSection,
} from './journey-map-layout'
import type { EmotionLevel } from './look-back-view-model'

const section = (
  chapterNumber: number,
  levels: ReadonlyArray<EmotionLevel | null>,
  futureDays = 0,
): MapSection => ({
  key: `c${chapterNumber}`,
  label: `Chặng ${chapterNumber}`,
  chapterNumber,
  firstDay: 1,
  days: levels.map((emotionLevel, index) => ({
    localDate: `2026-11-${String(index + 1).padStart(2, '0')}`,
    emotionLevel,
  })),
  futureDays,
})

describe('layoutJourneyMap', () => {
  it('keeps every day on one row, at least a full step from the next one', () => {
    // A 15-day chặng used to wrap its last day onto a second row.
    const { stations, width } = layoutJourneyMap([
      section(1, Array(15).fill(3)),
      section(2, Array(11).fill(4)),
    ])
    expect(stations).toHaveLength(26)
    stations.slice(1).forEach((station, index) => {
      expect(station.x - stations[index].x).toBeGreaterThanOrEqual(DAY_STEP)
    })
    expect(stations.at(-1)!.x).toBeLessThan(width)
    expect(stations[15]).toMatchObject({ chapterNumber: 2, dayNumber: 1 })
  })

  it('puts a better mood higher and a day without a mood between its neighbours', () => {
    const { stations } = layoutJourneyMap([section(1, [1, null, 5])])
    expect(stations[0].y).toBeGreaterThan(stations[1].y)
    expect(stations[1].y).toBeGreaterThan(stations[2].y)
  })

  it('fills the stage when there are few days and places the days to come after them', () => {
    const { stations, future, width } = layoutJourneyMap([section(2, [3], 6)])
    expect(width).toBeCloseTo(1000)
    expect(future.map((item) => item.dayNumber)).toEqual([2, 3, 4, 5, 6, 7])
    expect(future[0].x).toBeGreaterThan(stations[0].x)
  })

  it('draws the line through every station', () => {
    const { stations } = layoutJourneyMap([section(1, [2, 4, 3])])
    const path = roadPath(stations)
    for (const { x, y } of stations) expect(path).toContain(`${x} ${y}`)
  })
})
