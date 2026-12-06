import { useCallback, useEffect, useRef, useState } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import type * as RiveNative from '@rive-app/react-native'
import {
  isMamOneShot,
  MAM_ASSET,
  type MamLoopingBehavior,
} from './core/mam-contract'
import { createMamControls, type MamControls } from './core/mam-controls'
import type { MamGazeSource } from './core/mam-gaze'
import { assertMamViewModel, createRivePort } from './rive-port'
import { useReactiveReducedMotion } from './use-reduced-motion'
import type { MamOneShotCommand } from './use-mam-shot'

export type { MamOneShotCommand }
export type MamRenderStatus = 'loading' | 'ready' | 'fallback'
/** `error` is a load error, a contract mismatch or a missing native module: Mầm herself is broken. */
export type MamFallbackReason = 'error'

export interface MamCharacterProps {
  size: number
  behavior?: MamLoopingBehavior
  /** Gaze at an active anchor; while it is not 0 it wins over `gaze`. */
  attention?: number
  gaze?: MamGazeSource | undefined
  visible?: boolean
  /** The user's Mầm motion preference; the system setting forces it on. */
  reducedMotion?: boolean
  oneShot?: MamOneShotCommand | null
  onStatusChange?: (status: MamRenderStatus) => void
  onFallback?: (reason: MamFallbackReason) => void
}

// The placeholder while the rig loads and the pose that stays when it cannot (the dizzy notice then explains).
const placeholder = require('../../assets/mam/mam-idle.png')
// Metro serves the .riv through `assetExts` (metro.config.js); there is no module type for it.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const riveAsset = require('../../assets/mam/mam-v11.riv')

type RiveModule = typeof RiveNative
// The native module is absent in Expo Go and on a build older than this one: the character then falls back.
function loadRive(): RiveModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@rive-app/react-native') as RiveModule
  } catch {
    return null
  }
}
const rive = loadRive()
const FADE_MS = 200
// The rig is drawn this much larger than its box and shrunk back by a transform: a raster view scaled UP (the airplane's
// 1.3x seat, an expressive look's 1.15x) is a stretched bitmap, blurred; scaled down from here it stays crisp.
const OVERSAMPLE = 1.5

/**
 * Decorative Mầm renderer (Rive, Nitro runtime, data-bound view model). The host supplies every word the user needs,
 * so the character is hidden from assistive technology. Any load or runtime failure keeps the static pose and never
 * blocks the screen.
 */
export function MamCharacter(props: Readonly<MamCharacterProps>) {
  return rive ? (
    <RiveCharacter rive={rive} {...props} />
  ) : (
    <Failed {...props} reason="missing" />
  )
}

function Failed({
  size,
  visible = true,
  onStatusChange,
  onFallback,
}: Readonly<MamCharacterProps & { reason: string }>) {
  useEffect(() => {
    onStatusChange?.('fallback')
    onFallback?.('error')
  }, [onStatusChange, onFallback])
  return <Pose size={size} show={visible} />
}

function Pose({ size, show }: Readonly<{ size: number; show: boolean }>) {
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      {show ? (
        <Image
          source={placeholder}
          accessible={false}
          style={styles.fill}
          resizeMode="contain"
        />
      ) : null}
    </View>
  )
}

function RiveCharacter({
  rive: { RiveView, useRiveFile, useViewModelInstance, Fit, Alignment },
  size,
  behavior = 'idle',
  attention = 0,
  gaze,
  visible = true,
  reducedMotion = false,
  oneShot = null,
  onStatusChange,
  onFallback,
}: Readonly<MamCharacterProps & { rive: RiveModule }>) {
  const controlsRef = useRef<MamControls | null>(null)
  const firedKeyRef = useRef<MamOneShotCommand['key'] | null>(null)
  const appliedBehaviorRef = useRef<MamLoopingBehavior | null>(null)
  // A replay waiting for the asset to leave the one-shot it was cut from.
  const replayRef = useRef<number | null>(null)
  const cancelReplay = useCallback(() => {
    if (replayRef.current !== null) cancelAnimationFrame(replayRef.current)
    replayRef.current = null
  }, [])
  const [loadStatus, setStatus] = useState<MamRenderStatus>('loading')
  const [poseGone, setPoseGone] = useState(false)
  const systemReduced = useReactiveReducedMotion()
  const reduced = reducedMotion || systemReduced

  const { riveFile, error: fileError } = useRiveFile(riveAsset)
  const { instance, error: instanceError } = useViewModelInstance(riveFile, {
    artboardName: MAM_ASSET.artboard,
    async: true,
  })
  const loadFailed =
    fileError !== null ||
    riveFile === null ||
    instanceError !== null ||
    instance === null

  // A load error is a fallback at once (derived, so no effect sets it).
  const status: MamRenderStatus = loadFailed ? 'fallback' : loadStatus
  const statusListener = useRef(onStatusChange)
  useEffect(() => {
    statusListener.current = onStatusChange
  }, [onStatusChange])
  useEffect(() => {
    statusListener.current?.(status)
  }, [status])

  const fallbackListener = useRef(onFallback)
  useEffect(() => {
    fallbackListener.current = onFallback
  }, [onFallback])
  useEffect(() => {
    if (status === 'fallback') fallbackListener.current?.('error')
  }, [status])

  const desiredBehavior = useRef(behavior)
  useEffect(() => {
    desiredBehavior.current = behavior
  }, [behavior])

  // A load error, a contract mismatch or a lost view: permanent for this mount.
  const failedRef = useRef(false)
  const fail = useCallback(() => {
    failedRef.current = true
    controlsRef.current = null
    setStatus('fallback')
  }, [])
  useEffect(() => {
    if (!instance || loadFailed || failedRef.current) return
    let cancelled = false
    let unsubscribe: (() => void) | null = null
    let dispose: (() => void) | null = null
    void assertMamViewModel(instance)
      .then(() => {
        if (cancelled || failedRef.current) return
        const rig = createRivePort(instance)
        dispose = rig.dispose
        const controls = createMamControls(rig.port)
        // The asset writes `idle` when a one-shot ends or is interrupted;
        // put the host's looping state back once no one-shot is running.
        unsubscribe = controls.onBehaviorChange(() => {
          const current = controls.read().behavior
          if (!isMamOneShot(current) && current !== desiredBehavior.current)
            controls.setBehavior(desiredBehavior.current)
        })
        controlsRef.current = controls
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) fail()
      })
    return () => {
      cancelled = true
      unsubscribe?.()
      dispose?.()
      controlsRef.current = null
    }
  }, [instance, loadFailed, fail])

  // Gates first: hidden and reduced motion also stop a running one-shot in the asset.
  useEffect(() => {
    const controls = controlsRef.current
    if (status !== 'ready' || !controls) return
    controls.setVisible(visible)
    controls.setReducedMotion(reduced)
    controls.setAttention(attention)
  }, [status, visible, reduced, attention, gaze])

  // The touch's gaze, only while no anchor owns it and the host offers one.
  useEffect(() => {
    const controls = controlsRef.current
    if (status !== 'ready' || !controls || !gaze || attention !== 0) return
    const apply = () => controls.setAttention(gaze.get())
    apply()
    return gaze.subscribe(apply)
  }, [status, gaze, attention])

  // A new looping state outranks a running one-shot (ADR arbitration); an
  // unchanged one leaves the one-shot alone.
  useEffect(() => {
    const controls = controlsRef.current
    if (status !== 'ready' || !controls) return
    if (appliedBehaviorRef.current === behavior) return
    const interrupting =
      appliedBehaviorRef.current !== null &&
      isMamOneShot(controls.read().behavior)
    appliedBehaviorRef.current = behavior
    if (interrupting) controls.returnToDock()
    controls.setBehavior(behavior)
  }, [status, behavior])

  useEffect(() => {
    const controls = controlsRef.current
    if (status !== 'ready' || !controls) return
    // The host withdrew the command (mute, route change): cut a running one-shot short.
    if (!oneShot) {
      cancelReplay()
      if (isMamOneShot(controls.read().behavior)) controls.returnToDock()
      return
    }
    if (firedKeyRef.current === oneShot.key) return
    firedKeyRef.current = oneShot.key
    cancelReplay()
    // A running one-shot has no route to another one: cut it, then start the
    // new one two frames later, once the asset is back on its dock state.
    if (!isMamOneShot(controls.read().behavior)) {
      controls.playOnce(oneShot.kind)
      return
    }
    controls.returnToDock()
    replayRef.current = requestAnimationFrame(() => {
      replayRef.current = requestAnimationFrame(() => {
        replayRef.current = null
        controls.playOnce(oneShot.kind)
      })
    })
  }, [status, oneShot, cancelReplay])
  useEffect(() => cancelReplay, [cancelReplay])

  // The rig fades in over the pose, which leaves once the fade has ended, so it never blinks.
  const fade = useSharedValue(0)
  const ready = status === 'ready'
  useEffect(() => {
    if (!ready) return
    fade.set(withTiming(1, { duration: reduced ? 0 : FADE_MS }))
    const timer = setTimeout(() => setPoseGone(true), reduced ? 0 : FADE_MS)
    return () => clearTimeout(timer)
  }, [ready, reduced, fade])
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }))

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      pointerEvents="none"
      style={{ width: size, height: size }}
      testID="mam-character"
    >
      {visible && !poseGone ? (
        <Image
          source={placeholder}
          accessible={false}
          style={styles.fill}
          resizeMode="contain"
        />
      ) : null}
      {!loadFailed && riveFile && instance && status !== 'fallback' ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: size * OVERSAMPLE,
            height: size * OVERSAMPLE,
            left: (-size * (OVERSAMPLE - 1)) / 2,
            top: (-size * (OVERSAMPLE - 1)) / 2,
            transform: [{ scale: 1 / OVERSAMPLE }],
          }}
        >
          <Animated.View style={[styles.fill, fadeStyle]}>
            <RiveView
              file={riveFile}
              artboardName={MAM_ASSET.artboard}
              stateMachineName={MAM_ASSET.stateMachine}
              dataBind={instance}
              autoPlay
              fit={Fit.Contain}
              alignment={Alignment.Center}
              style={styles.fill}
              onError={fail}
            />
          </Animated.View>
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
})
