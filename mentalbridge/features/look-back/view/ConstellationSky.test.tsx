import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const day = vi.hoisted(() => ({
  getSupportPlanActionOccurrences: vi.fn(),
  getCurrentSupportPlanActions: vi.fn(),
  getEmotionCheckIn: vi.fn(),
}))
vi.mock('@/features/support-plan/api/browser-support-plan-actions', () => ({
  getSupportPlanActionOccurrences: day.getSupportPlanActionOccurrences,
  getCurrentSupportPlanActions: day.getCurrentSupportPlanActions,
}))
vi.mock('@/features/emotion-check-in/api/browser-emotion-check-in', () => ({
  getEmotionCheckIn: day.getEmotionCheckIn,
}))

import { ConstellationSky } from './ConstellationSky'
import { buildWeekSections } from './lookBackLogic'
import type { EmotionLevel } from './look-back-view-model'

const days = (levels: Array<EmotionLevel | null>) =>
  levels.map((emotionLevel, index) => ({
    localDate: `2026-11-${String(index + 9).padStart(2, '0')}`,
    emotionLevel,
  }))

const sky = (
  levels: Array<EmotionLevel | null>,
  options: { lengthDays?: number } = {},
) => (
  <ConstellationSky
    title="Bản đồ chòm sao Chặng 2"
    sections={buildWeekSections(2, days(levels), options)}
  />
)

const stars = () =>
  screen.getAllByRole('button', { name: /^Ngày \d+, \d+\/\d+:/ })

beforeEach(() => {
  vi.clearAllMocks()
  day.getCurrentSupportPlanActions.mockRejectedValue(new Error('none'))
  day.getSupportPlanActionOccurrences.mockResolvedValue({ occurrences: [] })
  day.getEmotionCheckIn.mockRejectedValue(new Error('none'))
})

describe('ConstellationSky', () => {
  it('draws a running chặng with no recorded day without failing', () => {
    render(sky([null, null, null], { lengthDays: 14 }))
    expect(stars()).toHaveLength(3)
    expect(stars()[0]).toHaveAccessibleName(/chưa ghi cảm xúc/)
  })

  it('keeps one star in the Tab order and moves it with the arrow keys', () => {
    render(sky([null, 4, 2, 5]))
    const all = stars()
    // The first recorded day is where Tab lands.
    expect(all.map((star) => star.tabIndex)).toEqual([-1, 0, -1, -1])

    all[1].focus()
    fireEvent.keyDown(all[1], { key: 'ArrowRight' })
    expect(all[2]).toHaveFocus()
    expect(all.map((star) => star.tabIndex)).toEqual([-1, -1, 0, -1])
    fireEvent.keyDown(all[2], { key: 'End' })
    expect(all[3]).toHaveFocus()
    fireEvent.keyDown(all[3], { key: 'ArrowRight' })
    expect(all[3]).toHaveFocus()
    fireEvent.keyDown(all[3], { key: 'Home' })
    expect(all[0]).toHaveFocus()
    fireEvent.keyDown(all[0], { key: 'ArrowLeft' })
    expect(all[0]).toHaveFocus()
  })

  it('tells a screen reader what the filter lights, in a region that stays mounted', () => {
    render(sky([5, 4, 3, 1]))
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('')

    fireEvent.click(screen.getByRole('button', { name: /Ngày vui/ }))
    // The same element: its text changed, it was not mounted anew.
    expect(screen.getByRole('status')).toBe(status)
    expect(status).toHaveTextContent('2 ngày vui')
    expect(stars().map((star) => star.dataset.filter)).toEqual([
      'match',
      'match',
      'dim',
      'dim',
    ])

    fireEvent.click(screen.getByRole('button', { name: 'Hiện tất cả' }))
    expect(screen.getByRole('status')).toBe(status)
    expect(status).toHaveTextContent('')
  })

  it('marks the day last opened as selected until another one opens', async () => {
    render(sky([5, 4, 3]))
    expect(stars().every((star) => !star.hasAttribute('aria-current'))).toBe(
      true,
    )

    fireEvent.click(stars()[0])
    const dialog = await screen.findByRole('dialog', { name: /Ngày 1/ })
    expect(
      screen.getAllByRole('button', { name: /^Ngày 1,/, hidden: true })[0],
    ).toHaveAttribute('aria-current', 'true')

    fireEvent.click(within(dialog).getByRole('button', { name: /Ngày 2/ }))
    const [first, second] = screen.getAllByRole('button', {
      name: /^Ngày [12],/,
      hidden: true,
    })
    expect(first).not.toHaveAttribute('aria-current')
    expect(second).toHaveAttribute('aria-current', 'true')
  })
})
