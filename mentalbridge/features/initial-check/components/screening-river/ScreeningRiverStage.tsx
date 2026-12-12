'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import {
  MamCharacter,
  type MamOneShotCommand,
} from '@/features/mam/MamCharacter'
import { MAM_ONE_SHOT_MS, type MamOneShot } from '@/features/mam/mam-contract'
import { useMamPreferences } from '@/features/mam/mam-preferences'
import { useReactiveReducedMotion } from '@/lib/animations/use-reduced-motion'

import { RiverScene } from './RiverScene'
import {
  DROWSY_MS,
  IDLE_FIRST_MS,
  IDLE_REPEAT_MS,
  riverMamBehavior,
  riverMamOneShot,
  type RiverMamEvent,
} from './river-mam-cues'

import './screening-river.css'

export interface ScreeningRiverStageProps {
  phase: 'PHQ9' | 'GAD7'
  /** 0-based inside the phase. */
  questionIndex: number
  totalInPhase: number
  /** 0..15 across both questionnaires. */
  stepIndex: number
  /** Stations whose question has any answer. */
  answered: readonly number[]
  /** PHQ-9 item 9 stands above "Không có gì": Mầm stays calm for the rest of the screening. */
  calm: boolean
  submitting: boolean
  submitFailed: boolean
  /** Counts every pick or change of an option; the value itself never reaches Mầm. */
  pickTick: number
  /** False while the crisis panel is open. */
  mamVisible: boolean
}

const MAM_SIZE_DESKTOP = 96
const MAM_SIZE_MOBILE = 72
// How far her feet sit below the deck point, in px; tune with the hull in RiverScene.
const FOOT_DROP = 12

function useNarrow() {
  const [narrow, setNarrow] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 640px)').matches,
  )
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(max-width: 640px)')
    const update = () => setNarrow(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return narrow
}

/** Turns user actions into Mầm one-shots (see river-mam-cues.ts for what is allowed). */
function useRiverMam({
  calm,
  submitting,
  stepIndex,
  pickTick,
}: Pick<
  ScreeningRiverStageProps,
  'calm' | 'submitting' | 'stepIndex' | 'pickTick'
>) {
  const [oneShot, setOneShot] = useState<MamOneShotCommand | null>(null)
  const keyRef = useRef(0)
  const calmRef = useRef(calm)
  const drowsyRef = useRef(false)
  const lastPickAt = useRef(0)
  const prevPick = useRef(pickTick)
  const prevStep = useRef(stepIndex)
  const wakeTimer = useRef<number | null>(null)

  const fire = useCallback((kind: MamOneShot) => {
    keyRef.current += 1
    setOneShot({ kind, key: `river-${keyRef.current}` })
  }, [])

  useEffect(() => {
    calmRef.current = calm
  }, [calm])

  // After drowsy, the next interaction wakes her first and then plays its own cue.
  const play = useCallback(
    (event: RiverMamEvent) => {
      const cue = riverMamOneShot(event, calmRef.current)
      if (drowsyRef.current && !calmRef.current) {
        drowsyRef.current = false
        fire('wake')
        wakeTimer.current = window.setTimeout(
          () => fire(cue),
          MAM_ONE_SHOT_MS.wake,
        )
      } else {
        fire(cue)
      }
    },
    [fire],
  )

  useEffect(() => {
    if (prevPick.current === pickTick) return
    prevPick.current = pickTick
    // One gesture reaches the label and the radio: count it once.
    const now = Date.now()
    if (now - lastPickAt.current < 80) return
    lastPickAt.current = now
    play({ type: 'pick' })
  }, [pickTick, play])

  useEffect(() => {
    if (prevStep.current === stepIndex) return
    const from = prevStep.current
    prevStep.current = stepIndex
    play({ type: 'sail', from, to: stepIndex })
  }, [stepIndex, play])

  // No interaction: a small idle gesture at 9 s and then every 12 s, drowsy at 45 s (never when calm).
  useEffect(() => {
    if (submitting) return
    const timers = [0, 1, 2].map((round) =>
      window.setTimeout(
        () => fire(riverMamOneShot({ type: 'idle', round }, calm)),
        IDLE_FIRST_MS + round * IDLE_REPEAT_MS,
      ),
    )
    if (!calm)
      timers.push(
        window.setTimeout(() => {
          drowsyRef.current = true
          fire('drowsy')
        }, DROWSY_MS),
      )
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [pickTick, stepIndex, calm, submitting, fire])

  useEffect(
    () => () => {
      if (wakeTimer.current !== null) window.clearTimeout(wakeTimer.current)
    },
    [],
  )

  return oneShot
}

export function ScreeningRiverStage({
  phase,
  questionIndex,
  totalInPhase,
  stepIndex,
  answered,
  calm,
  submitting,
  submitFailed,
  pickTick,
  mamVisible,
}: ScreeningRiverStageProps) {
  const { motionOff } = useMamPreferences()
  const reducedMotion = useReactiveReducedMotion() || motionOff
  const narrow = useNarrow()
  const size = narrow ? MAM_SIZE_MOBILE : MAM_SIZE_DESKTOP
  const sizeRef = useRef(size)
  const mamRef = useRef<HTMLDivElement>(null)
  const [sceneFailed, setSceneFailed] = useState(false)
  const oneShot = useRiverMam({ calm, submitting, stepIndex, pickTick })

  useEffect(() => {
    sizeRef.current = size
  }, [size])

  // Written straight to the element: the boat moves every frame and React must not render for it.
  const onBoat = useCallback(
    (x: number, y: number, tilt: number, zoom: number) => {
      const el = mamRef.current
      if (!el) return
      const s = sizeRef.current * Math.min(1, zoom + 0.05)
      el.style.transform = `translate3d(${(x - s / 2).toFixed(1)}px, ${(y - s + FOOT_DROP * zoom).toFixed(1)}px, 0) rotate(${tilt.toFixed(3)}rad)`
      el.dataset.placed = 'true'
    },
    [],
  )
  const onUnavailable = useCallback(() => setSceneFailed(true), [])

  const phaseNumber = phase === 'PHQ9' ? 1 : 2
  const label = phase === 'PHQ9' ? 'PHQ-9' : 'GAD-7'
  const behavior = riverMamBehavior({ calm, submitting, submitFailed })

  return (
    <div className="sr-stage" data-scene={sceneFailed ? 'plain' : 'canvas'}>
      <RiverScene
        stepIndex={stepIndex}
        answered={answered}
        reducedMotion={reducedMotion}
        onBoat={onBoat}
        onUnavailable={onUnavailable}
      />
      <div
        ref={mamRef}
        className="sr-mam"
        aria-hidden="true"
        style={{ width: size, height: size }}
      >
        <MamCharacter
          size={size}
          behavior={behavior}
          oneShot={oneShot}
          reducedMotion={reducedMotion}
          visible={mamVisible}
        />
      </div>
      <div className="sr-hud">
        <div className="sr-hud-pill">
          Bài {phaseNumber}/2 · {label} · Câu {questionIndex + 1} /{' '}
          {totalInPhase}
        </div>
        <div
          className="sr-progress"
          role="progressbar"
          aria-label="Tiến độ bài sàng lọc"
          aria-valuemin={1}
          aria-valuemax={totalInPhase}
          aria-valuenow={questionIndex + 1}
          aria-valuetext={`Câu ${questionIndex + 1} trên ${totalInPhase}`}
        >
          <i
            style={{
              transform: `scaleX(${(questionIndex + 1) / totalInPhase})`,
            }}
          />
        </div>
      </div>
    </div>
  )
}
