'use client'

import { useEffect, useId, useRef, useState, type Ref } from 'react'

import { Button } from '@/components/ui/Button'
import {
  WHO5_ITEMS,
  WHO5_OPTIONS,
} from '@/features/chapter-report/chapter-report-model'

import styles from './StressSession.module.css'
import { StepHeading } from './StressSteps'

const ADVANCE_MS = 200

/**
 * WHO-5 well-being index: five questions, one at a time, answers kept in this component only. A tap or click on an
 * option moves on after a beat; keyboard users choose with the arrows and press "Tiếp", so arrowing never skips a question.
 * `onSubmit` resolves true once the answers are saved; a failure keeps them and offers a retry.
 */
export function Who5Form({
  headingRef,
  title,
  onSubmit,
  onLater,
}: Readonly<{
  headingRef?: Ref<HTMLHeadingElement>
  title: string
  onSubmit: (items: number[]) => Promise<boolean>
  /** Quiet exit ("Để sau"); left out where the form is the way forward. */
  onLater?: () => void
}>) {
  const name = useId()
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<(number | null)[]>(
    WHO5_ITEMS.map(() => null),
  )
  const [phase, setPhase] = useState<'asking' | 'saving' | 'failed'>('asking')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const group = useRef<HTMLFieldSetElement>(null)
  const touched = useRef(false)
  const alive = useRef(true)

  useEffect(
    () => () => {
      alive.current = false
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  // A new question takes focus so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (!touched.current) return void (touched.current = true)
    group.current?.focus({ preventScroll: true })
  }, [index])

  const last = index === WHO5_ITEMS.length - 1
  const answer = answers[index]

  const submit = async (list: (number | null)[]) => {
    if (list.some((item) => item === null)) return
    setPhase('saving')
    const ok = await onSubmit(list as number[])
    if (alive.current) setPhase(ok ? 'saving' : 'failed')
  }
  const next = (list = answers) => {
    if (last) void submit(list)
    else setIndex(index + 1)
  }
  const pick = (value: number) =>
    setAnswers(answers.map((item, at) => (at === index ? value : item)))

  return (
    <div className={styles.step}>
      <StepHeading headingRef={headingRef ?? null}>{title}</StepHeading>
      <p className={styles.note}>
        5 câu, chừng nửa phút. Nghĩ về 7 ngày vừa qua.
      </p>
      <div className={styles.progress}>
        <span className={styles.progressCount}>
          Câu {index + 1}/{WHO5_ITEMS.length}
        </span>
      </div>
      <fieldset
        className={styles.options}
        ref={group}
        tabIndex={-1}
        disabled={phase === 'saving'}
        key={index}
      >
        <legend className={styles.question}>{WHO5_ITEMS[index]}</legend>
        {WHO5_OPTIONS.map((option) => (
          <label
            key={option.value}
            className={`${styles.option} ${styles.press}`}
            data-on={answer === option.value}
          >
            <input
              className={styles.srOnly}
              type="radio"
              name={`${name}-${index}`}
              value={option.value}
              checked={answer === option.value}
              onChange={() => pick(option.value)}
              onClick={(event) => {
                // detail is 0 for a keyboard-driven click: only a pointer advances on its own.
                if (event.detail === 0) return
                const list = answers.map((item, at) =>
                  at === index ? option.value : item,
                )
                if (timer.current) clearTimeout(timer.current)
                timer.current = setTimeout(() => next(list), ADVANCE_MS)
              }}
            />
            {option.label}
          </label>
        ))}
      </fieldset>
      <div role="status">
        {phase === 'failed' && (
          <p className={styles.problem}>Chưa lưu được, thử lại nhé.</p>
        )}
      </div>
      <div className={styles.actions}>
        <Button
          className={`${styles.primary} ${styles.press}`}
          disabled={answer === null || phase === 'saving'}
          onClick={() => next()}
        >
          {phase === 'failed' ? 'Thử lại' : last ? 'Xong' : 'Tiếp'}
        </Button>
        {index > 0 && (
          <button
            type="button"
            className={`${styles.link} ${styles.press}`}
            disabled={phase === 'saving'}
            onClick={() => {
              if (timer.current) clearTimeout(timer.current)
              setPhase('asking')
              setIndex(index - 1)
            }}
          >
            Quay lại
          </button>
        )}
        {index === 0 && onLater && (
          <button
            type="button"
            className={`${styles.link} ${styles.press}`}
            onClick={onLater}
          >
            Để sau
          </button>
        )}
      </div>
    </div>
  )
}
