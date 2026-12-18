import { useId, type CSSProperties } from 'react'

import type {
  Instrument,
  ScreeningLevel,
} from '@/features/assessment/api/care-contract'

import './screening-score-card.css'

const RING = 264 // circumference of the r=42 ring
const topic: Record<Instrument, string> = {
  PHQ9: 'Tâm trạng · PHQ-9',
  GAD7: 'Lo âu · GAD-7',
}
const maximum: Record<Instrument, number> = { PHQ9: 27, GAD7: 21 }
const levelLabel: Record<ScreeningLevel, string> = {
  MINIMAL: 'tối thiểu',
  MILD: 'nhẹ',
  MODERATE: 'trung bình',
  MODERATELY_SEVERE: 'khá nặng',
  SEVERE: 'nặng',
}
// The last segment spans two PHQ-9 levels; the title keeps the exact level.
const segments: Record<Instrument, ReadonlyArray<readonly [string, string]>> = {
  PHQ9: [
    ['Tối thiểu', '0–4'],
    ['Nhẹ', '5–9'],
    ['Trung bình', '10–14'],
    ['Khá nặng – Nặng', '15–27'],
  ],
  GAD7: [
    ['Tối thiểu', '0–4'],
    ['Nhẹ', '5–9'],
    ['Trung bình', '10–14'],
    ['Nặng', '15–21'],
  ],
}
const segmentOf: Record<ScreeningLevel, number> = {
  MINIMAL: 0,
  MILD: 1,
  MODERATE: 2,
  MODERATELY_SEVERE: 3,
  SEVERE: 3,
}

// One score card for every screening result: the anonymous result and the signed-in meaning step.
export function ScreeningScoreCard({
  instrument,
  score,
  level,
  summary,
  heading: Heading = 'h2',
}: Readonly<{
  instrument: Instrument
  score: number
  level: ScreeningLevel
  summary?: string
  heading?: 'h2' | 'h3'
}>) {
  const max = maximum[instrument]
  const active = segmentOf[level]
  const id = useId()
  return (
    <section
      className="ssc"
      data-level={level.toLowerCase().replaceAll('_', '-')}
      aria-labelledby={id}
    >
      <div className="ssc-head">
        <p className="ssc-topic">{topic[instrument]}</p>
        <Heading id={id} className="ssc-title">
          {score}/{max} điểm · Mức {levelLabel[level]}
        </Heading>
      </div>
      <ol className="ssc-scale" aria-label="Các mức điểm">
        {segments[instrument].map(([word, range], index) => (
          <li key={word} aria-current={index === active ? 'true' : undefined}>
            {word} <span className="ssc-range">({range})</span>
            {index === active && (
              <span className="sr-only"> (mức của bạn)</span>
            )}
          </li>
        ))}
      </ol>
      {summary && <p className="ssc-summary">{summary}</p>}
      <div
        className="ssc-ring"
        aria-hidden="true"
        style={
          {
            '--ssc-offset': `${RING - (RING * Math.min(score, max)) / max}`,
          } as CSSProperties
        }
      >
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="42" className="ssc-ring-track" />
          <circle cx="50" cy="50" r="42" className="ssc-ring-bar" />
        </svg>
        <span className="ssc-ring-value">
          {score}
          <small>/{max}</small>
        </span>
      </div>
    </section>
  )
}
