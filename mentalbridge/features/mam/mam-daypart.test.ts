import { describe, expect, it } from 'vitest'

import { MAM_DAYPART_LINES, mamDaypart, mamDaypartLine } from './mam-daypart'
import { MAM_BANNED_WORDS, MAM_LINE_MAX } from './mam-lines'

const at = (time: string) => new Date(`2026-12-06T${time}:00`)

describe('mamDaypart', () => {
  it.each([
    ['04:59', 'LATE_NIGHT'],
    ['05:00', 'MORNING'],
    ['11:59', 'MORNING'],
    ['12:00', 'AFTERNOON'],
    ['17:59', 'AFTERNOON'],
    ['18:00', 'EVENING'],
    ['21:59', 'EVENING'],
    ['22:00', 'LATE_NIGHT'],
    ['00:30', 'LATE_NIGHT'],
  ])('%s is %s', (time, daypart) => {
    expect(mamDaypart(at(time))).toBe(daypart)
  })
})

describe('mamDaypartLine', () => {
  it('pairs the pattern with the hour', () => {
    expect(mamDaypartLine('FLAT', 'AFTERNOON', true)?.line.text).toBe(
      MAM_DAYPART_LINES.FLAT.AFTERNOON?.text,
    )
    expect(mamDaypartLine('DIP_AFTER_GOOD', 'LATE_NIGHT', true)?.key).toBe(
      'LOW_SUDDEN_LATE_NIGHT',
    )
    expect(
      mamDaypartLine('PERSISTENT_LOW', 'AFTERNOON', true)?.line.action,
    ).toEqual({ href: '/support-plan', label: 'Xem việc hôm nay' })
  })

  it('speaks the flat line for a cheering state the look-back does not cheer', () => {
    const line = mamDaypartLine('STEADY_GOOD', 'EVENING', false)
    expect(line?.key).toBe('FLAT_EVENING')
    expect(line?.voice).toBe('FLAT')
    expect(mamDaypartLine('IMPROVING', 'MORNING', true)?.key).toBe(
      'IMPROVING_MORNING',
    )
  })

  it('keeps the owner lines and is silent without data at night', () => {
    expect(mamDaypartLine('BOUNCE_BACK', 'MORNING', true)).toBeNull()
    expect(mamDaypartLine('WELCOME_BACK', 'EVENING', true)).toBeNull()
    expect(mamDaypartLine('NO_DATA', 'LATE_NIGHT', true)).toBeNull()
    expect(mamDaypartLine('NO_DATA', 'MORNING', true)?.voice).toBe('FLAT')
  })

  it('keeps the copy rules of mam-lines', () => {
    const texts = Object.values(MAM_DAYPART_LINES).flatMap((byPart) =>
      Object.values(byPart).map((line) => line!.text),
    )
    expect(texts).toHaveLength(23)
    for (const text of texts) {
      expect([...text].length).toBeLessThanOrEqual(MAM_LINE_MAX)
      expect(text).not.toMatch(/\d/)
      for (const word of MAM_BANNED_WORDS)
        expect(text.toLowerCase()).not.toContain(word)
    }
  })
})
