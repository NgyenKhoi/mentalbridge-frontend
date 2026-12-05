'use client'

import Link from 'next/link'
import { MessageSquare, Star, Video } from 'lucide-react'
import {
  useEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'

import guide from '../MamGuideBubble.module.css'
import styles from './AssistBody.module.css'
import type { AssistButton, MamAssistBody } from './mam-assist'

function Action({
  button,
  first,
}: Readonly<{ button: AssistButton; first: boolean }>) {
  const className =
    button.tone === 'primary'
      ? `${guide.act} ${guide.main}`
      : button.tone === 'later'
        ? `${guide.act} ${guide.later}`
        : guide.act
  const focus = first ? { 'data-assist-focus': '' } : {}
  if (button.href)
    return (
      <Link href={button.href} className={className} {...focus}>
        {button.label}
      </Link>
    )
  // Busy or not yet allowed: stays focusable (focus must not fall to the page), does nothing.
  return (
    <button
      type="button"
      className={className}
      aria-disabled={button.disabled || undefined}
      onClick={button.disabled ? undefined : button.onClick}
      {...focus}
    >
      {button.label}
    </button>
  )
}

function Actions({
  buttons,
  focusFirst,
}: Readonly<{ buttons: readonly AssistButton[]; focusFirst: boolean }>) {
  return (
    <div className={guide.choices}>
      {buttons.map((button, index) => (
        <Action
          key={button.label}
          button={button}
          first={focusFirst && index === 0}
        />
      ))}
    </div>
  )
}

function Stars({
  label,
  value,
  busy,
  onChange,
}: Readonly<{
  label: string
  value: number
  busy: boolean
  onChange: (value: number) => void
}>) {
  const group = useRef<HTMLDivElement>(null)
  const move = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowUp'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowDown'
          ? -1
          : 0
    if (!step || busy) return
    event.preventDefault()
    const next = Math.min(5, Math.max(1, (value || (step > 0 ? 0 : 6)) + step))
    onChange(next)
    window.requestAnimationFrame(() =>
      group.current
        ?.querySelector<HTMLElement>(`[data-star="${next}"]`)
        ?.focus({ preventScroll: true }),
    )
  }
  return (
    <div
      ref={group}
      className={styles.stars}
      role="radiogroup"
      aria-label={label}
      onKeyDown={move}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} sao`}
          className={styles.star}
          data-star={star}
          data-on={star <= value || undefined}
          // Roving tabindex: the chosen star, else the first, takes the Tab stop.
          tabIndex={value === star || (value === 0 && star === 1) ? 0 : -1}
          {...(star === (value || 1) ? { 'data-assist-focus': '' } : {})}
          aria-disabled={busy || undefined}
          onClick={() => !busy && onChange(star)}
        >
          <Star size={22} strokeWidth={1.8} aria-hidden="true" />
        </button>
      ))}
    </div>
  )
}

/**
 * Typed body of a Mầm assist bubble (mam-assist.ts): chips, up to three slot rows, a confirm card, a star
 * radiogroup, a suggested item. After the first step it takes keyboard focus so the user stays inside the bubble.
 */
export function AssistBody({
  body,
  reduced,
  takeFocus,
}: Readonly<{
  body: MamAssistBody
  reduced: boolean
  /** A step after the first: the control that moved on is gone, so focus goes to this step's first control. */
  takeFocus: boolean
}>) {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!takeFocus) return
    // Only while the user is still in the bubble (or nowhere): never pull focus out of the page.
    const active = document.activeElement
    if (
      active &&
      active !== document.body &&
      !root.current?.closest('[data-mam-bubble]')?.contains(active)
    )
      return
    root.current
      ?.querySelector<HTMLElement>('[data-assist-focus]')
      ?.focus({ preventScroll: true })
  }, [takeFocus])

  const status =
    body.kind === 'loading' || body.kind === 'slots' || body.kind === 'note'
      ? body.status
      : body.kind === 'confirm'
        ? (body.error ?? body.warning ?? '')
        : body.kind === 'stars'
          ? (body.error ?? '')
          : ''
  const lead = (
    // Heard on arrival; while loading it also takes focus so a keyboard user is not left on nothing.
    <div
      className={styles.status}
      role="status"
      aria-live="polite"
      tabIndex={-1}
      {...(body.kind === 'loading' ? { 'data-assist-focus': '' } : {})}
    >
      {status}
    </div>
  )

  return (
    <div ref={root} className={styles.body} aria-busy={body.kind === 'loading'}>
      {lead}
      {body.kind === 'choices' ? (
        <>
          {body.chips.length > 0 || body.date ? (
            <div className={styles.chips}>
              {body.chips.map((chip, index) => (
                <button
                  key={chip.label}
                  type="button"
                  className={styles.chip}
                  onClick={chip.onClick}
                  {...(index === 0 ? { 'data-assist-focus': '' } : {})}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          ) : null}
          {body.date ? (
            <label className={styles.dateField}>
              {body.date.label}
              <input
                type="date"
                min={body.date.min}
                max={body.date.max}
                onChange={(event) => body.date?.onPick(event.target.value)}
              />
            </label>
          ) : null}
          <Actions
            buttons={body.buttons}
            focusFirst={body.chips.length === 0}
          />
        </>
      ) : body.kind === 'loading' ? (
        reduced ? null : (
          <div className={styles.skeleton} aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        )
      ) : body.kind === 'slots' ? (
        <>
          <ul className={styles.slots}>
            {body.rows.slice(0, 3).map((row, index) => (
              <li key={row.id}>
                <button
                  type="button"
                  className={styles.slot}
                  onClick={row.onPick}
                  {...(index === 0 ? { 'data-assist-focus': '' } : {})}
                >
                  <span className={styles.slotName}>{row.title}</span>
                  <span className={styles.slotTime}>{row.time}</span>
                  <span className={styles.slotIcon}>
                    {row.modality === 'IN_APP_VIDEO' ? (
                      <Video size={18} strokeWidth={1.8} aria-hidden="true" />
                    ) : (
                      <MessageSquare
                        size={18}
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                    )}
                    <span className="sr-only">
                      {row.modality === 'IN_APP_VIDEO' ? 'Video' : 'Chat'}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Actions buttons={body.buttons} focusFirst={false} />
        </>
      ) : body.kind === 'confirm' ? (
        <>
          {body.rows.length > 0 ? (
            <dl className={styles.card}>
              {body.rows.map((row) => (
                <div key={row.term}>
                  <dt>{row.term}</dt>
                  <dd>{row.detail}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {body.warning ? <p className={styles.warn}>{body.warning}</p> : null}
          {body.error ? <p className={styles.fail}>{body.error}</p> : null}
          <Actions buttons={body.buttons} focusFirst />
        </>
      ) : body.kind === 'stars' ? (
        <>
          <Stars
            label={body.label}
            value={body.value}
            busy={Boolean(body.busy)}
            onChange={body.onChange}
          />
          {body.error ? <p className={styles.fail}>{body.error}</p> : null}
          <Actions buttons={body.buttons} focusFirst={false} />
        </>
      ) : (
        <>
          {body.title ? (
            <div className={styles.suggest}>
              <div className={styles.suggestTitle}>{body.title}</div>
              {body.detail ? (
                <div className={styles.suggestDetail}>{body.detail}</div>
              ) : null}
            </div>
          ) : null}
          <Actions buttons={body.buttons} focusFirst />
        </>
      )}
    </div>
  )
}
