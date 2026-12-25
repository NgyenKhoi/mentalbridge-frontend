import {
  isCalmMode,
  riverMamBehavior,
  riverMamOneShot,
  screeningCalmMode,
} from './river-mam-cues'

describe('screening river Mầm cues', () => {
  it('uses only gentle responses after a positive PHQ-9 item 9, including in GAD-7', () => {
    const calm = isCalmMode(1)
    expect(calm).toBe(true)
    expect(screeningCalmMode('PHQ9', false, 1)).toBe(true)
    expect(screeningCalmMode('GAD7', true, undefined)).toBe(true)
    expect(screeningCalmMode('GAD7', true, 0)).toBe(true)
    expect(screeningCalmMode('GAD7', false, 9)).toBe(false)
    expect(
      riverMamBehavior({ calm, submitting: false, submitFailed: false }),
    ).toBe('gentle')
    expect(
      riverMamBehavior({ calm, submitting: true, submitFailed: false }),
    ).toBe('gentle')
    expect(riverMamOneShot({ type: 'pick' }, calm)).toBe('nod')
    for (const to of [1, 2, 3, 4, 5, 6, 7]) {
      expect(riverMamOneShot({ type: 'sail', from: to - 1, to }, calm)).toBe(
        'look_around',
      )
      expect(riverMamOneShot({ type: 'idle', round: to }, calm)).toBe(
        'look_around',
      )
    }
  })

  it('never waves or celebrates during the ordinary river journey', () => {
    const cues = [
      riverMamOneShot({ type: 'pick' }, false),
      ...Array.from({ length: 9 }, (_, to) =>
        riverMamOneShot({ type: 'sail', from: to - 1, to }, false),
      ),
      ...Array.from({ length: 9 }, (_, round) =>
        riverMamOneShot({ type: 'idle', round }, false),
      ),
    ]
    expect(new Set(cues)).toEqual(
      new Set(['nod', 'point', 'look_around', 'scratch', 'stretch']),
    )
    expect(cues).not.toContain('wave')
    expect(cues).not.toContain('celebrate')
  })
})
