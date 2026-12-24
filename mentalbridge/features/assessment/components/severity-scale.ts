export type ScaleBand = Readonly<{
  label: string
  range: string
  min: number
  max: number
}>

/** Four visual bands per instrument; the last one spans the two top PHQ-9 classes (exact class stays in the badge). */
export function scaleBands(instrument: 'PHQ9' | 'GAD7'): ScaleBand[] {
  const top = instrument === 'PHQ9' ? 27 : 21
  return [
    { label: 'Tối thiểu', range: '0–4', min: 0, max: 4 },
    { label: 'Nhẹ', range: '5–9', min: 5, max: 9 },
    { label: 'Trung bình', range: '10–14', min: 10, max: 14 },
    {
      label: instrument === 'PHQ9' ? 'Khá nặng – Nặng' : 'Nặng',
      range: `15–${top}`,
      min: 15,
      max: top,
    },
  ]
}

/**
 * Score to a 0–100 position on equal-width segments. Each whole score owns one slot of its
 * band, so the marker always sits inside the band the badge names, never on a shared edge.
 */
export function computeSegmentedScorePercent(
  score: number,
  bands: readonly ScaleBand[],
): number {
  if (bands.length === 0) return 0
  const clamped = Math.max(
    bands[0].min,
    Math.min(score, bands[bands.length - 1].max),
  )
  const index = Math.max(
    0,
    bands.findIndex((band) => clamped >= band.min && clamped <= band.max),
  )
  const band = bands[index]
  const slot = (clamped - band.min + 0.5) / (band.max - band.min + 1)
  const width = 100 / bands.length
  return Number(((index + slot) * width).toFixed(1))
}

/** Ring progress as stroke-dashoffset on a circle drawn with pathLength="100". */
export function computeRingDashoffset(score: number, maximum: number): number {
  const ratio = maximum > 0 ? Math.max(0, Math.min(1, score / maximum)) : 0
  return Number((100 - ratio * 100).toFixed(1))
}
