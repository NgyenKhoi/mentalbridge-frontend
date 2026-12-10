import type {
  ChapterDayEntry,
  EmotionLevel,
  LookBackPayload,
} from './look-back-view-model'

function buildDateRange(startIso: string, length: number): string[] {
  const [y, m, d] = startIso.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, d));
  const out: string[] = [];
  for (let i = 0; i < length; i += 1) {
    const dt = new Date(start.getTime() + i * 86400000);
    const yyyy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    out.push(`${yyyy}-${mm}-${dd}`);
  }
  return out;
}

function buildChapterDays(
  startIso: string,
  levels: Array<EmotionLevel | null>,
): ChapterDayEntry[] {
  const dates = buildDateRange(startIso, levels.length);
  return dates.map((localDate, idx) => ({
    localDate,
    emotionLevel: levels[idx] ?? null,
  }));
}

// 14 ngày đầy đủ cho Chặng 1 (11 ngày ghi, tuần 1 hơi buồn, tuần 2 ổn)
const CHAPTER_1_DAYS: ChapterDayEntry[] = buildChapterDays('2026-11-10', [
  2,
  null,
  2,
  1,
  3,
  2,
  4,
  3,
  4,
  null,
  4,
  5,
  null,
  4,
]);

// 14 ngày đầy đủ cho Chặng 2 (chưa khép, dữ liệu ghi thưa < 5 ngày để minh họa trạng thái thưa sạch sẽ)
const CHAPTER_2_DAYS: ChapterDayEntry[] = buildChapterDays('2026-11-24', [
  3,
  null,
  null,
  2,
  null,
  null,
  4,
  null,
  null,
  null,
  null,
  null,
  null,
  null,
]);

// Chặng 3 đang diễn ra (Ngày 2/14)
const CHAPTER_3_RUNNING_DAYS: ChapterDayEntry[] = buildChapterDays('2026-12-08', [
  4,
  3,
]);

export const LOOK_BACK_MOCK_DATA: LookBackPayload = {
  reviewDue: {
    chapterNumber: 2,
    startLocalDate: '2026-11-24',
    endLocalDate: '2026-12-07',
    saved: null,
  },
  pendingChoice: null,
  baseline: [
    { instrument: 'PHQ9', level: 'MODERATE', score: 15 },
    { instrument: 'GAD7', level: 'MODERATE', score: 12 },
  ],
  chapters: [
    {
      number: 1,
      startLocalDate: '2026-11-10',
      endLocalDate: '2026-11-23',
      closed: true,
      days: CHAPTER_1_DAYS,
      weekMood: { first: 'hơi buồn', second: 'ổn' },
      checkInDays: 11,
      screening: [
        {
          instrument: 'PHQ9',
          previous: { level: 'MODERATE', score: 15 },
          current: { level: 'MILD', score: 9 },
          direction: 'DECREASED',
        },
        {
          instrument: 'GAD7',
          previous: { level: 'MODERATE', score: 12 },
          current: { level: 'MODERATE', score: 13 },
          direction: 'INCREASED',
        },
      ],
      feeling: 'BETTER',
      changedAspects: ['CALM_FASTER', 'LESS_SELF_BLAME'],
      helpfulContext: 'Đi bộ 10 phút sau giờ học.',
      difficultContext: 'Tuần thi vẫn căng.',
      helpfulActivities: [
        {
          title: 'Thở hộp 4 nhịp',
          helpfulness: 'VERY_HELPFUL',
          reflection: 'Dễ làm trước giờ ngủ.',
        },
        {
          title: 'Đi bộ chậm 10 phút sau giờ học',
          helpfulness: 'VERY_HELPFUL',
          reflection: 'Đầu óc dịu xuống rõ rệt khi rời khỏi bàn học.',
        },
        {
          title: 'Viết ra 3 điều nhỏ đã hoàn thành',
          helpfulness: 'HELPFUL',
          reflection: 'Giúp mình bớt khắt khe vào cuối ngày.',
        },
      ],
      insight:
        '8 ngày bạn làm ít nhất một việc trong kế hoạch, cảm xúc thường ở mức ổn. 6 ngày không làm: hơi buồn.',
      support: { completed: 9, skipped: 3 },
      connected: null,
      conversations: [
        { title: 'Áp lực tuần thi', localDate: '2026-11-18' },
        { title: 'Khó chợp mắt trước ngày nộp bài', localDate: '2026-11-21' },
      ],
    },
    {
      number: 2,
      startLocalDate: '2026-11-24',
      endLocalDate: '2026-12-07',
      closed: true,
      days: CHAPTER_2_DAYS,
      checkInDays: 3,
      screening: [],
      feeling: null,
      changedAspects: [],
      helpfulActivities: [],
      connected: null,
    },
  ],
  running: {
    number: 3,
    startLocalDate: '2026-12-08',
    currentDay: 2,
    lengthDays: 14,
    supportCompleted: 1,
    days: CHAPTER_3_RUNNING_DAYS,
  },
  nextStep: 'PLAN',
  professionalPointer: false,
  partial: false,
};

export const LOOK_BACK_NO_CLOSED_MOCK: LookBackPayload = {
  reviewDue: null,
  pendingChoice: null,
  baseline: [
    { instrument: 'PHQ9', level: 'MILD', score: 8 },
    { instrument: 'GAD7', level: 'MILD', score: 7 },
  ],
  chapters: [],
  running: {
    number: 1,
    startLocalDate: '2026-12-01',
    currentDay: 9,
    lengthDays: 14,
    supportCompleted: 5,
    days: buildChapterDays('2026-12-01', [3, 4, 3, null, 4, 4, 3, 4, 5]),
  },
  nextStep: 'CHECK_IN',
  professionalPointer: false,
  partial: false,
};
