import type { ReactNode } from 'react'
import type { Emotion } from '@/lib/emotion-check-in/contract'
import styles from './MoodIcon.module.css'

// "Inner weather": a feeling is like the weather, it passes. Sun for a good day, rain for a heavy one; no faces,
// so the icons never look like Mầm.
const round = (n: number) => Math.round(n * 100) / 100

function Sun({ cx, cy, r }: Readonly<{ cx: number; cy: number; r: number }>) {
  return (
    <g>
      <circle className={styles.halo} cx={cx} cy={cy} r={r * 1.55} />
      <g className={styles.rays}>
        {Array.from({ length: 8 }, (_, k) => {
          const a = (k * Math.PI) / 4
          return (
            <line
              key={k}
              x1={round(cx + Math.cos(a) * r * 1.85)}
              y1={round(cy + Math.sin(a) * r * 1.85)}
              x2={round(cx + Math.cos(a) * r * 2.35)}
              y2={round(cy + Math.sin(a) * r * 2.35)}
            />
          )
        })}
      </g>
      <circle className={styles.core} cx={cx} cy={cy} r={r} />
    </g>
  )
}

function CloudShape() {
  return (
    <>
      <circle cx="17" cy="27.5" r="6" />
      <circle cx="24" cy="23" r="8" />
      <circle cx="31" cy="27" r="6.5" />
      <rect x="17" y="27" width="14" height="6.5" />
    </>
  )
}

function Cloud({
  className = styles.cloud,
  at,
}: Readonly<{ className?: string; at?: string }>) {
  return (
    <g transform={at}>
      <g className={styles.drift}>
        <g className={styles.shade} transform="translate(0 1.6)">
          <CloudShape />
        </g>
        <g className={className}>
          <CloudShape />
        </g>
      </g>
    </g>
  )
}

const DROP =
  'M0 0C1.7 2.5 2.3 3.6 2.3 4.6a2.3 2.3 0 0 1-4.6 0c0-1 .6-2.1 2.3-4.6Z'

function Rain({
  at,
}: Readonly<{ at: readonly (readonly [number, number])[] }>) {
  return (
    <g>
      {/* The wrapper places the drop; the drop itself animates, so its CSS transform never replaces the position. */}
      {at.map(([x, y]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
          <path className={styles.drop} d={DROP} />
        </g>
      ))}
    </g>
  )
}

const scenes: Readonly<Record<Emotion, ReactNode>> = {
  GREAT: <Sun cx={24} cy={24} r={7.5} />,
  GOOD: (
    <>
      <Sun cx={30} cy={17} r={5.5} />
      <Cloud at="translate(-3 6)" />
    </>
  ),
  OKAY: (
    <>
      <Cloud className={styles.cloudBack} at="translate(15 4) scale(0.62)" />
      <Cloud at="translate(-1 1)" />
    </>
  ),
  LOW: (
    <>
      <Cloud at="translate(0 -4)" />
      <Rain
        at={[
          [18, 34],
          [24, 36.5],
          [30, 34],
        ]}
      />
    </>
  ),
  VERY_LOW: (
    <>
      <Cloud className={styles.cloudBack} at="translate(16 -1) scale(0.66)" />
      <Cloud at="translate(-1 -4)" />
      <Rain
        at={[
          [14, 34],
          [20, 37],
          [26, 34],
          [32, 37],
        ]}
      />
    </>
  ),
}

/** The mood's weather icon. `active` plays a one-time reveal (rays turn, clouds drift, rain falls) when chosen. */
export function MoodIcon({
  emotion,
  size = 36,
  active = false,
}: Readonly<{
  emotion: Emotion
  /** Pixels, or "1em" to follow the text size around it. */
  size?: number | string
  active?: boolean
}>) {
  return (
    <svg
      className={`${styles.icon} ${styles[emotion]} ${active ? styles.active : ''}`}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
    >
      <circle className={styles.sky} cx="24" cy="24" r="24" />
      {scenes[emotion]}
    </svg>
  )
}
