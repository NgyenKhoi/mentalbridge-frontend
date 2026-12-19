import assert from 'node:assert/strict'
import { test } from 'vitest'
import {
  applyChapterCloseDraft,
  buildOverviewSections,
  buildWeekSections,
  countRecordedDays,
  formatChapterDateRange,
  getChapterComparison,
  getOverviewScreeningRows,
  getTopHelpfulActivities,
  hasClosedChapters,
  isAspectDimmed,
  isSparseChapter,
  toggleChangedAspect,
} from './lookBackLogic'
import {
  LOOK_BACK_MOCK_DATA,
  LOOK_BACK_NO_CLOSED_MOCK,
} from './look-back-view-fixture'
import type { ChapterDayEntry } from './look-back-view-model'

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
