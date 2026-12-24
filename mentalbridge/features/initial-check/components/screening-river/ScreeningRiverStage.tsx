'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import {
  MamCharacter,
  type MamOneShotCommand,
} from '@/features/mam/MamCharacter'
import { MAM_ONE_SHOT_MS, type MamOneShot } from '@/features/mam/mam-contract'

import { RiverMap, createRiver } from './RiverMap'
import type { RiverPart } from './river-map'
import {
  DROWSY_MS,
  IDLE_FIRST_MS,
  IDLE_REPEAT_MS,
  riverMamBehavior,
  riverMamOneShot,
  type RiverMamEvent,
} from './river-mam-cues'
import { useRiverMotion, type RiverEvent } from './useRiverMotion'

import './screening-river.css'

export interface ScreeningRiverStageProps {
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
  /** The reduced-motion preference or Mầm's own motion switch: the boat snaps and no animal moves. */
  reducedMotion: boolean
  /** GAD-7 is being sent: the boat sails into the harbor. */
  finishing: boolean
  /** Resumed at GAD-7 after a reload: reach 1 is done and the boat starts at the reach 2 dock. */
  startAtDock: boolean
  /** Mầm has crossed the bridge and reached the first GAD-7 station. */
  onCrossed: () => void
  /** One questionnaire on its own: the map shows only that reach and its stations. */
  part?: RiverPart
}

const MAM_SIZE = 96
// How far her feet sit below the anchor point, in px at full size.
const FOOT_DROP = 4

// Said once each, in this order of arrival; never while calm. The crossing line is its own.
const CHEERS: Record<number, string> = {
  3: 'Cứ từ từ nhé, mình ở đây',
  12: 'Cố lên, còn 4 câu nữa thôi',
  15: 'Câu cuối rồi, sắp xong rồi!',
}
const CROSS_CHEER = 'Xong phần 1 rồi! Qua cầu nào'
const BUBBLE_MS = 3000

const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v))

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
  stepIndex,
  answered,
  calm,
  submitting,
  submitFailed,
  pickTick,
  mamVisible,
  reducedMotion,
  finishing,
  startAtDock,
  onCrossed,
  part,
}: ScreeningRiverStageProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const mamRef = useRef<HTMLDivElement>(null)
  const bubbleRef = useRef<HTMLDivElement>(null)
  const [river] = useState(createRiver)
  const oneShot = useRiverMam({ calm, submitting, stepIndex, pickTick })
  const [bubble, setBubble] = useState<{ text: string; show: boolean }>({
    text: '',
    show: false,
  })
  const said = useRef(new Set<string>())
  const bubbleTimer = useRef<number | null>(null)
  const calmRef = useRef(calm)
  const crossedRef = useRef(onCrossed)
  useEffect(() => {
    calmRef.current = calm
    crossedRef.current = onCrossed
  })

  const say = useCallback((line: string) => {
    if (calmRef.current || said.current.has(line)) return
    said.current.add(line)
    setBubble({ text: line, show: true })
    if (bubbleTimer.current !== null) window.clearTimeout(bubbleTimer.current)
    bubbleTimer.current = window.setTimeout(
      () => setBubble((b) => ({ ...b, show: false })),
      BUBBLE_MS,
    )
  }, [])
  useEffect(
    () => () => {
      if (bubbleTimer.current !== null) window.clearTimeout(bubbleTimer.current)
    },
    [],
  )

  // Written straight to the elements: the boat moves every frame and React must not render for it.
  const onBoat = useCallback(
    (x: number, y: number, tilt: number, zoom: number) => {
      const el = mamRef.current
      if (!el) return
      const k = clamp(zoom * 0.72, 0.4, 0.92)
      el.style.transform = `translate3d(${(x - MAM_SIZE / 2).toFixed(1)}px, ${(y - MAM_SIZE * 0.9 + FOOT_DROP * k).toFixed(1)}px, 0) rotate(${tilt.toFixed(3)}rad) scale(${k.toFixed(3)})`
      el.dataset.placed = 'true'
      const tip = bubbleRef.current
      const stage = stageRef.current
      if (tip && stage) {
        const w = tip.offsetWidth
        const left = clamp(x - w / 2, 8, Math.max(8, stage.clientWidth - w - 8))
        tip.style.transform = `translate3d(${left.toFixed(1)}px, ${Math.max(8, y - MAM_SIZE * k - 18).toFixed(1)}px, 0)`
        tip.style.setProperty(
          '--tail',
          `${clamp(x - left, 14, w - 14).toFixed(1)}px`,
        )
      }
    },
    [],
  )

  const onEvent = useCallback(
    (event: RiverEvent) => {
      if (event.type === 'walk') {
        if (event.forward) say(CROSS_CHEER)
        return
      }
      if (event.crossed) crossedRef.current()
      if (typeof event.target === 'number' && CHEERS[event.target])
        say(CHEERS[event.target])
    },
    [say],
  )

  useRiverMotion({
    refs: river.refs,
    stepIndex,
    finishing,
    reducedMotion,
    startAtDock,
    sparkles: !calm,
    onBoat,
    onEvent,
  })

  const behavior = riverMamBehavior({ calm, submitting, submitFailed })

  return (
    <div
      ref={stageRef}
      className="sr-stage"
      data-motion={reducedMotion ? 'off' : 'on'}
      data-part={part}
      aria-hidden="true"
    >
      <RiverMap
        stepIndex={stepIndex}
        answered={answered}
        bind={river.bind}
        part={part}
      />
      <div
        ref={mamRef}
        className="sr-mam"
        style={{ width: MAM_SIZE, height: MAM_SIZE }}
      >
        <MamCharacter
          size={MAM_SIZE}
          behavior={behavior}
          oneShot={oneShot}
          reducedMotion={reducedMotion}
          visible={mamVisible}
        />
      </div>
      <div
        ref={bubbleRef}
        className="sr-bubble"
        data-show={bubble.show && !calm}
      >
        {bubble.text}
      </div>
    </div>
  )
}
