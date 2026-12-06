import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import Svg, { ClipPath, Defs, Ellipse, G, Path } from 'react-native-svg'

// Ported from mentalbridge/features/mam/MamAirplane.tsx; keep in sync.
// The welcome plane (MB-894, docs/ADR_MAM_RIVE_V2_CONTRACT.md). Drawn in the character's artboard
// space (512 units = the character box) and flying right; the host flips it with `scaleX`. Mầm sits
// between the two layers: the back layer is the cockpit hollow and the far wings, the front layer the
// fuselage rim that hides her belly and feet. Decorative: no touches, no text, hidden from AT.

const C = {
  cream: '#F5EEDC',
  hull: '#FBF3E2',
  line: '#3E6B64',
  leaf: '#9CBF7E',
  leafFar: '#86A96B',
  vein: '#5E8A5B',
  amber: '#E0A448',
  amberLine: '#B07A26',
  ink: '#2F5A53',
}
const FUSELAGE =
  'M-60 430 C-40 404 60 398 150 404 L150 412 Q256 426 362 412 L362 404 C420 402 470 420 478 452 C482 480 460 500 420 502 L40 498 C-10 494 -50 470 -60 430 Z'

export interface MamPlaneValues {
  planeX: SharedValue<number>
  planeY: SharedValue<number>
  planeRotate: SharedValue<number>
  planeDir: SharedValue<number>
  planeSquash: SharedValue<number>
  planeGroundBlob: SharedValue<number>
  planeOpacity: SharedValue<number>
}

/** The propeller: two blades half a turn apart, a 120 ms scaleY flicker reads as a spinning one. */
function Blade({ late, size }: Readonly<{ late: boolean; size: number }>) {
  const flick = useSharedValue(1)
  useEffect(() => {
    flick.set(
      withDelay(
        late ? 60 : 0,
        withRepeat(
          withTiming(0.12, { duration: 60, easing: Easing.linear }),
          -1,
          true,
        ),
      ),
    )
    return () => cancelAnimation(flick)
  }, [late, flick])
  const style = useAnimatedStyle(() => ({
    transform: [{ scaleY: flick.value }],
  }))
  return (
    <Animated.View
      style={[
        styles.fill,
        {
          width: size,
          height: size,
          transformOrigin: `${(486 / 5.12).toFixed(2)}% ${(452 / 5.12).toFixed(2)}%`,
        },
        style,
      ]}
    >
      <Svg
        width={size}
        height={size}
        viewBox="0 0 512 512"
        style={styles.visible}
      >
        <Ellipse
          cx="486"
          cy="452"
          rx="9"
          ry="64"
          fill={C.hull}
          stroke={C.line}
          strokeWidth="3"
        />
      </Svg>
    </Animated.View>
  )
}

export function MamAirplane({
  layer,
  size,
  values,
}: Readonly<{
  layer: 'back' | 'front'
  size: number
  values: MamPlaneValues
}>) {
  const clip = `fuselage-${layer}`
  const style = useAnimatedStyle(() => ({
    opacity: values.planeOpacity.value,
    transform: [
      { translateX: values.planeX.value },
      { translateY: values.planeY.value },
      { rotate: `${values.planeRotate.value}deg` },
      { scaleX: values.planeDir.value },
      { scaleY: values.planeSquash.value },
    ],
  }))
  return (
    <Animated.View
      pointerEvents="none"
      exiting={FadeOut.duration(180)}
      style={[
        styles.fill,
        // The body's own pivot, so the seated Mầm and the plane bank around one point.
        { width: size, height: size, transformOrigin: '50% 62%' },
        style,
      ]}
    >
      <Svg
        width={size}
        height={size}
        viewBox="0 0 512 512"
        style={styles.visible}
      >
        {layer === 'back' ? (
          <G>
            <Ellipse
              cx="256"
              cy="414"
              rx="112"
              ry="14"
              fill={C.ink}
              opacity=".3"
            />
            <Path
              d="M368 406 Q384 386 420 388 Q446 392 440 408 Z"
              fill={C.leafFar}
              stroke={C.line}
              strokeWidth="6"
              strokeLinejoin="round"
            />
            <Ellipse
              cx="-24"
              cy="404"
              rx="34"
              ry="9"
              fill={C.leafFar}
              stroke={C.line}
              strokeWidth="5"
            />
          </G>
        ) : (
          <G strokeLinejoin="round" strokeLinecap="round">
            <Defs>
              <ClipPath id={clip}>
                <Path d={FUSELAGE} />
              </ClipPath>
            </Defs>
            <Path
              d="M-48 432 L-74 338 Q-70 322 -52 330 L22 408 Z"
              fill={C.hull}
              stroke={C.line}
              strokeWidth="6"
            />
            <Path
              d="M-73 336 Q-70 323 -53 331 L-38 348 Q-58 350 -73 336 Z"
              fill={C.amber}
              stroke={C.amberLine}
              strokeWidth="3"
            />
            <Path d={FUSELAGE} fill={C.hull} stroke={C.line} strokeWidth="6" />
            <Path
              d="M-30 462 C80 470 300 472 470 462"
              fill="none"
              stroke={C.amber}
              strokeWidth="10"
              clipPath={`url(#${clip})`}
            />
            <Path
              d="M0 0 C-8 -16 -34 -22 -48 -10 C-36 4 -14 8 0 0 Z"
              transform="translate(70 462) scale(.7) rotate(180)"
              fill={C.leaf}
              stroke={C.line}
              strokeWidth="5"
            />
            <Path
              d="M150 452 L338 452 Q378 456 356 478 L184 504 Q134 508 150 452 Z"
              fill={C.leaf}
              stroke={C.line}
              strokeWidth="6"
            />
            <Path
              d="M170 470 L336 466"
              stroke={C.vein}
              strokeWidth="4"
              fill="none"
            />
            <Path
              d="M200 498 L192 540 M330 498 L338 540"
              stroke={C.line}
              strokeWidth="7"
              fill="none"
            />
            {[192, 338].map((x) => (
              <G key={x}>
                <Ellipse
                  cx={x}
                  cy="548"
                  rx="18"
                  ry="18"
                  fill={C.ink}
                  stroke={C.line}
                  strokeWidth="4"
                />
                <Ellipse cx={x} cy="548" rx="6" ry="6" fill={C.hull} />
              </G>
            ))}
            <Ellipse
              cx="482"
              cy="452"
              rx="16"
              ry="16"
              fill={C.amber}
              stroke={C.amberLine}
              strokeWidth="4"
            />
            <Ellipse
              cx="486"
              cy="452"
              rx="6"
              ry="66"
              fill={C.cream}
              opacity=".35"
            />
          </G>
        )}
      </Svg>
      {layer === 'front' ? (
        <>
          <Blade late={false} size={size} />
          <Blade late size={size} />
        </>
      ) : null}
    </Animated.View>
  )
}

export interface MamFlightFxHandle {
  /** One cloud puff at a point in the character box, in px; `scale` is the flight scale. */
  emit(x: number, y: number, scale: number): void
}

const MAX_PUFFS = 14
/** Puff radii in px at dock size, cycled: a varied trail without randomness. */
const PUFF_RADII = [9, 13, 11, 16, 10, 14]
const PUFF_MS = 900

interface PuffSpec {
  id: number
  x: number
  y: number
  r: number
}

function Puff({
  puff,
  onDone,
}: Readonly<{ puff: PuffSpec; onDone: (id: number) => void }>) {
  const p = useSharedValue(0)
  useEffect(() => {
    p.set(
      withTiming(1, {
        duration: PUFF_MS,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
      }),
    )
    const timer = setTimeout(() => onDone(puff.id), PUFF_MS)
    return () => clearTimeout(timer)
  }, [p, puff.id, onDone])
  const style = useAnimatedStyle(() => ({
    opacity: 0.9 * (1 - p.value),
    transform: [{ translateY: -6 * p.value }, { scale: 0.6 + 0.8 * p.value }],
  }))
  return (
    <Animated.View
      style={[
        styles.puff,
        {
          left: puff.x - puff.r,
          top: puff.y - puff.r,
          width: puff.r * 2,
          height: puff.r * 2,
        },
        style,
      ]}
    />
  )
}

/**
 * The plane's ground blob (a soft patch under the wheels) and its cloud trail. Puffs live in the flight space (they stay where
 * they were dropped) and animate transform and opacity only; an unmounted layer removes them all.
 */
export function MamFlightFx({
  size,
  values,
  ref,
}: Readonly<{
  size: number
  values: MamPlaneValues
  ref: Ref<MamFlightFxHandle>
}>) {
  const [puffs, setPuffs] = useState<readonly PuffSpec[]>([])
  const count = useRef(0)
  const scale = size / 512
  useImperativeHandle(ref, () => ({
    emit(x, y, flightScale) {
      // The id is read now: the updater runs later, after another puff may have bumped the counter (duplicate keys).
      count.current += 1
      const id = count.current
      const r = PUFF_RADII[id % PUFF_RADII.length]! * flightScale
      setPuffs((list) => [...list.slice(-(MAX_PUFFS - 1)), { id, x, y, r }])
    },
  }))
  const remove = useCallback(
    (id: number) => setPuffs((list) => list.filter((p) => p.id !== id)),
    [],
  )
  const blob = useAnimatedStyle(() => ({
    opacity: values.planeGroundBlob.value * 0.18,
    transform: [{ translateX: values.planeX.value }],
  }))
  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.blob,
          {
            left: 26 * scale,
            top: 474 * scale,
            width: 460 * scale,
            height: 28 * scale,
          },
          blob,
        ]}
      />
      <View pointerEvents="none" style={styles.trail}>
        {puffs.map((puff) => (
          <Puff key={puff.id} puff={puff} onDone={remove} />
        ))}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, overflow: 'visible' },
  visible: { overflow: 'visible' },
  trail: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    overflow: 'visible',
  },
  blob: { position: 'absolute', borderRadius: 999, backgroundColor: '#2f5a53' },
  puff: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: '#e7efe1',
    borderWidth: 1.5,
    borderColor: 'rgba(62, 107, 100, 0.3)',
  },
})
