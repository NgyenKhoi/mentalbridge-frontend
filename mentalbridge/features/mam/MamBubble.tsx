'use client'

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight, Leaf, X } from 'lucide-react'

import styles from './MamBubble.module.css'
import type { MamLineAction } from './mam-lines'
import { perchBubble, perchBubbleWidth } from './mam-motion'
import { MAM_INTENT_LABELS, type MamIntent } from './mam-targets'
import { mamContentLeft, mamVisibleTop, type MamPerch } from './mam-travel'
import { mamHoldsFocus, type MamSummon } from './use-mam-summon'

const GUTTER = 16
const WIDTH = 320
const OFFSET = 8
const ANSWER_ROOM = 280
const ease = [0.16, 1, 0.3, 1] as const

/**
 * Starter menu and answer for one summon. A dock summon opens above the dock;
 * a target summon opens at the pointer or the focused element, in page
 * coordinates so it scrolls with the card it explains.
 */
export function MamBubble({
  summon,
  reduced,
  bubbleRef,
  perch = null,
  onChoose,
  onGo,
  onClose,
  onThanks,
}: Readonly<{
  summon: MamSummon
  reduced: boolean
  bubbleRef: RefObject<HTMLDivElement | null>
  /** Where the perched character is; the bubble opens beside its head. */
  perch?: MamPerch | null
  onChoose: (intent: MamIntent) => void
  onGo: () => void
  onClose: () => void
  /** "Cảm ơn Mầm": closes like `onClose`, and Mầm answers with a happy beat. */
  onThanks?: () => void
}>) {
  const titleId = useId()
  const firstAction = useRef<HTMLButtonElement | null>(null)
  const firstLink = useRef<HTMLAnchorElement | null>(null)
  const { anchor, phase, answer, intent, target } = summon

  // Opens below the point unless that would leave the viewport.
  const [placement, setPlacement] = useState<{
    left: number
    top: number
    above: boolean
    side?: 'left' | 'right' | 'above'
  } | null>(null)
  const [resized, setResized] = useState(0)
  useEffect(() => {
    if (anchor.kind !== 'point') return
    const onResize = () => setResized((value) => value + 1)
    window.addEventListener('resize', onResize, { passive: true })
    return () => window.removeEventListener('resize', onResize)
  }, [anchor.kind])
  useLayoutEffect(() => {
    if (anchor.kind !== 'point') return
    const viewport = document.documentElement.clientWidth
    if (perch) {
      const size = perch.size
      const beside = perchBubble({
        width: bubbleRef.current?.offsetWidth || perchBubbleWidth(viewport),
        height: bubbleRef.current?.offsetHeight ?? 0,
        charLeft: perch.left,
        charTop: perch.top,
        size,
        cardTop: perch.cardTop,
        viewportWidth: viewport,
        viewportHeight: window.innerHeight,
        viewportLeft: mamContentLeft(),
        visibleTop: mamVisibleTop(),
      })
      setPlacement({ ...beside, above: false })
      return
    }
    const width =
      bubbleRef.current?.offsetWidth || Math.min(WIDTH, viewport - GUTTER * 2)
    const minLeft = window.scrollX + GUTTER
    const maxLeft = window.scrollX + viewport - GUTTER - width
    const height = bubbleRef.current?.offsetHeight ?? 0
    const viewTop = window.scrollY + GUTTER
    const viewBottom = window.scrollY + window.innerHeight - GUTTER
    const flip = anchor.clear ?? anchor.y
    // Beside a target, pick the side for the taller answer up front so the
    // bubble does not jump across the card when the answer arrives.
    const room =
      anchor.clear === undefined ? height : Math.max(height, ANSWER_ROOM)
    const above =
      anchor.y + OFFSET + room > viewBottom &&
      flip - viewTop > viewBottom - anchor.y
    const top = above ? flip - OFFSET - height : anchor.y + OFFSET
    // An answer is taller than the menu; keep the whole bubble on screen.
    setPlacement({
      left: Math.max(minLeft, Math.min(anchor.x, maxLeft)),
      top: Math.max(viewTop, Math.min(top, viewBottom - height)),
      above,
    })
  }, [anchor, bubbleRef, perch, phase, resized])

  // Each phase moves focus to its first control, so the keyboard stays inside.
  // A point bubble is measured hidden first, and hidden controls cannot take focus.
  const placed = anchor.kind === 'dock' || placement !== null
  useEffect(() => {
    // Asked from Mầm itself (dock menu, drop): take only focus that is still Mầm's, so a user who
    // tabbed away during the climb keeps their place.
    if (
      placed &&
      phase !== 'pending' &&
      (!summon.returnFocus?.closest('[data-mam-dock]') || mamHoldsFocus())
    )
      (firstLink.current ?? firstAction.current)?.focus({ preventScroll: true })
  }, [phase, placed, summon.returnFocus])

  const travel = reduced ? 0 : 6
  const others = target.intents.filter((value) => value !== intent)
  const lead = Boolean(answer?.focusKind || answer?.href)

  const bubble = (
    <motion.div
      ref={bubbleRef}
      className={styles.bubble}
      role="dialog"
      aria-labelledby={titleId}
      data-mam-bubble={phase}
      data-anchor={anchor.kind}
      data-perch={perch ? (placement?.side ?? 'left') : undefined}
      style={
        anchor.kind === 'point'
          ? {
              left: placement?.left ?? anchor.x,
              top: placement?.top ?? anchor.y,
              visibility: placement ? 'visible' : 'hidden',
            }
          : undefined
      }
      data-above={placement?.above || undefined}
      initial={{ opacity: 0, y: travel, scale: reduced ? 1 : 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: travel / 2, transition: { duration: 0.14, ease } }}
      transition={{ duration: 0.22, ease }}
    >
      <div className={styles.head}>
        <Leaf
          className={styles.mark}
          size={18}
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <div id={titleId} className={styles.title}>
          Mầm
        </div>
        <button
          type="button"
          className={styles.close}
          aria-label="Đóng Mầm"
          onClick={onClose}
        >
          <X size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>

      <div className={styles.live} role="status" aria-live="polite">
        {phase === 'pending' ? (
          <div className={styles.thinking}>Mầm đang nghĩ…</div>
        ) : phase === 'answer' && answer ? (
          <motion.div
            key={intent}
            className={styles.answer}
            initial={{ opacity: 0, y: reduced ? 0 : 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease }}
          >
            {answer.text}
            {answer.generated ? (
              <div className={styles.note}>
                AI diễn đạt từ kế hoạch của bạn.
              </div>
            ) : null}
          </motion.div>
        ) : null}
      </div>

      {phase === 'menu' ? (
        <div
          className={styles.starters}
          role="group"
          aria-label="Bạn muốn Mầm giúp gì?"
        >
          {target.intents.map((value, index) => (
            <button
              key={value}
              ref={index === 0 ? firstAction : undefined}
              type="button"
              className={styles.starter}
              onClick={() => onChoose(value)}
            >
              {MAM_INTENT_LABELS[value]}
            </button>
          ))}
        </div>
      ) : phase === 'answer' ? (
        <div className={styles.actions}>
          {answer?.href ? (
            <Link ref={firstLink} href={answer.href} className={styles.primary}>
              Mở bài này
              <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" />
            </Link>
          ) : answer?.focusKind ? (
            <button
              ref={firstAction}
              type="button"
              className={styles.primary}
              onClick={onGo}
            >
              {answer.focusLabel ?? 'Đưa mình tới đó'}
              <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" />
            </button>
          ) : null}
          {others.map((value, index) => (
            <button
              key={value}
              ref={!lead && index === 0 ? firstAction : undefined}
              type="button"
              className={styles.starter}
              onClick={() => onChoose(value)}
            >
              {MAM_INTENT_LABELS[value]}
            </button>
          ))}
          {!lead && others.length === 0 ? (
            <button
              ref={firstAction}
              type="button"
              className={styles.done}
              onClick={onThanks ?? onClose}
            >
              Cảm ơn Mầm
            </button>
          ) : null}
        </div>
      ) : null}
    </motion.div>
  )

  return anchor.kind === 'point' ? createPortal(bubble, document.body) : bubble
}

const CELEBRATION_MS = 8000

// An emoji is kept to look at but is not read out ("sparkles"): it goes into an aria-hidden span.
const EMOJI = /(\p{Extended_Pictographic}️?)/u

function SpokenText({ text }: Readonly<{ text: string }>) {
  return text.split(EMOJI).map((part, index) =>
    index % 2 === 1 ? (
      <span key={index} aria-hidden="true">
        {part}
      </span>
    ) : (
      part
    ),
  )
}

/**
 * The `happy` bubble of an award celebration. It is automatic, so it is not a
 * dialog and never takes focus. Esc, an outside press or the close button end
 * it, and so do 8 s without hover or focus (leaving restarts the full 8 s).
 */
export function MamCelebrationBubble({
  text,
  actions = [],
  closeLabel = 'Đóng',
  reduced,
  bubbleRef,
  returnFocusRef,
  holdMs = CELEBRATION_MS,
  onClose,
  onCloseButton = onClose,
}: Readonly<{
  text: string
  /** Links under the line; the first is the primary one. Following one closes the bubble. */
  actions?: readonly MamLineAction[]
  /** The close button's words for screen readers and the tooltip (D4 "Để Mầm ở đây thôi"). */
  closeLabel?: string
  /** How long it stays without hover or focus; an award's 8 s unless the caller shortens it. */
  holdMs?: number
  reduced: boolean
  bubbleRef: RefObject<HTMLDivElement | null>
  returnFocusRef: RefObject<HTMLButtonElement | null>
  onClose: () => void
  /** The close button itself, when it means more than closing (D4: Mầm then says one line). */
  onCloseButton?: () => void
}>) {
  const titleId = useId()
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  // A live region announces only text that changes after it is mounted.
  const [spoken, setSpoken] = useState('')
  const paused = hovered || focused

  useEffect(() => {
    const timer = setTimeout(() => setSpoken(text), 60)
    return () => clearTimeout(timer)
  }, [text])

  useEffect(() => {
    if (paused) return
    const timer = setTimeout(onClose, holdMs)
    return () => clearTimeout(timer)
  }, [paused, onClose, holdMs])

  // Closing from inside the bubble hands focus back to the dock, as the menu does.
  const close = useCallback(
    (end: () => void = onClose) => {
      const inside = bubbleRef.current?.contains(document.activeElement)
      end()
      if (inside) returnFocusRef.current?.focus()
    },
    [bubbleRef, returnFocusRef, onClose],
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) close()
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!bubbleRef.current?.contains(event.target as Node)) onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [bubbleRef, onClose, close])

  const travel = reduced ? 0 : 6
  return (
    <motion.div
      ref={bubbleRef}
      className={styles.bubble}
      role="group"
      aria-labelledby={titleId}
      data-mam-bubble="celebration"
      data-anchor="dock"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false)
      }}
      initial={{ opacity: 0, y: travel, scale: reduced ? 1 : 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: travel / 2, transition: { duration: 0.14, ease } }}
      transition={{ duration: 0.22, ease }}
    >
      <div className={styles.head}>
        <Leaf
          className={styles.mark}
          size={18}
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <div id={titleId} className={styles.title}>
          Mầm
        </div>
        <button
          type="button"
          className={`${styles.close} ${styles.closeLarge}`}
          aria-label={closeLabel}
          title={closeLabel === 'Đóng' ? undefined : closeLabel}
          onClick={() => close(onCloseButton)}
        >
          <X size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
      <div
        className={`${styles.live} ${styles.liveHeld}`}
        role="status"
        aria-live="polite"
      >
        {spoken ? (
          <div className={styles.answer}>
            <SpokenText text={spoken} />
          </div>
        ) : null}
      </div>
      {actions.length ? (
        // The choices settle in just after the words, so the line is read first.
        <motion.div
          className={styles.actions}
          initial={{ opacity: 0, y: reduced ? 0 : 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: reduced ? 0 : 0.12, ease }}
        >
          {actions.map((action, index) => (
            <Link
              key={action.href}
              href={action.href}
              className={index === 0 ? styles.primary : styles.done}
              onClick={() => close()}
            >
              {action.label}
              {index === 0 ? (
                <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" />
              ) : null}
            </Link>
          ))}
        </motion.div>
      ) : null}
    </motion.div>
  )
}

/**
 * A short message from the dock: the one-time tip (automatic, a group that
 * never takes focus) and the dizzy notice (asked for, a dialog that takes focus
 * and returns it). Esc, an outside press (not the dock) and its buttons close it.
 */
export function MamNoticeBubble({
  text,
  confirmLabel,
  modal,
  reduced,
  bubbleRef,
  dockRef,
  returnFocus,
  onClose,
  onHide,
}: Readonly<{
  text: string
  confirmLabel: string
  modal: boolean
  reduced: boolean
  bubbleRef: RefObject<HTMLDivElement | null>
  dockRef: RefObject<HTMLElement | null>
  returnFocus: HTMLElement | null
  onClose: () => void
  /** Offers "Ẩn Mầm" next to the confirm button. */
  onHide?: () => void
}>) {
  const titleId = useId()
  const confirm = useRef<HTMLButtonElement | null>(null)
  // A live region announces only text that changes after it is mounted.
  const [spoken, setSpoken] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setSpoken(text), 60)
    return () => clearTimeout(timer)
  }, [text])
  useEffect(() => {
    if (modal) confirm.current?.focus({ preventScroll: true })
  }, [modal])
  // The dizzy dialog keeps Tab inside while it is open. It cannot be
  // `aria-modal`: an open modal makes Mầm "away" and would remove the dock.
  const loopTab = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!modal || event.key !== 'Tab') return
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('button'),
    )
    const first = buttons[0]
    const last = buttons[buttons.length - 1]
    if (!first || !last) return
    const edge = event.shiftKey ? first : last
    if (document.activeElement !== edge) return
    event.preventDefault()
    ;(event.shiftKey ? last : first).focus()
  }

  const close = useCallback(
    (restore: boolean) => {
      const inside = bubbleRef.current?.contains(document.activeElement)
      onClose()
      const back = returnFocus ?? dockRef.current
      if ((restore || inside) && back?.isConnected) back.focus()
    },
    [bubbleRef, dockRef, onClose, returnFocus],
  )
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      close(modal)
    }
    const onPointerDown = (event: PointerEvent) => {
      const node = event.target as Node
      if (
        !bubbleRef.current?.contains(node) &&
        !dockRef.current?.contains(node)
      )
        close(false)
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [bubbleRef, close, dockRef, modal])

  const travel = reduced ? 0 : 6
  return (
    <motion.div
      ref={bubbleRef}
      className={styles.bubble}
      role={modal ? 'dialog' : 'group'}
      aria-labelledby={titleId}
      data-mam-bubble={modal ? 'notice' : 'tip'}
      data-anchor="dock"
      onKeyDown={loopTab}
      initial={{ opacity: 0, y: travel, scale: reduced ? 1 : 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: travel / 2, transition: { duration: 0.14, ease } }}
      transition={{ duration: 0.22, ease }}
    >
      <div className={styles.head}>
        <Leaf
          className={styles.mark}
          size={18}
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <div id={titleId} className={styles.title}>
          Mầm
        </div>
        <button
          type="button"
          className={styles.close}
          aria-label="Đóng Mầm"
          onClick={() => close(true)}
        >
          <X size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
      <div
        className={`${styles.live} ${styles.liveHeld}`}
        role="status"
        aria-live="polite"
      >
        {spoken ? <div className={styles.answer}>{spoken}</div> : null}
      </div>
      <div className={styles.actions}>
        <button
          ref={confirm}
          type="button"
          className={onHide ? styles.primary : styles.done}
          onClick={() => close(true)}
        >
          {confirmLabel}
        </button>
        {onHide ? (
          <button type="button" className={styles.done} onClick={onHide}>
            Ẩn Mầm
          </button>
        ) : null}
      </div>
    </motion.div>
  )
}
