import assert from 'node:assert/strict'
import { test } from 'vitest'
import {
  applyChapterCloseDraft,
  buildOverviewSections,
  buildWeekSections,
  computeEmotionFilterCounts,
  countRecordedDays,
  formatChapterDateRange,
  getChapterComparison,
  getEmotionFilterSummary,
  getOverviewScreeningRows,
  getTopHelpfulActivities,
  hasClosedChapters,
  isAspectDimmed,
  isSparseChapter,
  layoutSky,
  matchesEmotionFilter,
  SKY_STEP,
  toggleChangedAspect,
} from './lookBackLogic'
import {
  LOOK_BACK_MOCK_DATA,
  LOOK_BACK_NO_CLOSED_MOCK,
} from './look-back-view-fixture'
import type { ChapterDayEntry, EmotionLevel } from './look-back-view-model'

test('mock data populates 14 full days per closed chapter and validates closed status', () => {
  assert.equal(LOOK_BACK_MOCK_DATA.chapters[0].days.length, 14)
  assert.equal(LOOK_BACK_MOCK_DATA.chapters[1].days.length, 14)
  assert.equal(hasClosedChapters(LOOK_BACK_MOCK_DATA), true)
  assert.equal(hasClosedChapters(LOOK_BACK_NO_CLOSED_MOCK), false)
})

test('sparse check triggers when fewer than 5 recorded days exist', () => {
  assert.equal(countRecordedDays(LOOK_BACK_MOCK_DATA.chapters[0].days), 11)
  assert.equal(isSparseChapter(LOOK_BACK_MOCK_DATA.chapters[0].days), false)
  assert.equal(countRecordedDays(LOOK_BACK_MOCK_DATA.chapters[1].days), 3)
  assert.equal(isSparseChapter(LOOK_BACK_MOCK_DATA.chapters[1].days), true)
})

test('overview sections hold every closed chặng in full and the running one up to today', () => {
  const sections = buildOverviewSections(LOOK_BACK_MOCK_DATA)
  assert.deepEqual(
    sections.map((section) => section.days.length),
    [14, 14, 2],
  )
  assert.equal(sections[0].label, 'Chặng 1 (10–23/11)')
})

test('week sections keep the extra day of a longer chặng and the days to come of a running one', () => {
  const days = LOOK_BACK_MOCK_DATA.chapters[0].days
  const longer = buildWeekSections(1, [
    ...days,
    { localDate: '2026-11-24', emotionLevel: 3 },
  ])
  assert.deepEqual(
    longer.map((section) => section.days.length),
    [7, 8],
  )
  const running = buildWeekSections(2, days.slice(0, 3), { lengthDays: 14 })
  assert.deepEqual(
    running.map((section) => [section.days.length, section.futureDays]),
    [
      [3, 4],
      [0, 7],
    ],
  )
})

test('a running week names its whole span, not only the days up to today', () => {
  const day = (localDate: string): ChapterDayEntry => ({
    localDate,
    emotionLevel: 3,
  })
  const dayEight = ['09', '10', '11', '12', '13', '14', '15', '16'].map((d) =>
    day(`2026-12-${d}`),
  )
  assert.deepEqual(
    buildWeekSections(1, dayEight, { lengthDays: 14 }).map((s) => s.label),
    ['Tuần 1 (09/12 - 15/12)', 'Tuần 2 (16/12 - 22/12)'],
  )
  assert.deepEqual(
    buildWeekSections(1, [day('2026-12-30')], { lengthDays: 14 }).map(
      (s) => s.label,
    ),
    ['Tuần 1 (30/12 - 05/01)', 'Tuần 2 (06/01 - 12/01)'],
  )
})

test('getChapterComparison detects diverging feeling vs screening without taking sides', () => {
  const ch1 = LOOK_BACK_MOCK_DATA.chapters[0]
  const comp = getChapterComparison(ch1)
  assert.ok(comp !== null)
  assert.ok(comp.text.includes('GAD-7'))
  assert.ok(comp.text.includes('Cả hai đều đáng để ý'))

  const ch2 = LOOK_BACK_MOCK_DATA.chapters[1]
  assert.equal(getChapterComparison(ch2), null)
})

test('getOverviewScreeningRows keeps PHQ-9 and GAD-7 strictly separate', () => {
  const rows = getOverviewScreeningRows(
    LOOK_BACK_MOCK_DATA.baseline,
    LOOK_BACK_MOCK_DATA.chapters,
  )
  assert.equal(rows.length, 2)
  assert.equal(rows[0].instrument, 'PHQ9')
  assert.equal(rows[0].startLabel, 'Trung bình')
  assert.equal(rows[0].startScore, 15)
  assert.equal(rows[0].latestLabel, 'Nhẹ')
  assert.equal(rows[0].latestScore, 9)
  assert.equal(rows[1].instrument, 'GAD7')
  assert.equal(rows[1].latestScore, 13)
})

test('getTopHelpfulActivities caps at 3 unique activities ordered by helpfulness', () => {
  const top = getTopHelpfulActivities(LOOK_BACK_MOCK_DATA.chapters, 3)
  assert.equal(top.length, 3)
  assert.equal(top[0].title, 'Thở hộp 4 nhịp')
})

test('toggleChangedAspect enforces max 2 and NOTHING_YET exclusivity', () => {
  let picked = toggleChangedAspect([], 'UNDERSTAND_SELF')
  picked = toggleChangedAspect(picked, 'CALM_FASTER')
  assert.deepEqual(picked, ['UNDERSTAND_SELF', 'CALM_FASTER'])
  assert.equal(isAspectDimmed(picked, 'DAILY_EASIER'), true)

  // Third non-NOTHING_YET chip cannot be added while 2 are chosen
  picked = toggleChangedAspect(picked, 'DAILY_EASIER')
  assert.deepEqual(picked, ['UNDERSTAND_SELF', 'CALM_FASTER'])

  // NOTHING_YET clears other chips
  picked = toggleChangedAspect(picked, 'NOTHING_YET')
  assert.deepEqual(picked, ['NOTHING_YET'])
  assert.equal(isAspectDimmed(picked, 'DAILY_EASIER'), false)

  // Selecting another chip removes NOTHING_YET
  picked = toggleChangedAspect(picked, 'DAILY_EASIER')
  assert.deepEqual(picked, ['DAILY_EASIER'])
})

test('applyChapterCloseDraft updates chapter answer immutably and clears matching reviewDue', () => {
  const next = applyChapterCloseDraft(LOOK_BACK_MOCK_DATA, 2, {
    feeling: 'ABOUT_THE_SAME',
    changedAspects: ['KNOW_NEXT_STEP'],
    helpfulContext: 'Ngủ sớm hơn',
    difficultContext: '',
  })
  assert.equal(next.reviewDue, null)
  assert.equal(next.chapters[1].feeling, 'ABOUT_THE_SAME')
  assert.deepEqual(next.chapters[1].changedAspects, ['KNOW_NEXT_STEP'])
  assert.equal(next.chapters[1].helpfulContext, 'Ngủ sớm hơn')
  assert.equal(next.chapters[1].difficultContext, undefined)
})

test('chapter date ranges read in Vietnamese', () => {
  assert.equal(formatChapterDateRange('2026-11-10', '2026-11-23'), '10–23/11')
  assert.equal(formatChapterDateRange('2026-11-24', '2026-12-07'), '24/11–7/12')
})

const dayOf = (index: number, emotionLevel: EmotionLevel | null) => ({
  localDate: `2026-11-${String(index + 1).padStart(2, '0')}`,
  emotionLevel,
})

test('filters light one mood or a group, and the counts ignore days without a mood', () => {
  const days = [5, 4, 3, 2, 1, null, 4].map((level, index) =>
    dayOf(index, level as EmotionLevel | null),
  )
  const counts = computeEmotionFilterCounts(days)
  assert.deepEqual(
    [counts.all, counts.bright, counts.care, counts.byLevel[4]],
    [6, 3, 2, 2],
  )
  assert.equal(matchesEmotionFilter(5, 'BRIGHT'), true)
  assert.equal(matchesEmotionFilter(3, 'BRIGHT'), false)
  assert.equal(matchesEmotionFilter(1, 'CARE'), true)
  assert.equal(matchesEmotionFilter(null, 'ALL'), true)
  assert.equal(matchesEmotionFilter(null, 'CARE'), false)
  assert.equal(matchesEmotionFilter(3, 3), true)
  assert.equal(getEmotionFilterSummary('ALL', 6), null)
  assert.match(getEmotionFilterSummary('BRIGHT', 3) ?? '', /3 ngày vui/)
  assert.match(getEmotionFilterSummary('CARE', 0) ?? '', /Không có ngày nào/)
})

test('the sky puts a star on every day, higher for a lighter mood, and draws dotted to the days to come', () => {
  const sky = layoutSky(
    buildWeekSections(2, [dayOf(0, 5), dayOf(1, null), dayOf(2, 1)], {
      lengthDays: 14,
    }),
  )
  assert.equal(sky.stations.length, 3)
  assert.equal(sky.future.length, 11)
  const [high, between, low] = sky.stations
  assert.ok(high.y < low.y)
  // A day without a mood sits on the line between its neighbours.
  assert.ok(between.y > high.y && between.y < low.y)
  assert.equal(sky.curves.length, 13)
  assert.deepEqual(
    sky.curves.map((curve) => curve.future),
    [false, false, ...Array(11).fill(true)],
  )
  assert.deepEqual([sky.curves[0].from, sky.curves[0].to], [0, 1])
  assert.equal(sky.curves[2].to, null)
  // Two weeks, side by side, each wide enough for its label.
  assert.equal(sky.zones.length, 2)
  assert.ok(sky.zones[1].x >= sky.zones[0].x + sky.zones[0].width)
  assert.ok(sky.stations.every((station) => station.x < sky.width))
})

test('a one-day section keeps room for its label and every star keeps its distance', () => {
  const sky = layoutSky(
    buildOverviewSections({
      ...LOOK_BACK_MOCK_DATA,
      chapters: LOOK_BACK_MOCK_DATA.chapters.slice(0, 1),
      running: {
        number: 3,
        startLocalDate: '2026-12-08',
        currentDay: 1,
        lengthDays: 14,
        supportCompleted: null,
        days: [dayOf(0, 3)],
      },
    }),
  )
  assert.equal(sky.stations.length, 15)
  assert.ok(sky.zones[1].width >= 4 * SKY_STEP)
  for (let index = 1; index < sky.stations.length; index += 1)
    assert.ok(sky.stations[index].x - sky.stations[index - 1].x >= SKY_STEP)
})

test('a day without a mood follows only its own section, and with no neighbour sits on the middle line', () => {
  const sky = layoutSky([
    {
      key: 'a',
      label: 'a',
      chapterNumber: 1,
      firstDay: 1,
      days: [dayOf(0, 5), dayOf(1, 5)],
    },
    {
      key: 'b',
      label: 'b',
      chapterNumber: 2,
      firstDay: 1,
      days: [dayOf(2, null), dayOf(3, 1)],
    },
  ])
  // The first day of section b has no recorded neighbour before it: it takes the one after it, in b.
  assert.equal(sky.stations[2].y, sky.stations[3].y)
  const none = layoutSky(
    buildWeekSections(1, [dayOf(0, null), dayOf(1, null)], { lengthDays: 14 }),
  )
  assert.equal(none.stations.length, 2)
  assert.ok(none.stations.every((station) => Number.isFinite(station.y)))
  assert.equal(none.stations[0].y, none.future[0].y)
})

test('a chặng spreads over a wide panel, squeezes a little, and scrolls when it cannot fit', () => {
  const sections = buildWeekSections(
    1,
    Array.from({ length: 14 }, (_, index) => dayOf(index, 3)),
  )
  const gap = (width?: number) => {
    const { stations } = layoutSky(sections, width)
    return stations[1].x - stations[0].x
  }
  assert.equal(gap(), SKY_STEP)
  assert.ok(gap(1200) > SKY_STEP)
  const squeezed = gap(1000)
  assert.ok(squeezed >= 56 && squeezed < SKY_STEP)
  assert.equal(gap(600), SKY_STEP)
  assert.ok(layoutSky(sections, 1000).width <= 1000)
})
