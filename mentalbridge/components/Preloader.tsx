'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { landingCopyVi, type LandingCopy } from '@/components/landing-copy/vi'
import { lockBodyScroll } from '@/lib/dom/body-scroll-lock'

type BreathingIntroProps = {
  onFinish: () => void
  copy?: LandingCopy['preloader']
}

/** Full-screen breathing pause. The parent decides what happens after it closes. */
function BreathingIntro({
  onFinish,
  copy = landingCopyVi.preloader,
}: BreathingIntroProps) {
  const [phase, setPhase] = useState<'inhale' | 'exhale'>('inhale')
  const [cueName, setCueName] = useState<'first' | 'second'>('first')
  const [leaving, setLeaving] = useState(false)
  const finishedRef = useRef(false)
  const leaveTimerRef = useRef<number | null>(null)
  const reducedMotionRef = useRef(false)

  const finish = useCallback(() => {
    if (finishedRef.current) return
    finishedRef.current = true
    if (reducedMotionRef.current) {
      onFinish()
      return
    }
    setLeaving(true)
    // Keep the exit brisk: the intro should feel like a welcome, not a gate.
    leaveTimerRef.current = window.setTimeout(onFinish, 420)
  }, [onFinish])

  useEffect(() => {
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches
    reducedMotionRef.current = reducedMotion
    const releaseScrollLock = lockBodyScroll()

    // A short two-phase cue gives the user the idea without making them wait.
    const phaseTimer = reducedMotion
      ? undefined
      : window.setInterval(() => {
          setPhase((current) => (current === 'inhale' ? 'exhale' : 'inhale'))
        }, 1800)
    const cueTimer = reducedMotion
      ? undefined
      : window.setTimeout(() => setCueName('second'), 1700)

    // Finish in under four seconds; Skip remains available immediately.
    const finishTimer = window.setTimeout(finish, reducedMotion ? 100 : 3600)

    return () => {
      if (phaseTimer) window.clearInterval(phaseTimer)
      if (cueTimer) window.clearTimeout(cueTimer)
      window.clearTimeout(finishTimer)
      if (leaveTimerRef.current !== null)
        window.clearTimeout(leaveTimerRef.current)
      releaseScrollLock()
    }
  }, [finish])

  const cue = copy[cueName]

  return (
    <div
      className={`breathing-intro${leaving ? ' breathing-intro--leaving' : ''}`}
      data-lenis-prevent=""
      role="dialog"
      aria-modal="true"
      aria-label={copy.label}
    >
      <div className="breathing-intro__stars" aria-hidden="true" />
      <button className="breathing-intro__skip" type="button" onClick={finish}>
        {copy.skip}
      </button>

      <div className="breathing-intro__content">
        <div className="breathing-intro__orb" aria-hidden="true">
          <span className="breathing-intro__halo" />
          <span className="breathing-intro__ring breathing-intro__ring--outer" />
          <span className="breathing-intro__ring breathing-intro__ring--inner" />
          <span className="breathing-intro__wave">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        </div>

        <p className="breathing-intro__kicker" key={`kicker-${cue.kicker}`}>
          {cue.kicker}
        </p>
        <p className="breathing-intro__label" key={`label-${cue.label}`}>
          {cue.label}
        </p>
        <div
          className="breathing-intro__phase"
          aria-live="polite"
          aria-atomic="true"
        >
          <span key={cue[phase]}>
            <strong>{cue[phase]}</strong>
          </span>
        </div>
        <p
          className="breathing-intro__question"
          key={`question-${cue.question}`}
        >
          {cue.question}
        </p>
      </div>
    </div>
  )
}

/** Shows the intro again whenever the home page is loaded. */
export default function Preloader({
  copy,
}: Readonly<{ copy?: LandingCopy['preloader'] }>) {
  const [visible, setVisible] = useState(true)
  const finishFrameRef = useRef<number | null>(null)

  const handleFinish = useCallback(() => {
    setVisible(false)
    finishFrameRef.current = window.requestAnimationFrame(() => {
      finishFrameRef.current = null
      window.dispatchEvent(new Event('mentalbridge:preloader-finished'))
    })
  }, [])

  useEffect(
    () => () => {
      if (finishFrameRef.current !== null) {
        window.cancelAnimationFrame(finishFrameRef.current)
      }
    },
    [],
  )

  return visible ? <BreathingIntro onFinish={handleFinish} copy={copy} /> : null
}
