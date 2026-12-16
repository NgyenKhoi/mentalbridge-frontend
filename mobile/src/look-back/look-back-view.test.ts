import {
  buildOverviewSections,
  buildWeekSections,
  compareText,
  getChapterComparison,
  getTopHelpfulActivities,
  insightSentence,
  isAspectDimmed,
  isSparseChapter,
  layoutJourneyMap,
  roadPath,
  timelineOf,
  toggleChangedAspect,
  type ChapterData,
  type ChapterDayEntry,
  type EmotionLevel,
  type LookBackPayload,
} from './look-back-view'

const days = (levels: (number | null)[], from = 1): ChapterDayEntry[] =>
  levels.map((level, index) => ({
    localDate: `2026-11-${String(from + index).padStart(2, '0')}`,
    emotionLevel: level as EmotionLevel | null,
  }))

const chapter = (overrides: Partial<ChapterData> = {}): ChapterData => ({
  number: 1,
  startLocalDate: '2026-11-01',
  endLocalDate: '2026-11-14',
  closed: true,
  days: days(Array.from({ length: 14 }, () => 3)),
  screening: [],
  feeling: null,
  changedAspects: [],
  ...overrides,
})

describe('look-back view logic', () => {
  it('limits "Điều gì đã khác đi" to two aspects and lets "Chưa thấy gì" stand alone', () => {
    let picked = toggleChangedAspect([], 'CALM_FASTER')
    picked = toggleChangedAspect(picked, 'UNDERSTAND_SELF')
    expect(toggleChangedAspect(picked, 'DAILY_EASIER')).toEqual(picked)
    expect(isAspectDimmed(picked, 'DAILY_EASIER')).toBe(true)
    expect(isAspectDimmed(picked, 'NOTHING_YET')).toBe(false)
    expect(toggleChangedAspect(picked, 'NOTHING_YET')).toEqual(['NOTHING_YET'])
    expect(toggleChangedAspect(['NOTHING_YET'], 'CALM_FASTER')).toEqual([
      'CALM_FASTER',
    ])
  })

  it('splits a chặng into two weeks and keeps a legacy chặng tail in the second', () => {
    const sections = buildWeekSections(2, days(Array(16).fill(3)))
    expect(
      sections.map((section) => [section.key, section.days.length]),
    ).toEqual([
      ['week-1', 7],
      ['week-2', 9],
    ])
    expect(sections[1]!.firstDay).toBe(8)
    // A running chặng at day 3 of 14 reserves the days still to come.
    const running = buildWeekSections(3, days([3, 3, 3]), { lengthDays: 14 })
    expect(running.map((section) => section.futureDays)).toEqual([4, 7])
  })

  it('builds the overview from every chặng and the running one up to today', () => {
    const payload = {
      chapters: [chapter()],
      running: {
        number: 2,
        startLocalDate: '2026-11-15',
        currentDay: 2,
        lengthDays: 14,
        supportCompleted: 0,
        days: days([3, 4, 5, 5], 15),
      },
    } as unknown as LookBackPayload
    const sections = buildOverviewSections(payload)
    expect(sections.map((section) => section.key)).toEqual([
      'chapter-1',
      'running',
    ])
    expect(sections[1]!.days).toHaveLength(2)
  })

  it('calls a chặng sparse under five recorded days', () => {
    expect(isSparseChapter(days([3, 3, 3, 3, null, null]))).toBe(true)
    expect(isSparseChapter(days([3, 3, 3, 3, 3, null]))).toBe(false)
  })

  it('compares a day with the last recorded one', () => {
    const list = days([2, null, 4, 4, 1])
    expect(compareText(list, 0)).toBe(
      'Lần ghi cảm xúc đầu tiên trong giai đoạn này.',
    )
    expect(compareText(list, 1)).toBe('Ngày này bạn chưa ghi cảm xúc.')
    expect(compareText(list, 2)).toBe('Nhẹ nhõm hơn lần ghi trước (01/11).')
    expect(compareText(list, 3)).toBe('Giữ mức như lần ghi trước (03/11).')
    expect(compareText(list, 4)).toBe('Nặng hơn lần ghi trước (04/11).')
  })

  it('states a side-by-side line only when the feeling and a scale disagree', () => {
    const scale = (direction: 'INCREASED' | 'DECREASED' | 'UNCHANGED') => ({
      instrument: 'PHQ9' as const,
      previous: { level: 'MILD' as const, score: 7 },
      current: { level: 'MILD' as const, score: 8 },
      direction,
    })
    expect(
      getChapterComparison(
        chapter({ feeling: 'BETTER', screening: [scale('INCREASED')] }),
      ),
    ).toContain('PHQ-9 thì nhích lên')
    expect(
      getChapterComparison(
        chapter({ feeling: 'BETTER', screening: [scale('DECREASED')] }),
      ),
    ).toBeNull()
    expect(getChapterComparison(chapter({ feeling: 'BETTER' }))).toBeNull()
  })

  it('lists the top helpful activities once each, "rất giúp ích" first', () => {
    const top = getTopHelpfulActivities(
      [
        chapter({
          helpfulActivities: [
            { title: 'Đi bộ', helpfulness: 'HELPFUL', reflection: '' },
            { title: 'Thở sâu', helpfulness: 'VERY_HELPFUL', reflection: '' },
            { title: 'Đi bộ', helpfulness: 'VERY_HELPFUL', reflection: '' },
          ],
        }),
      ],
      3,
    )
    expect(top.map((item) => item.title)).toEqual(['Thở sâu', 'Đi bộ'])
  })

  it('only offers an insight when active days run clearly better', () => {
    const point = (emotionLevel: number, supportCompleted: number) => ({
      localDate: '2026-11-01',
      emotionLevel,
      journalEntries: null,
      supportCompleted,
    })
    const better = [
      ...Array(3).fill(point(5, 1)),
      ...Array(3).fill(point(2, 0)),
    ]
    expect(insightSentence(better)).toContain('3 ngày bạn làm ít nhất một việc')
    expect(insightSentence([...better].slice(0, 5))).toBeUndefined()
  })

  it('lays the map out in order, widens a short map and bridges missing days', () => {
    const section = {
      key: 'a',
      label: 'a',
      chapterNumber: 1,
      firstDay: 1,
      days: days([5, null, 1]),
    }
    const layout = layoutJourneyMap([section], 360)
    expect(layout.width).toBeGreaterThanOrEqual(360)
    const [first, gap, last] = layout.stations
    expect(first!.y).toBeLessThan(last!.y)
    // The missing day sits on the line between its neighbours.
    expect(gap!.y).toBeGreaterThan(first!.y)
    expect(gap!.y).toBeLessThan(last!.y)
    expect(roadPath(layout.stations).startsWith('M ')).toBe(true)
  })

  it('orders a day timeline: clock moments first, day-only ones after', () => {
    const items = timelineOf({
      checkIn: null,
      activities: [],
      talks: [{ id: 't1', title: null }],
      journalEntries: 2,
      moodText: 'Tốt (4/5)',
    })
    expect(items.map((item) => item.kind)).toEqual(['mood', 'talk', 'journal'])
    expect(items[2]!.title).toBe('Viết 2 bài nhật ký')
  })
})
