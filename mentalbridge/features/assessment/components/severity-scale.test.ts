import { describe, expect, it } from 'vitest'

import {
  computeRingDashoffset,
  computeSegmentedScorePercent,
  scaleBands,
} from './severity-scale'

describe('severity scale', () => {
  it('places each score inside the segment of its own band', () => {
    const phq = scaleBands('PHQ9')
    const gad = scaleBands('GAD7')
    const segment = (value: number) => Math.floor(value / 25)

    expect(computeSegmentedScorePercent(8, phq)).toBe(42.5)
    expect(computeSegmentedScorePercent(6, gad)).toBe(32.5)
    ;[
      [0, 0],
      [4, 0],
      [5, 1],
      [9, 1],
      [10, 2],
      [14, 2],
      [15, 3],
      [27, 3],
    ].forEach(([score, band]) =>
      expect(segment(computeSegmentedScorePercent(score, phq))).toBe(band),
    )
    expect(segment(computeSegmentedScorePercent(21, gad))).toBe(3)
  })

  it('clamps out-of-range scores and tolerates no bands', () => {
    const gad = scaleBands('GAD7')
    expect(computeSegmentedScorePercent(-3, gad)).toBe(
      computeSegmentedScorePercent(0, gad),
    )
    expect(computeSegmentedScorePercent(99, gad)).toBe(
      computeSegmentedScorePercent(21, gad),
    )
    expect(computeSegmentedScorePercent(5, [])).toBe(0)
  })

  it('keeps the two top PHQ-9 classes in one visual band that ends at 27', () => {
    expect(scaleBands('PHQ9')[3]).toMatchObject({
      label: 'Khá nặng – Nặng',
      range: '15–27',
    })
    expect(scaleBands('GAD7')[3]).toMatchObject({
      label: 'Nặng',
      range: '15–21',
    })
  })

  it('maps a score to the ring dash offset', () => {
    expect(computeRingDashoffset(0, 27)).toBe(100)
    expect(computeRingDashoffset(21, 21)).toBe(0)
    expect(computeRingDashoffset(8, 27)).toBe(70.4)
    expect(computeRingDashoffset(5, 0)).toBe(100)
  })
})
