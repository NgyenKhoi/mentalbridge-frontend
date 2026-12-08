import { describe, expect, it } from 'vitest'

import { formatDateTimeVi } from './date-time-vi'

describe('formatDateTimeVi', () => {
  it('shows hours and minutes, a comma, then the date, and never seconds', () => {
    const text = formatDateTimeVi('2026-12-04T04:44:34Z')
    expect(text).toMatch(/^\d{2}:\d{2}, \d{1,2}\/\d{1,2}\/2026$/)
    expect(text).not.toMatch(/\d{2}:\d{2}:\d{2}/)
  })
})
