'use client'

import { motion, useIsPresent } from 'framer-motion'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

import styles from './MamConfetti.module.css'
import { PARTY_CONFETTI } from './mam-party'

const CONFETTI_SRC = '/mam/mam-confetti.json'

/**
 * The confetti of Mầm's party (owner's Confetti.lottie, baked to `public/mam/mam-confetti.json`): one full-page player
 * per `PARTY_CONFETTI` burst, started on the scene's clock (`startedAt`, a `performance.now()`), alternately mirrored.
 * The page stays bright under it (owner 2026-12-02). The light player and the file load only when a party starts; a
 * failed load leaves the party without confetti. Decorative: no pointer events, hidden from assistive technology.
 */
export function MamConfetti({ startedAt }: Readonly<{ startedAt: number }>) {
  const holderRef = useRef<HTMLDivElement>(null)
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const present = useIsPresent()
  const presentRef = useRef(present)
  // Ending (home, or cut short): no burst starts during the fade-out, also from a player or file that loads then.
  useEffect(() => {
    presentRef.current = present
    if (!present) timersRef.current.forEach(clearTimeout)
  }, [present])
  useEffect(() => {
    const holder = holderRef.current
    if (!holder) return
    let cancelled = false
    const timers: ReturnType<typeof setTimeout>[] = []
    timersRef.current = timers
    const players: { destroy: () => void }[] = []
    const live = () => !cancelled && presentRef.current
    void Promise.all([
      import('lottie-web/build/player/lottie_light'),
      fetch(CONFETTI_SRC).then((response) => {
        if (!response.ok) throw new Error(`confetti ${response.status}`)
        return response.json() as Promise<unknown>
      }),
    ])
      .then(([{ default: lottie }, animationData]) => {
        if (!live()) return
        for (const burst of PARTY_CONFETTI) {
          const container = document.createElement('div')
          container.className = styles.burst
          if (burst.flip) container.dataset.flip = 'true'
          holder.append(container)
          const player = lottie.loadAnimation({
            container,
            renderer: 'svg',
            loop: false,
            autoplay: false,
            animationData,
            rendererSettings: { preserveAspectRatio: 'xMidYMid slice' },
          })
          players.push(player)
          player.addEventListener('complete', () => {
            container.hidden = true
          })
          container.hidden = true
          timers.push(
            setTimeout(
              () => {
                if (!live()) return
                container.hidden = false
                player.goToAndPlay(0, true)
              },
              Math.max(0, burst.at - (performance.now() - startedAt)),
            ),
          )
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
      players.forEach((player) => player.destroy())
    }
  }, [startedAt])

  return createPortal(
    <motion.div
      ref={holderRef}
      className={styles.layer}
      aria-hidden="true"
      data-mam-confetti=""
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.3, ease: 'easeIn' } }}
    />,
    document.body,
  )
}
