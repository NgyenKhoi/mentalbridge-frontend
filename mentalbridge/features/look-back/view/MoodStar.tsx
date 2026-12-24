import type { CSSProperties, ReactNode } from 'react'

import { moodLabel, moodTone } from '../look-back-copy'
import type { EmotionLevel } from './look-back-view-model'
import styles from './MoodStar.module.css'

type Shape = 'sunburst' | 'fivePoint' | 'fourPoint' | 'crescent' | 'orb'
type Motion = 'breath' | 'sway' | 'rock' | 'ring' | 'core'

// One shape per mood, so colour is never the only difference: higher is bigger and brighter.
const STARS: Record<EmotionLevel, { size: number; shape: Shape }> = {
  5: { size: 32, shape: 'sunburst' },
  4: { size: 27, shape: 'fivePoint' },
  3: { size: 24, shape: 'fourPoint' },
  2: { size: 23, shape: 'crescent' },
  1: { size: 21, shape: 'orb' },
}

/** One part of a star that moves on its own; `glow` marks the part that carries the star's halo. */
type Layer = Readonly<{
  motion?: Motion
  glow?: boolean
  /** Where the part turns or grows from, when that is not the middle. */
  origin?: string
  body: ReactNode
}>

function layersOf(
  level: EmotionLevel | null,
  fill: string,
  soft: string,
): Layer[] {
  if (level === null)
    return [
      {
        motion: 'breath',
        body: (
          <circle cx="12" cy="12" r="5" fill="#9BB6AD" fillOpacity="0.24" />
        ),
      },
      {
        motion: 'core',
        body: (
          <circle cx="12" cy="12" r="2.6" fill="#B8D0C7" fillOpacity="0.72" />
        ),
      },
    ]
  switch (STARS[level].shape) {
    case 'sunburst':
      return [
        {
          motion: 'breath',
          body: (
            <circle cx="18" cy="18" r="13.5" fill={fill} fillOpacity="0.18" />
          ),
        },
        {
          motion: 'sway',
          glow: true,
          body: (
            <path
              d="M18 3.2 L20.4 11.4 L28.4 7.6 L24.6 15.6 L32.8 18 L24.6 20.4 L28.4 28.4 L20.4 24.6 L18 32.8 L15.6 24.6 L7.6 28.4 L11.4 20.4 L3.2 18 L11.4 15.6 L7.6 7.6 L15.6 11.4 Z"
              fill={fill}
              stroke={fill}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          ),
        },
        {
          motion: 'core',
          body: <circle cx="18" cy="18" r="4.6" fill={soft} />,
        },
      ]
    case 'fivePoint':
      return [
        {
          motion: 'breath',
          glow: true,
          body: (
            <>
              <circle cx="18" cy="18" r="12" fill={fill} fillOpacity="0.14" />
              <path
                d="M18 4.4 L21.7 12.6 L30.6 13.7 L24 19.8 L25.8 28.6 L18 24.2 L10.2 28.6 L12 19.8 L5.4 13.7 L14.3 12.6 Z"
                fill={fill}
                stroke={fill}
                strokeWidth="2.1"
                strokeLinejoin="round"
              />
            </>
          ),
        },
        {
          motion: 'core',
          body: <circle cx="18" cy="17.8" r="3.4" fill={soft} />,
        },
      ]
    case 'fourPoint':
      return [
        {
          motion: 'breath',
          glow: true,
          body: (
            <>
              <circle cx="18" cy="18" r="11" fill={fill} fillOpacity="0.13" />
              <path
                d="M18 4.5 C19.5 13 23 16.5 31.5 18 C23 19.5 19.5 23 18 31.5 C16.5 23 13 19.5 4.5 18 C13 16.5 16.5 13 18 4.5 Z"
                fill={fill}
              />
            </>
          ),
        },
        { motion: 'core', body: <circle cx="18" cy="18" r="3" fill={soft} /> },
      ]
    case 'crescent':
      return [
        {
          motion: 'breath',
          body: (
            <circle cx="18" cy="18" r="11.5" fill={fill} fillOpacity="0.14" />
          ),
        },
        {
          motion: 'rock',
          glow: true,
          body: (
            <path
              d="M21.8 6.8 A11.2 11.2 0 1 0 28.8 24.6 A9.2 9.2 0 1 1 21.8 6.8 Z"
              fill={fill}
            />
          ),
        },
        {
          motion: 'core',
          origin: '67% 39%',
          body: <circle cx="24.2" cy="14.2" r="2.5" fill={soft} />,
        },
      ]
    case 'orb':
      return [
        {
          motion: 'ring',
          body: (
            <circle
              cx="18"
              cy="18"
              r="11.2"
              stroke={fill}
              strokeOpacity="0.58"
              strokeWidth="1.6"
              fill={fill}
              fillOpacity="0.14"
            />
          ),
        },
        {
          glow: true,
          body: <circle cx="18" cy="18" r="6.4" fill={fill} />,
        },
        {
          motion: 'core',
          body: <circle cx="18" cy="18" r="2.7" fill={soft} />,
        },
      ]
  }
}

/**
 * A star of the sky, tinted from the mood tone; `null` is a day without a recorded mood.
 * `animated` lets it breathe, out of step with the others by `motionOffset`. Each moving part is an
 * HTML layer of its own, so the browser moves it on the GPU instead of repainting the SVG.
 */
export function MoodStarGlyph({
  level,
  size,
  animated = false,
  motionOffset = 0,
}: Readonly<{
  level: EmotionLevel | null
  size?: number
  animated?: boolean
  motionOffset?: number
}>) {
  const tone = level === null ? null : moodTone[moodLabel(level).key]
  const fill = tone ? `color-mix(in srgb, ${tone.color} 58%, white)` : ''
  const layers = layersOf(level, fill, tone?.soft ?? '')
  const box = level === null ? 24 : 36
  const px = size ?? (level === null ? 14 : STARS[level].size)
  const glow = tone
    ? ({
        filter: `drop-shadow(0 0 6px color-mix(in srgb, ${tone.color} 62%, transparent))`,
      } as CSSProperties)
    : undefined

  if (!animated)
    return (
      <svg
        width={px}
        height={px}
        viewBox={`0 0 ${box} ${box}`}
        fill="none"
        aria-hidden="true"
        style={glow}
      >
        {layers.map((layer, index) => (
          <g key={index}>{layer.body}</g>
        ))}
      </svg>
    )

  return (
    <span
      className={styles.glyph}
      aria-hidden="true"
      style={
        {
          width: px,
          height: px,
          '--breath-delay': `${((motionOffset * 0.65) % 4.4).toFixed(2)}s`,
          '--breath-dur': `${(5.4 + (motionOffset % 4) * 0.55).toFixed(2)}s`,
          '--twinkle-core-dur': `${(3.4 + (motionOffset % 3) * 0.6).toFixed(2)}s`,
        } as CSSProperties
      }
    >
      {layers.map((layer, index) => (
        <span
          key={index}
          className={`${styles.layer} ${layer.motion ? styles[layer.motion] : ''}`}
          style={layer.origin ? { transformOrigin: layer.origin } : undefined}
        >
          <svg
            width="100%"
            height="100%"
            viewBox={`0 0 ${box} ${box}`}
            fill="none"
            style={layer.glow ? glow : undefined}
          >
            {layer.body}
          </svg>
        </span>
      ))}
    </span>
  )
}
