import { useEffect } from 'react'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg'

import { emphasisEasing } from '@/components/motion'

import type { Emotion } from './emotion-contract'

// Port of web `features/emotion-check-in/MoodIcon.tsx`: inner weather, no faces. Web CSS variables become constants.
const AMBER = '#E1A651'
const sky: Record<Emotion, string> = {
  GREAT: '#F8E6BF',
  GOOD: '#E8EED6',
  OKAY: '#DCE6D6',
  LOW: '#E9E5F1',
  VERY_LOW: '#DCD5E8',
}
const DROP =
  'M0 0C1.7 2.5 2.3 3.6 2.3 4.6a2.3 2.3 0 0 1-4.6 0c0-1 .6-2.1 2.3-4.6Z'
const round = (n: number) => Math.round(n * 100) / 100

function Sun({ cx, cy, r }: Readonly<{ cx: number; cy: number; r: number }>) {
  return (
    <G>
      <Circle cx={cx} cy={cy} r={r * 1.55} fill={AMBER} opacity={0.26} />
      {Array.from({ length: 8 }, (_, k) => {
        const a = (k * Math.PI) / 4
        return (
          <Line
            key={k}
            x1={round(cx + Math.cos(a) * r * 1.85)}
            y1={round(cy + Math.sin(a) * r * 1.85)}
            x2={round(cx + Math.cos(a) * r * 2.35)}
            y2={round(cy + Math.sin(a) * r * 2.35)}
            stroke={AMBER}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
        )
      })}
      <Circle cx={cx} cy={cy} r={r} fill={AMBER} />
    </G>
  )
}

function CloudShape({ fill }: Readonly<{ fill: string }>) {
  return (
    <>
      <Circle cx={17} cy={27.5} r={6} fill={fill} />
      <Circle cx={24} cy={23} r={8} fill={fill} />
      <Circle cx={31} cy={27} r={6.5} fill={fill} />
      <Rect x={17} y={27} width={14} height={6.5} fill={fill} />
    </>
  )
}

function Cloud({ fill, at }: Readonly<{ fill: string; at: string }>) {
  return (
    <G transform={at}>
      <G transform="translate(0 1.6)">
        <CloudShape fill="rgba(27, 42, 34, 0.09)" />
      </G>
      <CloudShape fill={fill} />
    </G>
  )
}

function Rain({
  at,
  fill,
}: Readonly<{ at: readonly (readonly [number, number])[]; fill: string }>) {
  return (
    <G>
      {at.map(([x, y]) => (
        <G key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
          <Path d={DROP} fill={fill} />
        </G>
      ))}
    </G>
  )
}

function Scene({ emotion }: Readonly<{ emotion: Emotion }>) {
  switch (emotion) {
    case 'GREAT':
      return <Sun cx={24} cy={24} r={7.5} />
    case 'GOOD':
      return (
        <>
          <Sun cx={30} cy={17} r={5.5} />
          <Cloud fill="#FFFFFF" at="translate(-3 6)" />
        </>
      )
    case 'OKAY':
      return (
        <>
          <Cloud fill="#F5F8F3" at="translate(15 4) scale(0.62)" />
          <Cloud fill="#FFFFFF" at="translate(-1 1)" />
        </>
      )
    case 'LOW':
      return (
        <>
          <Cloud fill="#C8BFD9" at="translate(0 -4)" />
          <Rain
            fill="#9A8CAE"
            at={[
              [18, 34],
              [24, 36.5],
              [30, 34],
            ]}
          />
        </>
      )
    case 'VERY_LOW':
      return (
        <>
          <Cloud fill="#C3B9D3" at="translate(16 -1) scale(0.66)" />
          <Cloud fill="#AB9FC0" at="translate(-1 -4)" />
          <Rain
            fill="#75688B"
            at={[
              [14, 34],
              [20, 37],
              [26, 34],
              [32, 37],
            ]}
          />
        </>
      )
  }
}

/** The mood's weather icon; `active` eases it up 8 % when chosen (web also turns rays and drops rain; skipped here). */
export function MoodIcon({
  emotion,
  size = 36,
  active = false,
}: Readonly<{ emotion: Emotion; size?: number; active?: boolean }>) {
  const reduceMotion = useReducedMotion()
  const scale = useSharedValue(active ? 1.08 : 1)
  useEffect(() => {
    scale.value = withTiming(active ? 1.08 : 1, {
      duration: reduceMotion ? 0 : 220,
      easing: emphasisEasing,
    })
  }, [active, reduceMotion, scale])
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }))
  return (
    <Animated.View
      style={style}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Circle cx={24} cy={24} r={24} fill={sky[emotion]} />
        <Scene emotion={emotion} />
      </Svg>
    </Animated.View>
  )
}
