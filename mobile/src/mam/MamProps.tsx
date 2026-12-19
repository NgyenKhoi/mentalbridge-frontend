import { useEffect, useId, useMemo } from 'react'
import { StyleSheet } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import Svg, {
  ClipPath,
  Defs,
  Ellipse,
  G,
  Path,
  Rect,
  Text as SvgText,
} from 'react-native-svg'

import type { MamPropId } from './core/mam-orchestrator'
import { BUTTERFLY_MS, BUTTERFLY_PATH } from './core/mam-scenes'

// Ported from mentalbridge/features/mam/MamProps.tsx; keep in sync.
// The host SVG props of the MB-896 variations (docs/ADR_MAM_RIVE_V2_CONTRACT.md). Drawn in the character's artboard
// space (512 units = the character box, like the welcome plane) with the rig's palette and stroke, around Mầm: `back`
// sits behind her, `front` over her (the pot's lip), `mover` rides along with her when a scene moves her.
// Decorative: no touches, hidden from assistive technology. Only transform and opacity animate, on the UI thread.

export type { MamPropId }
export type MamPropLayer = 'back' | 'front' | 'mover'
export type MamPropPhase = 'in' | 'out'
export type MamSignSide = 'right' | 'above'

const LAYERS: Record<MamPropId, readonly MamPropLayer[]> = {
  parachute: ['mover'],
  plantPot: ['back', 'front'],
  cheerSign: ['back'],
  umbrella: ['back'],
  butterfly: ['front'],
}
export const mamPropLayers = (id: MamPropId) => LAYERS[id]

const C = {
  ink: '#2F5A53',
  line: '#3E6B64',
  cream: '#F5EEDC',
  leaf: '#9CBF7E',
  amber: '#E0A448',
  amberLine: '#B07A26',
  cheek: '#E8B7A3',
  rain: '#A9D0D4',
  rainLine: '#6D9FA5',
  clay: '#D98F6B',
  clayDark: '#C77B5C',
  clayLight: '#E7A98A',
  soil: '#5C3D2E',
  wood: '#C99A6B',
}
const STROKE = {
  stroke: C.line,
  strokeLinejoin: 'round',
  strokeLinecap: 'round',
} as const

/** A dome with a scalloped hem: `from` and `to` are the hem's ends at height `hem`, `top` the apex. */
function canopy(
  from: number,
  to: number,
  hem: number,
  top: number,
  scallops: number,
) {
  const width = to - from
  const joints = Array.from(
    { length: scallops + 1 },
    (_, i) => to - (i * width) / scallops,
  )
  const hemPath = joints
    .slice(1)
    .map(
      (x, i) => `Q${joints[i]! - width / scallops / 2} ${hem + 34} ${x} ${hem}`,
    )
    .join(' ')
  const mid = (from + to) / 2
  const d = `M${from} ${hem} C${from - 10} ${top / 2} ${from + 170} ${top} ${mid} ${top} C${to - 170} ${top} ${to + 10} ${top / 2} ${to} ${hem} ${hemPath} Z`
  return { d, joints, mid }
}

// react-native-svg resolves `url(#id)` by plain ids: React's colons would break it.
const useSvgId = () => useId().replaceAll(':', '')

function Parachute() {
  const clip = useSvgId()
  const { d, joints, mid } = canopy(-100, 612, 20, -330, 7)
  const fills = [C.leaf, C.cream, C.amber, C.cream, C.leaf, C.cream, C.amber]
  const fists = [121, 391]
  return (
    <G>
      <Defs>
        <ClipPath id={clip}>
          <Path d={d} />
        </ClipPath>
      </Defs>
      <Path d={d} fill={C.cream} />
      <G clipPath={`url(#${clip})`}>
        {fills.map((fill, i) => (
          <Path
            key={i}
            fill={fill}
            d={`M${mid} -330 Q${(mid + joints[i]!) / 2 + (joints[i]! - mid) * 0.25} -150 ${joints[i]} 60 L${joints[i + 1]} 60 Q${(mid + joints[i + 1]!) / 2 + (joints[i + 1]! - mid) * 0.25} -150 ${mid} -330 Z`}
          />
        ))}
      </G>
      <G fill="none" {...STROKE} strokeWidth="5">
        <Path d={d} />
        {joints.slice(1, -1).map((x, i) => (
          <Path
            key={i}
            d={`M${mid} -330 Q${(mid + x) / 2 + (x - mid) * 0.25} -150 ${x} 20`}
            strokeWidth="3.5"
            opacity=".7"
          />
        ))}
      </G>
      <G fill="none" {...STROKE} strokeWidth="3.5">
        {joints.map((x, i) => (
          <Path key={i} d={`M${x} 22 L${fists[x < mid ? 0 : 1]} 314`} />
        ))}
      </G>
    </G>
  )
}

function PotBack() {
  return (
    <G {...STROKE} strokeWidth="6">
      <Ellipse
        cx="256"
        cy="500"
        rx="176"
        ry="16"
        fill={C.ink}
        opacity=".16"
        stroke="none"
      />
      <Ellipse cx="256" cy="376" rx="150" ry="22" fill={C.clayDark} />
      <Ellipse cx="256" cy="380" rx="134" ry="13" fill={C.soil} stroke="none" />
    </G>
  )
}

function PotFront() {
  return (
    <G {...STROKE} strokeWidth="6">
      <Path
        d="M114 392 L398 392 Q408 392 405 404 L376 492 Q372 506 356 506 L156 506 Q140 506 136 492 L107 404 Q104 392 114 392 Z"
        fill={C.clay}
      />
      <Path
        d="M134 438 L378 438"
        stroke={C.clayLight}
        strokeWidth="9"
        opacity=".75"
      />
      <Rect x="96" y="372" width="320" height="38" rx="16" fill={C.clayDark} />
      <Path
        d="M0 0 C-8 -16 -34 -22 -48 -10 C-36 4 -14 8 0 0 Z"
        transform="translate(282 474) scale(.62) rotate(-28)"
        fill={C.leaf}
        strokeWidth="7"
      />
    </G>
  )
}

/** The sign's measures (artboard units). Compact text is bigger so it stays at 12 px or more on the small dock. */
const SIGN = {
  regular: { w: 372, h: 156, font: 66 },
  compact: { w: 460, h: 190, font: 86 },
} as const
const SIGN_LEFT = 392
const SIGN_FOOT = 500
const SIGN_BOARD_BOTTOM = 300
const ABOVE_BOARD_BOTTOM = 20

/** Where the sign pivots, in artboard units (the pole's foot, or the pointer above her head). */
function signOrigin(side: MamSignSide, compact: boolean) {
  const { w } = SIGN[compact ? 'compact' : 'regular']
  return side === 'right'
    ? { x: SIGN_LEFT + w / 2, y: SIGN_FOOT }
    : { x: 256, y: ABOVE_BOARD_BOTTOM }
}

/**
 * "Giỏi lắm!" on a small board. On the roomy side of her (right of the dock) it stands on a pole; with no room there
 * it floats above her head with a little pointer.
 */
function CheerSign({
  compact,
  side,
}: Readonly<{ compact: boolean; side: MamSignSide }>) {
  const { w, h, font } = SIGN[compact ? 'compact' : 'regular']
  const left = side === 'right' ? SIGN_LEFT : 256 - w / 2
  const bottom = side === 'right' ? SIGN_BOARD_BOTTOM : ABOVE_BOARD_BOTTOM
  const top = bottom - h
  const cx = left + w / 2
  return (
    <G {...STROKE}>
      {side === 'right' ? (
        <>
          <Ellipse
            cx={cx}
            cy={SIGN_FOOT}
            rx="56"
            ry="10"
            fill={C.ink}
            opacity=".16"
            stroke="none"
          />
          <Rect
            x={cx - 8}
            y={bottom - 4}
            width="16"
            height={SIGN_FOOT - bottom + 4}
            rx="6"
            fill={C.wood}
            strokeWidth="6"
          />
        </>
      ) : (
        <Path
          d={`M${cx - 22} ${bottom - 2} L${cx} ${bottom + 26} L${cx + 22} ${bottom - 2} Z`}
          fill={C.cream}
          strokeWidth="6"
        />
      )}
      <Rect
        x={left}
        y={top}
        width={w}
        height={h}
        rx="20"
        fill={C.cream}
        strokeWidth="8"
      />
      <Rect
        x={left + 14}
        y={top + 14}
        width={w - 28}
        height={h - 28}
        rx="12"
        fill="none"
        stroke={C.amber}
        strokeWidth="4"
        strokeDasharray="14 10"
      />
      <SvgText
        x={cx}
        y={top + h / 2 + font * 0.34}
        textAnchor="middle"
        fontSize={font}
        fontWeight="700"
        fontStyle="italic"
        fill={C.ink}
        stroke="none"
        fontFamily="serif"
        transform={`rotate(-3 ${cx} ${top + h / 2})`}
      >
        Giỏi lắm!
      </SvgText>
    </G>
  )
}

function Umbrella() {
  const clip = useSvgId()
  const { d, joints, mid } = canopy(-40, 552, 20, -200, 4)
  const fills = [C.rain, C.cream, C.rain, C.cream]
  return (
    <G {...STROKE}>
      <Path
        d="M256 20 L372 436 Q378 462 354 462"
        fill="none"
        stroke={C.amberLine}
        strokeWidth="9"
      />
      <Defs>
        <ClipPath id={clip}>
          <Path d={d} />
        </ClipPath>
      </Defs>
      <Path d={d} fill={C.cream} stroke="none" />
      <G clipPath={`url(#${clip})`} stroke="none">
        {fills.map((fill, i) => (
          <Path
            key={i}
            fill={fill}
            d={`M${mid} -200 Q${(mid + joints[i]!) / 2} -120 ${joints[i]} 60 L${joints[i + 1]} 60 Q${(mid + joints[i + 1]!) / 2} -120 ${mid} -200 Z`}
          />
        ))}
      </G>
      <Path d={d} fill="none" strokeWidth="6" />
      <Path
        d={`M${mid} -200 L${mid} -222`}
        fill="none"
        stroke={C.amberLine}
        strokeWidth="7"
      />
    </G>
  )
}

// ---- Motion: each prop's entrance, exit and loops, ported from MamProps.module.css ----

const POT_FALL = Easing.bezier(0.5, 0, 0.9, 0.6)
const STANDARD = Easing.bezier(0.16, 1, 0.3, 1)

type Frame = {
  ty: number
  tx: number
  rot: number
  sx: number
  sy: number
  op: number
}
const REST: Frame = { ty: 0, tx: 0, rot: 0, sx: 1, sy: 1, op: 1 }
/** Where each prop starts when it enters (fractions of the box; degrees). */
const START: Record<MamPropId, Frame> = {
  plantPot: { ...REST, ty: -1.7, rot: -5 },
  parachute: REST,
  cheerSign: { ...REST, sx: 0.2, sy: 0.2, op: 0 },
  umbrella: { ...REST, ty: -0.14, sx: 0.6, sy: 0.6, op: 0 },
  butterfly: REST,
}
/** How long each exit takes: the prop is retired when it ends. */
const OUT_MS: Record<MamPropId, number> = {
  plantPot: 600,
  parachute: 700,
  cheerSign: 260,
  umbrella: 280,
  butterfly: 0,
}
// Pivot of the whole prop, as a percentage of its box.
const ORIGIN: Partial<Record<MamPropId, string>> = {
  parachute: '50% 61%',
  umbrella: '50% 3.9%',
}

function useEnterExit(
  id: MamPropId,
  phase: MamPropPhase,
  reduced: boolean,
  retire: boolean,
  onGone: (id: MamPropId) => void,
) {
  const start = START[id]
  const ty = useSharedValue(start.ty)
  const rot = useSharedValue(start.rot)
  const sx = useSharedValue(start.sx)
  const sy = useSharedValue(start.sy)
  const op = useSharedValue(start.op)
  useEffect(() => {
    if (phase !== 'in' || reduced) return
    if (id === 'plantPot') {
      // The pot falls onto her spot: gravity (a slow start, a fast fall), one small bounce, settled.
      ty.set(
        withSequence(
          withTiming(0, { duration: 476, easing: POT_FALL }),
          withTiming(-0.05, { duration: 131, easing: STANDARD }),
          withTiming(0, { duration: 115, easing: POT_FALL }),
        ),
      )
      rot.set(withTiming(0, { duration: 476, easing: POT_FALL }))
    } else if (id === 'cheerSign') {
      const timing = { duration: 380, easing: STANDARD }
      sx.set(withTiming(1, timing))
      sy.set(withTiming(1, timing))
      op.set(withTiming(1, timing))
    } else if (id === 'umbrella') {
      const timing = { duration: 360, easing: STANDARD }
      ty.set(withTiming(0, timing))
      sx.set(withTiming(1, timing))
      sy.set(withTiming(1, timing))
      op.set(withTiming(1, timing))
    }
  }, [phase, reduced, id, ty, rot, sx, sy, op])
  useEffect(() => {
    if (phase !== 'out') return
    // Reduced motion has no animation to wait for: the prop is retired at once.
    if (reduced) {
      if (retire) onGone(id)
      return
    }
    const ms = OUT_MS[id]
    const timing = { duration: ms, easing: STANDARD }
    if (id === 'plantPot') {
      ty.set(withTiming(0.26, timing))
      op.set(withTiming(0, timing))
    } else if (id === 'parachute') {
      ty.set(withTiming(0.34, timing))
      sy.set(withTiming(0.35, timing))
      op.set(withTiming(0, timing))
    } else if (id === 'cheerSign') {
      sx.set(withTiming(0.5, timing))
      sy.set(withTiming(0.5, timing))
      op.set(withTiming(0, timing))
    } else if (id === 'umbrella') {
      ty.set(withTiming(-0.1, timing))
      sx.set(withTiming(0.7, timing))
      sy.set(withTiming(0.7, timing))
      op.set(withTiming(0, timing))
    }
    if (!retire) return
    const timer = setTimeout(() => onGone(id), ms)
    return () => clearTimeout(timer)
  }, [phase, reduced, retire, id, onGone, ty, sx, sy, op])
  return { ty, rot, sx, sy, op }
}

/** A looping swing about the prop's pivot: the parachute's sway, the sign's wiggle. */
function useSwing(
  enabled: boolean,
  from: number,
  to: number,
  duration: number,
  delay = 0,
  times = -1,
) {
  const angle = useSharedValue(0)
  useEffect(() => {
    if (!enabled) return
    angle.set(
      withSequence(
        withTiming(from, { duration: 0 }),
        withDelay(
          delay,
          withRepeat(
            withTiming(to, { duration, easing: Easing.inOut(Easing.ease) }),
            times,
            true,
          ),
        ),
      ),
    )
    return () => {
      cancelAnimation(angle)
      angle.set(0)
    }
  }, [enabled, angle, from, to, duration, delay, times])
  return angle
}

const DROPS = [-90, -48, 566, 608, -70, 590]
const DROP_MS = 1150

/** One rain drop falling past the umbrella's edge, `index` apart from its neighbours (a negative delay in CSS). */
function Drop({
  x,
  index,
  scale,
}: Readonly<{ x: number; index: number; scale: number }>) {
  const fall = useSharedValue(((index * 190) % DROP_MS) / DROP_MS)
  useEffect(() => {
    const first = (1 - fall.get()) * DROP_MS
    fall.set(
      withSequence(
        withTiming(1, { duration: first, easing: Easing.linear }),
        withRepeat(
          withSequence(
            withTiming(0, { duration: 0 }),
            withTiming(1, { duration: DROP_MS, easing: Easing.linear }),
          ),
          -1,
        ),
      ),
    )
    return () => cancelAnimation(fall)
  }, [fall])
  const style = useAnimatedStyle(() => ({
    opacity:
      fall.value < 0.12
        ? (fall.value / 0.12) * 0.95
        : fall.value > 0.88
          ? ((1 - fall.value) / 0.12) * 0.95
          : 0.95,
    transform: [{ translateY: fall.value * 700 * scale }],
  }))
  return (
    <Animated.View
      style={[
        styles.prop,
        {
          width: 18 * scale,
          height: 35 * scale,
          left: (x - 9) * scale,
          top: -210 * scale,
        },
        style,
      ]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 18 35">
        <Path
          d="M9 0 C14 14 18 20 18 26 C18 32 14 35 9 35 C4 35 0 32 0 26 C0 20 4 14 9 0 Z"
          fill={C.rain}
          stroke={C.rainLine}
          strokeWidth="1.5"
        />
      </Svg>
    </Animated.View>
  )
}

function Butterfly({
  size,
  phase,
  reduced,
  onGone,
}: Readonly<{
  size: number
  phase: MamPropPhase
  reduced: boolean
  onGone: () => void
}>) {
  const x = useSharedValue(BUTTERFLY_PATH[0]!.x)
  const y = useSharedValue(BUTTERFLY_PATH[0]!.y)
  const o = useSharedValue(0)
  const flap = useSharedValue(1)
  const bob = useSharedValue(0)
  // The path already fades her out; when the sequence takes the prop away it is simply retired.
  useEffect(() => {
    if (phase === 'out') onGone()
  }, [phase, onGone])
  useEffect(() => {
    // Reduced motion: no look starts, but a stray render must not move either.
    if (reduced) return
    const legs = BUTTERFLY_PATH.slice(1).map((stop, i) => ({
      stop,
      ms: (stop.t - BUTTERFLY_PATH[i]!.t) * BUTTERFLY_MS,
    }))
    const timing = (ms: number) => ({
      duration: ms,
      easing: Easing.inOut(Easing.ease),
    })
    x.set(
      withSequence(
        ...legs.map(({ stop, ms }) => withTiming(stop.x, timing(ms))),
      ),
    )
    y.set(
      withSequence(
        ...legs.map(({ stop, ms }) => withTiming(stop.y, timing(ms))),
      ),
    )
    o.set(
      withSequence(
        ...legs.map(({ stop, ms }) => withTiming(stop.o, timing(ms))),
      ),
    )
    // The wings flap against the body and the whole butterfly bobs.
    flap.set(
      withRepeat(
        withTiming(0.28, { duration: 170, easing: Easing.inOut(Easing.ease) }),
        -1,
        true,
      ),
    )
    bob.set(
      withRepeat(
        withTiming(-10, { duration: 380, easing: Easing.inOut(Easing.ease) }),
        -1,
        true,
      ),
    )
    return () => {
      ;[x, y, o, flap, bob].forEach((value) => cancelAnimation(value))
    }
  }, [reduced, x, y, o, flap, bob])
  const path = useAnimatedStyle(() => ({
    opacity: o.value,
    transform: [{ translateX: x.value * size }, { translateY: y.value * size }],
  }))
  const body = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value * (size / 96) }],
  }))
  const wing = useAnimatedStyle(() => ({ transform: [{ scaleX: flap.value }] }))
  const wings = useMemo(
    () =>
      [-1, 1].map((side) => (
        <Animated.View
          key={side}
          style={[styles.prop, { width: size, height: size }, wing]}
        >
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 512 512"
            style={styles.visible}
          >
            <G {...STROKE} strokeWidth="5">
              <Ellipse
                cx={256 + side * 44}
                cy="232"
                rx="46"
                ry="36"
                transform={`rotate(${side * 24} ${256 + side * 44} 232)`}
                fill={C.amber}
              />
              <Ellipse
                cx={256 + side * 34}
                cy="274"
                rx="30"
                ry="24"
                transform={`rotate(${-side * 18} ${256 + side * 34} 274)`}
                fill={C.cheek}
              />
            </G>
          </Svg>
        </Animated.View>
      )),
    [size, wing],
  )
  return (
    <Animated.View
      style={[styles.prop, { width: size, height: size, opacity: 0 }, path]}
    >
      {/* Bigger than drawn: at the dock size she must read as a butterfly. */}
      <Animated.View
        style={[
          styles.prop,
          { width: size, height: size, transform: [{ scale: 1.3 }] },
        ]}
      >
        <Animated.View
          style={[styles.prop, { width: size, height: size }, body]}
        >
          {wings}
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 512 512"
            style={styles.visible}
          >
            <G {...STROKE} strokeWidth="5">
              <Ellipse cx="256" cy="256" rx="9" ry="34" fill={C.ink} />
              <Path
                d="M252 224 Q240 196 226 190 M260 224 Q272 196 286 190"
                fill="none"
                strokeWidth="4"
              />
            </G>
          </Svg>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  )
}

export function MamProp({
  id,
  phase,
  layer,
  size,
  side = 'right',
  reduced,
  onGone,
}: Readonly<{
  id: MamPropId
  phase: MamPropPhase
  layer: MamPropLayer
  size: number
  /** The cheer sign's side: right of the dock when there is room, else above her head. */
  side?: MamSignSide | undefined
  reduced: boolean
  onGone: (id: MamPropId) => void
}>) {
  // The mobile dock is always the compact one (72–76 px).
  const compact = true
  // A prop with two layers is retired once, by the first one.
  const retire = mamPropLayers(id)[0] === layer
  const motion = useEnterExit(
    id,
    phase,
    reduced,
    retire && id !== 'butterfly',
    onGone,
  )
  const sway = useSwing(
    id === 'parachute' && phase === 'in' && !reduced,
    -3.5,
    3.5,
    2800,
  )
  const wiggle = useSwing(
    id === 'cheerSign' && phase === 'in' && !reduced,
    -3,
    3,
    520,
    380,
    2,
  )
  const origin =
    id === 'cheerSign'
      ? `${(signOrigin(side, compact).x / 5.12).toFixed(1)}% ${(signOrigin(side, compact).y / 5.12).toFixed(1)}%`
      : ORIGIN[id]
  const outer = useAnimatedStyle(() => ({
    opacity: motion.op.value,
    transform: [
      { translateY: motion.ty.value * size },
      { rotate: `${motion.rot.value}deg` },
      { scaleX: motion.sx.value },
      { scaleY: motion.sy.value },
    ],
  }))
  const inner = useAnimatedStyle(() => ({
    transform: [
      {
        rotate: `${id === 'parachute' ? sway.value : id === 'cheerSign' ? wiggle.value : 0}deg`,
      },
    ],
  }))
  const gone = useMemo(() => () => onGone(id), [id, onGone])
  if (id === 'butterfly')
    return (
      <Butterfly size={size} phase={phase} reduced={reduced} onGone={gone} />
    )
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.prop,
        { width: size, height: size },
        origin ? { transformOrigin: origin } : null,
        outer,
      ]}
    >
      <Animated.View
        style={[
          styles.prop,
          { width: size, height: size },
          origin ? { transformOrigin: origin } : null,
          inner,
        ]}
      >
        <Svg
          width={size}
          height={size}
          viewBox="0 0 512 512"
          style={styles.visible}
        >
          {id === 'parachute' ? <Parachute /> : null}
          {id === 'plantPot' ? (
            layer === 'back' ? (
              <PotBack />
            ) : (
              <PotFront />
            )
          ) : null}
          {id === 'cheerSign' ? (
            <CheerSign compact={compact} side={side} />
          ) : null}
          {id === 'umbrella' ? <Umbrella /> : null}
        </Svg>
        {id === 'umbrella' && phase === 'in' && !reduced
          ? DROPS.map((x, i) => (
              <Drop key={x} x={x} index={i} scale={size / 512} />
            ))
          : null}
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  prop: { position: 'absolute', top: 0, left: 0, overflow: 'visible' },
  visible: { overflow: 'visible' },
})
