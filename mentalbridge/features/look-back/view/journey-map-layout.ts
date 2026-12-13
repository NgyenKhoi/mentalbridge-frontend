import type { ChapterDayEntry } from './look-back-view-model'

export interface MapSection {
  key: string
  /** Shown in the corner of the section's area, e.g. "Tuần 1 (19/11 - 25/11)". */
  label: string
  chapterNumber: number
  /** The first day's number inside its chặng. */
  firstDay: number
  days: ChapterDayEntry[]
  /** Days of a running chặng that have not come yet. */
  futureDays?: number
}

export interface MapStation {
  day: ChapterDayEntry
  dayNumber: number
  chapterNumber: number
  section: number
  x: number
  y: number
}

// Drawing units; a unit is at least STAGE_MIN_SCALE px, so two neighbouring days never sit closer than 72 px.
export const DAY_STEP = 72
export const STAGE_HEIGHT = 372
const SIDE = 12
const SECTION_GAP = 20
const MIN_WIDTH = 1000
// A one-day section still has room for its label.
const MIN_SECTION_DAYS = 4

const yOf = (level: number) => 96 + ((5 - level) / 4) * 200
export const LEVEL_LINES = [5, 4, 3, 2, 1].map(yOf)

export function layoutJourneyMap(sections: readonly MapSection[]) {
  const slots = (section: MapSection) =>
    Math.max(MIN_SECTION_DAYS, section.days.length + (section.futureDays ?? 0))
  const natural =
    2 * SIDE +
    (sections.length - 1) * SECTION_GAP +
    sections.reduce((sum, section) => sum + slots(section), 0) * DAY_STEP
  // Few days: widen the steps instead of leaving the right side of the map empty.
  const step =
    natural >= MIN_WIDTH
      ? DAY_STEP
      : DAY_STEP * ((MIN_WIDTH - 2 * SIDE) / (natural - 2 * SIDE))

  const zones: { key: string; label: string; x: number; width: number }[] = []
  const stations: MapStation[] = []
  const future: { key: string; dayNumber: number; x: number; y: number }[] = []
  let left = SIDE
  sections.forEach((section, sectionIndex) => {
    const width = slots(section) * step
    zones.push({ key: section.key, label: section.label, x: left, width })
    section.days.forEach((day, index) =>
      stations.push({
        day,
        dayNumber: section.firstDay + index,
        chapterNumber: section.chapterNumber,
        section: sectionIndex,
        x: left + (index + 0.5) * step,
        y: day.emotionLevel === null ? Number.NaN : yOf(day.emotionLevel),
      }),
    )
    for (let index = 0; index < (section.futureDays ?? 0); index += 1) {
      const slot = section.days.length + index
      future.push({
        key: `${section.key}-${slot}`,
        dayNumber: section.firstDay + slot,
        x: left + (slot + 0.5) * step,
        y: yOf(3),
      })
    }
    left += width + SECTION_GAP
  })

  // A day without a mood sits on the line between its recorded neighbours.
  const known = stations.filter((station) => !Number.isNaN(station.y))
  for (const station of stations) {
    if (!Number.isNaN(station.y)) continue
    const before = known.findLast((item) => item.x < station.x)
    const after = known.find((item) => item.x > station.x)
    station.y =
      before && after
        ? before.y +
          ((after.y - before.y) * (station.x - before.x)) / (after.x - before.x)
        : ((before ?? after)?.y ?? yOf(3))
  }

  return { width: left - SECTION_GAP + SIDE, zones, stations, future }
}

/** One smooth line through every station, flat at each of them so the ups and downs read clearly. */
export function roadPath(points: ReadonlyArray<{ x: number; y: number }>) {
  return points
    .map((point, index) => {
      if (index === 0) return `M ${point.x} ${point.y}`
      const previous = points[index - 1]
      const middle = (previous.x + point.x) / 2
      return `C ${middle} ${previous.y}, ${middle} ${point.y}, ${point.x} ${point.y}`
    })
    .join(' ')
}
