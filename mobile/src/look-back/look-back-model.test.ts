import type { ActivityDashboard } from '@/analytics/activity-api'
import {
  composeLookBack,
  narrativeFor,
  windowDays,
} from './look-back-model.generated'

function dashboard(): ActivityDashboard {
  const daily = Array.from({ length: 14 }, (_, index) => ({
    localDate: `2026-11-${String(index + 1).padStart(2, '0')}`,
    assessments: 0,
    journals: 0,
    emotions: index === 1 ? 0 : 1,
    emotionLevel: index === 1 ? null : index < 7 ? 2 : 4,
    supportCompleted: 0,
    supportSkipped: 0,
    appointments: 0,
    total: index === 1 ? 0 : 1,
  }))
  return {
    asOfLocalDate: '2026-11-14',
    startLocalDate: '2026-11-01',
    timezone: 'Asia/Ho_Chi_Minh',
    daily,
    summary: {
      totalActivities: 13,
      activeDays: 13,
      assessmentSubmissions: 0,
      journalEntries: 0,
      journalActiveDays: 0,
      emotionCheckIns: 13,
      emotionActiveDays: 13,
      supportCompleted: 0,
      supportSkipped: 0,
      appointmentEvents: 0,
      currentEmotionStreak: 0,
      latestAssessmentInstrument: null,
      latestAssessmentSubmittedAt: null,
    },
    sources: {
      assessments: 'empty',
      journals: 'empty',
      emotions: 'available',
      supportPlans: 'available',
      appointments: 'empty',
    },
    partial: false,
    bounded: {
      windowDays: 30,
      assessmentLimit: 20,
      journalLimit: 20,
      emotionLimit: 30,
      appointmentLimit: 20,
    },
  }
}
it('uses the web thresholds and keeps unrecorded days as gaps', () => {
  expect(narrativeFor(14, 3, 3.5)).toBe('IMPROVING')
  expect(narrativeFor(14, 3, 3.49)).toBe('STEADY')
  expect(narrativeFor(14, 3, 2.5)).toBe('HARDER')
  expect(narrativeFor(4, 3, 4)).toBe('SPARSE')
  const view = composeLookBack({
    dashboard: dashboard(),
    conversations: [],
    progress: [],
    degraded: false,
  })
  expect(view.days[1]!.emotionLevel).toBeNull()
  expect(view.narrative).toBe('IMPROVING')
  expect(view.weeks[0]!.moodAverage).toBe(2)
  expect(view.weeks[1]!.moodAverage).toBe(4)
})
it('does not turn a failed owner source into zero activity', () => {
  const data = dashboard()
  data.sources.supportPlans = 'unavailable'
  const view = composeLookBack({
    dashboard: data,
    conversations: null,
    progress: [],
    degraded: true,
  })
  expect(view.days[0]!.supportCompleted).toBeNull()
  expect(view.weeks[0]!.supportCompleted).toBeNull()
  expect(view.conversations).toBeNull()
  expect(view.partial).toBe(true)
})
it('keeps a selected closed chapter on its own dates', () => {
  const days = windowDays(dashboard().daily, '2026-11-03', '2026-11-09')
  expect(days).toHaveLength(7)
  expect(days[0]!.localDate).toBe('2026-11-03')
  expect(days[6]!.localDate).toBe('2026-11-09')
})
