'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { MicOff } from 'lucide-react'
import {
  MamCharacter,
  type MamOneShotCommand,
} from '@/features/mam/MamCharacter'
import type { MamLoopingBehavior } from '@/features/mam/mam-contract'
import { useMamPreferences } from '@/features/mam/mam-preferences'
import { useReactiveReducedMotion } from '@/lib/animations/use-reduced-motion'
import type { Expression } from './media'
import {
  HUG_MS,
  PHRASE_GAP_MS,
  VOICED,
  phraseGesture,
  phrasePose,
  smoothLevel,
} from './voice-mam-motion'
import styles from './Voice.module.css'

export type VoiceMamBehavior = 'idle' | 'listening' | 'thinking' | 'speaking'

// Same query as the compact rules in Voice.module.css: under 480 px wide or 760 px tall.
const COMPACT = '(max-width: 479.98px), (max-height: 759.98px)'
function subscribeCompact(onChange: () => void) {
  if (typeof window.matchMedia !== 'function') return () => undefined
  const query = window.matchMedia(COMPACT)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
const isCompact = () =>
  typeof window.matchMedia === 'function' && window.matchMedia(COMPACT).matches

/**
 * The AI voice call's face (MB-815). The stage has one fixed size per breakpoint, so nothing here
 * moves the layout. With a voice meter (UI fix v2) Mầm talks exactly while the voice is heard:
 * each phrase may change pose or add a nod, and a comfort reply opens with a short hug.
 */
export function VoiceMam({
  behavior,
  expression = 'neutral',
  level,
  dimmed,
  muted,
}: Readonly<{
  behavior: VoiceMamBehavior
  /** MB-820: decorative; only the Rive pose changes, never the stage state, halo or copy. */
  expression?: Expression
  /** The Agent's voice loudness, 0..1, read every frame. */
  level?: () => number
  dimmed: boolean
  muted: boolean
}>) {
  const { motionOff } = useMamPreferences()
  const reduced = useReactiveReducedMotion() || motionOff
  const compact = useSyncExternalStore(subscribeCompact, isCompact, () => false)
  const stageRef = useRef<HTMLDivElement>(null)
  const listening = Boolean(level) && !reduced
  // The meter drives the pose only once it has heard the voice: no Web Audio (or a silent
  // meter) keeps the state-driven pose.
  const [heard, setHeard] = useState(false)
  const metered = listening && heard
  const [voicing, setVoicing] = useState(false)
  // Phrases of the current reply, 1-based; a new user turn starts the count again.
  const [phrase, setPhrase] = useState(0)
  const [hugOver, setHugOver] = useState(false)
  const [turnOf, setTurnOf] = useState(behavior)
  if (behavior !== turnOf) {
    setTurnOf(behavior)
    if (behavior === 'listening' || behavior === 'thinking') {
      setPhrase(0)
      setHugOver(false)
    }
  }

  useEffect(() => {
    if (!listening || !level) return
    const stage = stageRef.current
    let frame = 0
    let smooth = 0
    let shown = -1
    let on = false
    let lastVoiced = -Infinity
    const tick = (now: number) => {
      const raw = level()
      smooth = smoothLevel(smooth, raw)
      if (Math.abs(smooth - shown) > 0.01) {
        shown = smooth
        stage?.style.setProperty('--voice-level', smooth.toFixed(3))
      }
      if (raw > VOICED) lastVoiced = now
      const next = now - lastVoiced < PHRASE_GAP_MS
      if (next !== on) {
        on = next
        setVoicing(next)
        if (next) {
          setHeard(true)
          setPhrase((count) => count + 1)
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      stage?.style.removeProperty('--voice-level')
    }
  }, [listening, level])

  const comfort = expression === 'comfort'
  const hugging = comfort && phrase === 1 && !hugOver
  useEffect(() => {
    if (!hugging) return
    const timer = window.setTimeout(() => setHugOver(true), HUG_MS)
    return () => window.clearTimeout(timer)
  }, [hugging])

  const talking = metered ? voicing : behavior === 'speaking'
  const pose: MamLoopingBehavior = talking
    ? metered
      ? phrasePose(phrase, expression, hugging)
      : comfort
        ? 'gentle'
        : 'speaking'
    : behavior === 'speaking'
      ? comfort
        ? 'gentle'
        : 'idle'
      : behavior
  const gesture = metered && voicing ? phraseGesture(phrase, expression) : null
  const oneShot: MamOneShotCommand | null = gesture
    ? { kind: gesture, key: `voice-${phrase}` }
    : null

  return (
    <div
      ref={stageRef}
      className={styles.stage}
      data-state={behavior}
      data-voicing={talking}
      data-mam-behavior={pose}
      data-dim={dimmed}
      data-reduced={reduced}
    >
      <div className={styles.halo} aria-hidden="true" />
      <div className={styles.ring} aria-hidden="true" />
      <div className={styles.mam} aria-hidden="true">
        <MamCharacter
          size={compact ? 116 : 164}
          behavior={pose}
          oneShot={oneShot}
          reducedMotion={reduced}
        />
      </div>
      {muted ? (
        <div className={styles.micBadge} aria-hidden="true">
          <MicOff />
        </div>
      ) : null}
    </div>
  )
}
