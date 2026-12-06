// Ported from mentalbridge/features/mam/use-mam-stage.ts; keep in sync.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Linking } from 'react-native'

import type { MamLoopingBehavior } from './core/mam-contract'
import {
  createMamOrchestrator,
  isMamIntent,
  type MamIntent,
  type MamCurrent,
  type MamPlayContext,
  type MamPlayOptions,
  type MamStageHost,
} from './core/mam-orchestrator'
import { buildPartyPlan, PARTY_MS, partyFrame } from './core/mam-party'
import {
  DANCE_MS,
  danceMotion,
  PARACHUTE_MS,
  parachuteDescent,
  SPIN_MS,
  spinHop,
} from './core/mam-scenes'
import type { MamTravel, MamTravelFrame } from './core/mam-travel'
import { MAM_VARIATIONS } from './core/mam-variations'
import { buildFlightPlan } from './core/mam-welcome-flight'
import type { MamPropId, MamPropPhase, MamSignSide } from './MamProps'
import { playPartySound, type PartySound } from './mam-party-sound'
import { useMamShot } from './use-mam-shot'

export interface MamStageProp {
  id: MamPropId
  phase: MamPropPhase
  /** The cheer sign's side, decided when it appears: right of the dock when it fits, else above her head. */
  side?: MamSignSide
}

/** Room the sign needs to the right of her left edge, as a multiple of the dock size (the board and its margin). */
const SIGN_ROOM = 1.95

/**
 * The React side of the orchestrator (MB-896): what a running variation asks of the character (a one-shot, a
 * loop, concealment, a gaze) and of the dock (props, a travel scene) lands in state the host renders. The stage
 * has its own one-shot channel, so the host's older gates on pokes and drowsing never judge its commands.
 */
export function useMamStage({
  travel,
  frame,
  playLocal,
  getContext,
}: Readonly<{
  travel: MamTravel
  frame: MamTravelFrame
  /** The host's own one-shot channel (the airplane's closing wave goes there, as before). */
  playLocal: (kind: 'wave') => void
  getContext: () => MamPlayContext
}>) {
  const shot = useMamShot('stage')
  const [loop, setLoop] = useState<MamLoopingBehavior | null>(null)
  const [props, setProps] = useState<readonly MamStageProp[]>([])
  const [concealed, setConcealed] = useState(false)
  const [gaze, setGaze] = useState<number | null>(null)
  const [current, setCurrent] = useState<MamCurrent | null>(null)
  const [lastVariation, setLastVariation] = useState('')
  /** While the party runs: its start (`performance.now()`), the clock the confetti layer plays on. */
  const [party, setParty] = useState<Readonly<{ startedAt: number }> | null>(
    null,
  )
  const latest = useRef({ travel, frame, playLocal, getContext, shot })
  useEffect(() => {
    latest.current = { travel, frame, playLocal, getContext, shot }
  })

  // The host callbacks read `latest` only when a variation runs (effects and timers), never while rendering.
  // eslint-disable-next-line react-hooks/refs
  const [orchestrator] = useState(() => {
    const host: MamStageHost = {
      oneShot: (kind) =>
        kind ? latest.current.shot.play(kind) : latest.current.shot.cancel(),
      loop: setLoop,
      prop: (id, show) => {
        // Read when the prop appears (an event, never while rendering).
        const { frame: dock } = latest.current
        const side: MamSignSide =
          dock.origin().left + dock.size * SIGN_ROOM + 8 > dock.width()
            ? 'above'
            : 'right'
        setProps((list) =>
          show
            ? [...list.filter((p) => p.id !== id), { id, phase: 'in', side }]
            : list.map((p) => (p.id === id ? { ...p, phase: 'out' } : p)),
        )
      },
      conceal: setConcealed,
      gaze: setGaze,
      async scene(id) {
        const { travel: t, frame: dock, playLocal: wave } = latest.current
        const rect = dock.origin()
        const box = dock.size
        if (id === 'sleep') {
          await t.sleep()
          return true
        }
        // The hops of dance and spin are a pixel at the dock size; the host adds the travel (px scale: size over 96).
        if (id === 'dance')
          return t.scene(DANCE_MS, (ms) => danceMotion(ms, box / 96), 'hop')
        if (id === 'spin')
          return t.scene(SPIN_MS, (ms) => spinHop(ms, box / 96), 'hop')
        if (id === 'party') {
          const plan = buildPartyPlan({
            vw: dock.width(),
            vh: dock.height(),
            dock: rect,
            size: box,
          })
          setParty({ startedAt: performance.now() })
          const sound: { current: PartySound | null } = { current: null }
          let over = false
          // No sound on this device is no reason to stop the party.
          void playPartySound().then((started) => {
            if (over) started?.stop()
            else sound.current = started
          })
          try {
            return await t.scene(PARTY_MS, (ms) => partyFrame(plan, ms))
          } finally {
            // Home, or cut short: the confetti fades and the sound fades with it.
            over = true
            sound.current?.stop()
            setParty(null)
          }
        }
        if (id === 'parachute')
          return t.scene(PARACHUTE_MS, (ms) =>
            parachuteDescent(ms, rect.top + box * 1.9),
          )
        const finished = await t.welcome(
          buildFlightPlan({
            vw: dock.width(),
            vh: dock.height(),
            dockRect: rect,
            size: box,
          }),
        )
        if (finished) wave('wave')
        return finished
      },
      settle() {
        setLoop(null)
        setConcealed(false)
        setGaze(null)
        setProps((list) =>
          list.some((p) => p.phase === 'in')
            ? list.map((p) => ({ ...p, phase: 'out' }))
            : list,
        )
      },
      clear() {
        latest.current.shot.cancel()
        // Only a scene's own motion is snapped; a drag belongs to someone else.
        const mode = latest.current.travel.mode()
        if (mode === 'welcome' || mode === 'scene' || mode === 'hop')
          latest.current.travel.snap()
        setLoop(null)
        setConcealed(false)
        setGaze(null)
        setProps([])
      },
    }
    return createMamOrchestrator({
      catalogue: MAM_VARIATIONS,
      host,
      context: () => latest.current.getContext(),
      onChange: (next) => {
        setCurrent(next)
        if (next) setLastVariation(next.variation)
      },
    })
  })

  // The gates are read at every play, and re-read after every render so a lost one cancels what it no longer allows.
  useEffect(() => {
    orchestrator.refresh()
  })
  useEffect(() => () => void orchestrator.cancel('unmount'), [orchestrator])

  const removeProp = useCallback(
    (id: MamPropId) => setProps((list) => list.filter((p) => p.id !== id)),
    [],
  )

  return {
    orchestrator,
    /** The stage's one-shot, for the character. */
    shot: shot.shot,
    loop,
    props,
    removeProp,
    concealed,
    gaze,
    current,
    lastVariation,
    party,
  }
}

/**
 * Dev builds only (web `?mamIntent=` / `?mamVariation=`): a deep link `mentalbridge://?mamVariation=<id>` (and
 * optionally `&mamIntent=<INTENT>`; the variation's own intent otherwise) plays that look once, for QA and captures:
 * `adb shell am start -a android.intent.action.VIEW -d "mentalbridge://?mamVariation=parachute"`. Every gate still applies.
 */
export function useMamDevIntent(
  play: (intent: MamIntent, options: MamPlayOptions) => unknown,
) {
  const latest = useRef(play)
  useEffect(() => {
    latest.current = play
  })
  useEffect(() => {
    if (!__DEV__) return
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const param = (name: string) =>
        new RegExp(String.raw`[?&]${name}=([\w-]+)`).exec(url)?.[1] ?? null
      const variation = param('mamVariation')
      const named = param('mamIntent')?.toUpperCase() ?? null
      const intent =
        named ?? MAM_VARIATIONS.find((v) => v.id === variation)?.intent ?? null
      if (isMamIntent(intent))
        latest.current(intent, {
          source: 'dev',
          ...(variation ? { variation } : {}),
        })
    })
    return () => subscription.remove()
  }, [])
}
