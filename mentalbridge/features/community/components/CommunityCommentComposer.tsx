'use client'

import {
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type Ref,
} from 'react'
import { Send } from 'lucide-react'

import styles from './CommunityComments.module.css'

export const MAX_COMMENT_CONTENT = 2000
const COUNT_FROM = 1800

type Props = Readonly<{
  avatar: ReactNode
  label: string
  placeholder: string
  sendLabel: string
  value: string
  error?: string
  submitting: boolean
  onChange: (value: string) => void
  onSubmit: () => void
  onCancel?: () => void
  ref?: Ref<HTMLTextAreaElement>
}>

export default function CommunityCommentComposer({
  avatar,
  label,
  placeholder,
  sendLabel,
  value,
  error,
  submitting,
  onChange,
  onSubmit,
  onCancel,
  ref,
}: Props) {
  const id = useId()
  const field = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(ref, () => field.current!, [])
  const length = [...value].length

  useLayoutEffect(() => {
    const element = field.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${element.scrollHeight}px`
  }, [value])

  return (
    <div className={styles.composerRow}>
      {avatar}
      <div className={styles.composerMain}>
        <label className={styles.srOnly} htmlFor={id}>
          {label}
        </label>
        <div id={`${id}-hint`} className={styles.srOnly}>
          Với bàn phím rời: Enter để gửi, Shift+Enter để xuống dòng.
        </div>
        <div className={styles.field}>
          <textarea
            ref={field}
            id={id}
            rows={1}
            disabled={submitting}
            maxLength={MAX_COMMENT_CONTENT * 2}
            value={value}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : `${id}-hint`}
            placeholder={placeholder}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && onCancel) {
                // Escape leaves the reply, not the dialog around it.
                event.preventDefault()
                event.stopPropagation()
                onCancel()
              }
              // Enter sends with a keyboard; a touch keyboard keeps it as a new line.
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing &&
                !window.matchMedia?.('(pointer: coarse)').matches
              ) {
                event.preventDefault()
                if (value.trim()) onSubmit()
              }
            }}
          />
          <button
            type="button"
            className={styles.send}
            disabled={submitting || !value.trim()}
            aria-label={submitting ? 'Đang gửi…' : sendLabel}
            onClick={onSubmit}
          >
            <Send size={17} aria-hidden="true" />
          </button>
        </div>
        {error && (
          <div id={`${id}-error`} className={styles.fieldError} role="alert">
            {error}
          </div>
        )}
        {length >= COUNT_FROM && (
          <div className={styles.count}>
            {length}/{MAX_COMMENT_CONTENT}
          </div>
        )}
      </div>
    </div>
  )
}
