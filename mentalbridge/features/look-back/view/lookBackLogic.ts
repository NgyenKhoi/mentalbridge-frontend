import {
  EMOTION_LABELS,
  FEELING_LABELS,
  INSTRUMENT_LABELS,
  LEVEL_LABELS,
  type BaselineReading,
  type ChangedAspect,
  type ChapterData,
  type ChapterDayEntry,
  type EmotionLevel,
  type FeelingOption,
  type HelpfulActivityEntry,
  type LookBackPayload,
  type NextStepAction,
  type ScreeningInstrument,
  type ScreeningLevel,
} from './look-back-view-model';

export interface HorizonChapterSegment {
  chapterNumber: number;
  label: string;
  dateRangeLabel: string;
  isRunning: boolean;
  days: ChapterDayEntry[];
}

export interface SideBySideComparison {
  text: string;
}

export interface ScreeningProgressionRow {
  instrument: ScreeningInstrument;
  instrumentLabel: string;
  startLabel: string;
  startScore: number;
  latestLabel: string;
  latestScore: number;
}

export interface NextStepCardSpec {
  action: NextStepAction;
  title: string;
  description: string;
  buttonLabel: string;
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${Number(parts[2])}/${Number(parts[1])}`;
}

export function formatPaddedDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

export function formatChapterDateRange(startIso: string, endIso: string): string {
  const [, sm, sd] = startIso.split('-').map(Number);
  const [, em, ed] = endIso.split('-').map(Number);
  if (sm === em) {
    return `${sd}–${ed}/${em}`;
  }
  return `${sd}/${sm}–${ed}/${em}`;
}

export function getEmotionAriaLabel(localDate: string, emotionLevel: EmotionLevel | null): string {
  const dateLabel = formatPaddedDate(localDate);
  if (emotionLevel === null) {
    return `${dateLabel}: không ghi`;
  }
  return `${dateLabel}: ${EMOTION_LABELS[emotionLevel]}`;
}

export function hasClosedChapters(data: LookBackPayload): boolean {
  return data.chapters.some((ch) => ch.closed);
}

export function countRecordedDays(days: ChapterDayEntry[]): number {
  return days.filter((d) => d.emotionLevel !== null).length;
}

export function isSparseChapter(days: ChapterDayEntry[]): boolean {
  return countRecordedDays(days) < 5;
}

export function buildHorizonSegments(data: LookBackPayload): HorizonChapterSegment[] {
  const segments: HorizonChapterSegment[] = data.chapters.map((ch) => ({
    chapterNumber: ch.number,
    label: `Chặng ${ch.number}`,
    dateRangeLabel: formatChapterDateRange(ch.startLocalDate, ch.endLocalDate),
    isRunning: false,
    days: ch.days,
  }));

  if (data.running && data.running.days && data.running.days.length > 0) {
    const elapsedDays = data.running.days.slice(0, data.running.currentDay);
    const startLabel = formatShortDate(data.running.startLocalDate);
    segments.push({
      chapterNumber: data.running.number,
      label: `Chặng ${data.running.number}`,
      dateRangeLabel: `từ ${startLabel} · đang diễn ra`,
      isRunning: true,
      days: elapsedDays,
    });
  }

  return segments;
}

export function getDefaultSelectedDayIndexForSegment(
  segments: HorizonChapterSegment[],
  segmentIndex: number,
): number | null {
  if (segments.length === 0) return null;
  const clampedIdx = Math.max(0, Math.min(segmentIndex, segments.length - 1));
  let offset = 0;
  for (let i = 0; i < clampedIdx; i += 1) {
    offset += segments[i].days.length;
  }
  const targetDays = segments[clampedIdx].days;
  if (targetDays.length === 0) return null;

  for (let d = targetDays.length - 1; d >= 0; d -= 1) {
    if (targetDays[d].emotionLevel !== null) {
      return offset + d;
    }
  }
  return offset + targetDays.length - 1;
}

export function computeScrollChapterIndex(
  scrollLeft: number,
  viewportWidth: number,
  segmentCount: number,
): number {
  if (segmentCount <= 1 || viewportWidth <= 0) return 0;
  const raw = Math.round(scrollLeft / viewportWidth);
  return Math.max(0, Math.min(raw, segmentCount - 1));
}

export function getTopHelpfulActivities(
  chapters: ChapterData[],
  limit = 3,
): HelpfulActivityEntry[] {
  const collected: HelpfulActivityEntry[] = [];
  const seenTitles = new Set<string>();

  const prioritized = chapters
    .flatMap((ch) => ch.helpfulActivities ?? [])
    .sort((a, b) => {
      const rankA = a.helpfulness === 'VERY_HELPFUL' ? 0 : 1;
      const rankB = b.helpfulness === 'VERY_HELPFUL' ? 0 : 1;
      return rankA - rankB;
    });

  for (const item of prioritized) {
    if (seenTitles.has(item.title)) continue;
    seenTitles.add(item.title);
    collected.push(item);
    if (collected.length >= limit) break;
  }

  return collected;
}

export function getOverviewScreeningRows(
  baseline: BaselineReading[],
  chapters: ChapterData[],
): ScreeningProgressionRow[] {
  return baseline.map((base) => {
    let latestLevel: ScreeningLevel = base.level;
    let latestScore: number = base.score;

    for (const ch of chapters) {
      const match = ch.screening.find((s) => s.instrument === base.instrument);
      if (match) {
        latestLevel = match.current.level;
        latestScore = match.current.score;
      }
    }

    return {
      instrument: base.instrument,
      instrumentLabel: INSTRUMENT_LABELS[base.instrument],
      startLabel: LEVEL_LABELS[base.level],
      startScore: base.score,
      latestLabel: LEVEL_LABELS[latestLevel],
      latestScore,
    };
  });
}

/**
 * Returns a calm non-judgmental side-by-side comparison ONLY when user feeling
 * and at least one screening scale move in opposite directions.
 */
export function getChapterComparison(chapter: ChapterData): SideBySideComparison | null {
  if (!chapter.feeling || chapter.screening.length === 0) {
    return null;
  }

  const feelingLabel = FEELING_LABELS[chapter.feeling];

  if (chapter.feeling === 'BETTER') {
    const increased = chapter.screening.find((s) => s.direction === 'INCREASED');
    if (increased) {
      return {
        text: `Bạn thấy ${feelingLabel.toLowerCase()}; mức ${INSTRUMENT_LABELS[increased.instrument]} thì nhích lên. Cả hai đều đáng để ý.`,
      };
    }
  }

  if (chapter.feeling === 'MORE_DIFFICULT') {
    const decreased = chapter.screening.find((s) => s.direction === 'DECREASED');
    if (decreased) {
      return {
        text: `Bạn cảm thấy ${feelingLabel.toLowerCase()}; mức ${INSTRUMENT_LABELS[decreased.instrument]} thì dịu xuống một chút. Cả hai đều đáng để ý.`,
      };
    }
  }

  if (chapter.feeling === 'ABOUT_THE_SAME') {
    const shifted = chapter.screening.find((s) => s.direction !== 'UNCHANGED');
    if (shifted) {
      const shiftPhrase = shifted.direction === 'INCREASED' ? 'nhích lên' : 'dịu xuống';
      return {
        text: `Bạn cảm thấy ${feelingLabel.toLowerCase()}; mức ${INSTRUMENT_LABELS[shifted.instrument]} có ${shiftPhrase}. Cả hai đều đáng để ý.`,
      };
    }
  }

  return null;
}

export function getNextStepSpec(nextStep: NextStepAction): NextStepCardSpec {
  switch (nextStep) {
    case 'PLAN':
      return {
        action: 'PLAN',
        title: 'Nhịp tiếp theo cho bạn',
        description: 'Xem lại các hoạt động nhỏ đang phù hợp hoặc điều chỉnh nhịp cho chặng này.',
        buttonLabel: 'Xem kế hoạch chặng này',
      };
    case 'SUPPORT':
      return {
        action: 'SUPPORT',
        title: 'Cân bằng lại cùng sự hỗ trợ phù hợp',
        description: 'Xem lại hướng hỗ trợ của bạn; ở đó có cả lối tới chuyên gia khi cần.',
        buttonLabel: 'Xem hướng hỗ trợ',
      };
    case 'CHECK_IN':
      return {
        action: 'CHECK_IN',
        title: 'Ghi lại cảm xúc hôm nay',
        description: 'Một chấm nhỏ cho ngày hôm nay để giữ mạch nhìn lại đều đặn theo nhịp của bạn.',
        buttonLabel: 'Ghi cảm xúc hôm nay',
      };
  }
}

export function toggleChangedAspect(
  current: ChangedAspect[],
  toggled: ChangedAspect,
): ChangedAspect[] {
  if (toggled === 'NOTHING_YET') {
    return current.includes('NOTHING_YET') ? [] : ['NOTHING_YET'];
  }

  const withoutNothing = current.filter((item) => item !== 'NOTHING_YET');
  if (withoutNothing.includes(toggled)) {
    return withoutNothing.filter((item) => item !== toggled);
  }

  if (withoutNothing.length >= 2) {
    return withoutNothing;
  }

  return [...withoutNothing, toggled];
}

export function isAspectDimmed(selected: ChangedAspect[], candidate: ChangedAspect): boolean {
  if (candidate === 'NOTHING_YET') return false;
  if (selected.includes(candidate)) return false;
  const nonNothingCount = selected.filter((item) => item !== 'NOTHING_YET').length;
  return nonNothingCount >= 2;
}

export function applyChapterCloseDraft(
  payload: LookBackPayload,
  chapterNumber: number,
  draft: {
    feeling: FeelingOption;
    changedAspects: ChangedAspect[];
    helpfulContext: string;
    difficultContext: string;
  },
): LookBackPayload {
  const updatedChapters = payload.chapters.map((ch) => {
    if (ch.number !== chapterNumber) return ch;
    return {
      ...ch,
      feeling: draft.feeling,
      changedAspects: draft.changedAspects,
      helpfulContext: draft.helpfulContext.trim() || undefined,
      difficultContext: draft.difficultContext.trim() || undefined,
    };
  });

  const nextReviewDue =
    payload.reviewDue?.chapterNumber === chapterNumber ? null : payload.reviewDue;

  return {
    ...payload,
    reviewDue: nextReviewDue,
    chapters: updatedChapters,
  };
}
