import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  applyChapterCloseDraft,
  buildHorizonSegments,
  computeScrollChapterIndex,
  countRecordedDays,
  formatChapterDateRange,
  getChapterComparison,
  getDefaultSelectedDayIndexForSegment,
  getEmotionAriaLabel,
  getOverviewScreeningRows,
  getTopHelpfulActivities,
  hasClosedChapters,
  isAspectDimmed,
  isSparseChapter,
  toggleChangedAspect,
} from './lookBackLogic';
import { LOOK_BACK_MOCK_DATA, LOOK_BACK_NO_CLOSED_MOCK } from './look-back-view-fixture';

test('mock data populates 14 full days per closed chapter and validates closed status', () => {
  assert.equal(LOOK_BACK_MOCK_DATA.chapters[0].days.length, 14);
  assert.equal(LOOK_BACK_MOCK_DATA.chapters[1].days.length, 14);
  assert.equal(hasClosedChapters(LOOK_BACK_MOCK_DATA), true);
  assert.equal(hasClosedChapters(LOOK_BACK_NO_CLOSED_MOCK), false);
});

test('sparse check triggers when fewer than 5 recorded days exist', () => {
  assert.equal(countRecordedDays(LOOK_BACK_MOCK_DATA.chapters[0].days), 11);
  assert.equal(isSparseChapter(LOOK_BACK_MOCK_DATA.chapters[0].days), false);
  assert.equal(countRecordedDays(LOOK_BACK_MOCK_DATA.chapters[1].days), 3);
  assert.equal(isSparseChapter(LOOK_BACK_MOCK_DATA.chapters[1].days), true);
});

test('horizon segments include closed chapters, dateRangeLabel, and zoomed navigation helpers', () => {
  const segments = buildHorizonSegments(LOOK_BACK_MOCK_DATA);
  assert.equal(segments.length, 3);
  assert.equal(segments[0].days.length, 14);
  assert.equal(segments[0].dateRangeLabel, '10–23/11');
  assert.equal(segments[1].days.length, 14);
  assert.equal(segments[2].days.length, 2);
  assert.equal(segments[2].isRunning, true);

  assert.equal(getDefaultSelectedDayIndexForSegment(segments, 0), 13);
  assert.equal(getDefaultSelectedDayIndexForSegment(segments, 1), 20);
  assert.equal(getDefaultSelectedDayIndexForSegment(segments, 2), 29);

  assert.equal(computeScrollChapterIndex(0, 1000, 3), 0);
  assert.equal(computeScrollChapterIndex(980, 1000, 3), 1);
  assert.equal(computeScrollChapterIndex(2400, 1000, 3), 2);
});

test('getChapterComparison detects diverging feeling vs screening without taking sides', () => {
  const ch1 = LOOK_BACK_MOCK_DATA.chapters[0];
  const comp = getChapterComparison(ch1);
  assert.ok(comp !== null);
  assert.ok(comp.text.includes('GAD-7'));
  assert.ok(comp.text.includes('Cả hai đều đáng để ý'));

  const ch2 = LOOK_BACK_MOCK_DATA.chapters[1];
  assert.equal(getChapterComparison(ch2), null);
});

test('getOverviewScreeningRows keeps PHQ-9 and GAD-7 strictly separate', () => {
  const rows = getOverviewScreeningRows(
    LOOK_BACK_MOCK_DATA.baseline,
    LOOK_BACK_MOCK_DATA.chapters,
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].instrument, 'PHQ9');
  assert.equal(rows[0].startLabel, 'Trung bình');
  assert.equal(rows[0].startScore, 15);
  assert.equal(rows[0].latestLabel, 'Nhẹ');
  assert.equal(rows[0].latestScore, 9);
  assert.equal(rows[1].instrument, 'GAD7');
  assert.equal(rows[1].latestScore, 13);
});

test('getTopHelpfulActivities caps at 3 unique activities ordered by helpfulness', () => {
  const top = getTopHelpfulActivities(LOOK_BACK_MOCK_DATA.chapters, 3);
  assert.equal(top.length, 3);
  assert.equal(top[0].title, 'Thở hộp 4 nhịp');
});

test('toggleChangedAspect enforces max 2 and NOTHING_YET exclusivity', () => {
  let picked = toggleChangedAspect([], 'UNDERSTAND_SELF');
  picked = toggleChangedAspect(picked, 'CALM_FASTER');
  assert.deepEqual(picked, ['UNDERSTAND_SELF', 'CALM_FASTER']);
  assert.equal(isAspectDimmed(picked, 'DAILY_EASIER'), true);

  // Third non-NOTHING_YET chip cannot be added while 2 are chosen
  picked = toggleChangedAspect(picked, 'DAILY_EASIER');
  assert.deepEqual(picked, ['UNDERSTAND_SELF', 'CALM_FASTER']);

  // NOTHING_YET clears other chips
  picked = toggleChangedAspect(picked, 'NOTHING_YET');
  assert.deepEqual(picked, ['NOTHING_YET']);
  assert.equal(isAspectDimmed(picked, 'DAILY_EASIER'), false);

  // Selecting another chip removes NOTHING_YET
  picked = toggleChangedAspect(picked, 'DAILY_EASIER');
  assert.deepEqual(picked, ['DAILY_EASIER']);
});

test('applyChapterCloseDraft updates chapter answer immutably and clears matching reviewDue', () => {
  const next = applyChapterCloseDraft(LOOK_BACK_MOCK_DATA, 2, {
    feeling: 'ABOUT_THE_SAME',
    changedAspects: ['KNOW_NEXT_STEP'],
    helpfulContext: 'Ngủ sớm hơn',
    difficultContext: '',
  });
  assert.equal(next.reviewDue, null);
  assert.equal(next.chapters[1].feeling, 'ABOUT_THE_SAME');
  assert.deepEqual(next.chapters[1].changedAspects, ['KNOW_NEXT_STEP']);
  assert.equal(next.chapters[1].helpfulContext, 'Ngủ sớm hơn');
  assert.equal(next.chapters[1].difficultContext, undefined);
});

test('date & emotion aria-label helpers format Vietnamese labels accurately', () => {
  assert.equal(formatChapterDateRange('2026-11-10', '2026-11-23'), '10–23/11');
  assert.equal(formatChapterDateRange('2026-11-24', '2026-12-07'), '24/11–7/12');
  assert.equal(getEmotionAriaLabel('2026-11-12', 2), '12/11: không tốt');
  assert.equal(getEmotionAriaLabel('2026-11-11', null), '11/11: không ghi');
});
