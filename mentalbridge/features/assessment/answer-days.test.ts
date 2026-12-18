import { describe, expect, it } from 'vitest'

import { answerDays } from './answer-days'

describe('answerDays', () => {
  it('adds the 14-day range to a PHQ-9 label without one', () => {
    expect(answerDays('Hơn nửa ngày', 2)).toEqual({
      text: 'Hơn nửa ngày',
      days: '8–10 ngày',
    })
  })

  it('moves a GAD-7 label range out of the text so it shows once', () => {
    expect(answerDays('Vài ngày (1-7 ngày)', 1)).toEqual({
      text: 'Vài ngày',
      days: '1–7 ngày',
    })
    expect(answerDays('Không bao giờ (0 ngày nào)', 0).text).toBe(
      'Không bao giờ',
    )
  })

  it('shows no range for an unknown value', () => {
    expect(answerDays('Khác', 7).days).toBeNull()
  })
})
