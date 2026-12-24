import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import Svg, { G, Ellipse, Path } from 'react-native-svg'

// Ported from mentalbridge/features/mam/MamDizzy.tsx; keep in sync.
// The eye centres in the 96 px character box (fallback pose and Rive layout).
const EYES = [41.5, 54.5] as const
const SWIRL =
  'a.7 .7 0 1 1 1.2 .2 a1.5 1.5 0 1 1 -2.8 -.2 a2.3 2.3 0 1 1 4.4 .4'
const STAR =
  'M0 -5.2 L1.6 -1.6 L5.2 0 L1.6 1.6 L0 5.2 L-1.6 1.6 L-5.2 0 L-1.6 -1.6Z'
// Calm: the swirl and the orbit run for 8 s, then rest, still readable.
const PLAY_MS = 8000
const FACE = '#f5eedc' // Mầm's face tone in the rig
const STROKE = '#1f3f3a' // a darker step of Mầm's outline colour
const ORBIT_MS = 1600

// An ellipse of about 32 x 8 px around the sprout; the far side is smaller and fainter (the web's mam-orbit keyframes).
const ORBIT = {
  x: [-32, 0, 32, 0, -32],
  y: [0, 8, 0, -8, 0],
  scale: [0.85, 1.1, 0.85, 0.65, 0.85],
  opacity: [1, 1, 1, 0.55, 1],
}
// Still (reduced motion, or after the 8 s): rest at three points of the same ellipse.
const REST = [
  { x: -32, y: 0, scale: 0.95, opacity: 1 },
  { x: 32, y: 0, scale: 0.95, opacity: 1 },
  { x: 0, y: -8, scale: 0.85, opacity: 0.8 },
] as const

function at(values: readonly number[], p: number) {
  'worklet'
  const k = Math.min(3.999, Math.max(0, p * 4))
  const i = Math.floor(k)
  const from = values[i] ?? 0
  const to = values[i + 1] ?? from
  return from + (to - from) * (k - i)
}

function Star({ index, still }: Readonly<{ index: number; still: boolean }>) {
  // The web delays the stars by -0.53 s and -1.07 s: they start that far into the orbit.
  const start = (index * 0.53) / (ORBIT_MS / 1000)
  const p = useSharedValue(start)
  useEffect(() => {
    if (still) return
    p.set(
      withSequence(
        withTiming(1, {
          duration: (1 - start) * ORBIT_MS,
          easing: Easing.linear,
        }),
        withRepeat(
          withSequence(
            withTiming(0, { duration: 0 }),
            withTiming(1, { duration: ORBIT_MS, easing: Easing.linear }),
          ),
          -1,
        ),
      ),
    )
    return () => cancelAnimation(p)
  }, [still, p, start])
  const rest = REST[index]!
  const style = useAnimatedStyle(() =>
    still
      ? {
          opacity: rest.opacity,
          transform: [
            { translateX: rest.x },
            { translateY: rest.y },
            { scale: rest.scale },
          ],
        }
      : {
          opacity: at(ORBIT.opacity, p.value),
          transform: [
            { translateX: at(ORBIT.x, p.value) },
            { translateY: at(ORBIT.y, p.value) },
            { scale: at(ORBIT.scale, p.value) },
          ],
        },
  )
  return (
    <Animated.View style={[styles.star, style]}>
      <Svg
        width={10.4}
        height={10.4}
        viewBox="-5.2 -5.2 10.4 10.4"
        style={styles.visible}
      >
        <Path
          d={STAR}
          fill="#E1A651"
          stroke="#B07A26"
          strokeWidth={0.7}
          strokeLinejoin="round"
        />
      </Svg>
    </Animated.View>
  )
}

function Swirl({ cx, still }: Readonly<{ cx: number; still: boolean }>) {
  const turn = useSharedValue(0)
  useEffect(() => {
    if (still) return
    turn.set(
      withRepeat(
        withTiming(360, { duration: 1000, easing: Easing.linear }),
        -1,
      ),
    )
    return () => cancelAnimation(turn)
  }, [still, turn])
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value}deg` }],
  }))
  return (
    <Animated.View
      style={[
        styles.art,
        { transformOrigin: `${(cx / 96) * 100}% ${(55.6 / 96) * 100}%` },
        style,
      ]}
    >
      <Svg width={96} height={96} viewBox="0 0 96 96" style={styles.visible}>
        <Path
          d={`M${cx} 55.6 ${SWIRL}`}
          fill="none"
          stroke={STROKE}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Animated.View>
  )
}

/**
 * Mầm is broken (renderer failure, MB-814 design §E): swirl eyes, a wobbly mouth and three stars orbiting above the
 * head, drawn by the host because Rive itself is usually what failed. The body stays still. The motion plays for 8 s
 * after the component mounts (the host remounts it each time the dizzy message opens) and then settles; `still`
 * (reduced motion) never plays it.
 */
export function MamDizzy({
  size,
  still,
}: Readonly<{ size: number; still: boolean }>) {
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (still) return
    const timer = setTimeout(() => setSettled(true), PLAY_MS)
    return () => clearTimeout(timer)
  }, [still])
  const quiet = still || settled
  return (
    <View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.root, { width: size, height: size }]}
    >
      <View
        style={[
          styles.art,
          { transform: [{ scale: size / 96 }], transformOrigin: '0% 0%' },
        ]}
      >
        <Svg width={96} height={96} viewBox="0 0 96 96" style={styles.visible}>
          {EYES.map((cx) => (
            <G key={cx}>
              <Ellipse cx={cx} cy="55.4" rx="4.6" ry="5.2" fill={FACE} />
            </G>
          ))}
          <Ellipse cx="48" cy="62" rx="5.6" ry="2.6" fill={FACE} />
          <Path
            d="M43.8 62.2 q1.3 -1.9 2.6 0 t2.6 0 t2.6 0 t2.6 0"
            fill="none"
            stroke={STROKE}
            strokeWidth={1.3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
        {EYES.map((cx) => (
          <Swirl key={cx} cx={cx} still={quiet} />
        ))}
        {[0, 1, 2].map((index) => (
          <Star key={index} index={index} still={quiet} />
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0 },
  art: { position: 'absolute', top: 0, left: 0, width: 96, height: 96 },
  visible: { overflow: 'visible' },
  // Centred on (48, 10) of the 96 box.
  star: {
    position: 'absolute',
    left: 48 - 5.2,
    top: 10 - 5.2,
    width: 10.4,
    height: 10.4,
  },
})
