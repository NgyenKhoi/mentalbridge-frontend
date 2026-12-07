'use client'

import { animate, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'

import styles from './StressSession.module.css'

const EASE = [0.16, 1, 0.3, 1] as const
const comma = (value: number, digits: 0 | 1) =>
  value.toFixed(digits).replace('.', ',')

/**
 * Two figures as they settle in: the first appears, the arrow draws, the second counts to its value. `still` (or
 * reduced motion) shows the end value at once.
 */
export function Figures({
  before,
  after,
  label,
  still: hold,
  digits = 0,
  size = 'lead',
}: Readonly<{
  before: number
  after: number
  label: string
  /** Show the end value at once. */
  still: boolean
  digits?: 0 | 1
  /** 'support' for a second pair of figures under a lead pair on the same screen. */
  size?: 'lead' | 'support'
}>) {
  const reduced = useReducedMotion() ?? false
  const still = hold || reduced
  const [shown, setShown] = useState(still ? after : before)
  useEffect(() => {
    if (still || before === after) return
    const scale = digits === 1 ? 10 : 1
    const controls = animate(before, after, {
      duration: 0.48,
      delay: 0.32,
      ease: EASE,
      onUpdate: (value) => setShown(Math.round(value * scale) / scale),
      onComplete: () => setShown(after),
    })
    return () => controls.stop()
  }, [before, after, still, digits])
  const value = still ? after : shown
  return (
    <>
      <div
        className={styles.figures}
        data-motion={still ? 'off' : 'on'}
        data-size={size}
        aria-hidden="true"
        data-testid="stress-figures"
      >
        <span className={styles.before}>{comma(before, digits)}</span>{' '}
        <span className={styles.arrow}>→</span>{' '}
        <span>{comma(value, digits)}</span>
      </div>
      <p className={styles.figureLabel}>
        {label}
        <span className={styles.srOnly}>
          : {comma(before, digits)} rồi {comma(after, digits)}
        </span>
      </p>
    </>
  )
}
