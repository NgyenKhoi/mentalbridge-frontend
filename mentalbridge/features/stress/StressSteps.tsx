'use client'

import { motion } from 'framer-motion'
import { useEffect, useId, useRef, useState, type Ref } from 'react'

import { Button } from '@/components/ui/Button'
import {
  COMMITMENT_FAILED_LINE,
  localToday,
} from '@/features/mam/companion-copy'
import type {
  CompanionCommitment,
  CompanionCommitmentKind,
  CompanionCommitmentMinutes,
  CompanionStressFactor,
} from '@/lib/companion-state/contract'

import styles from './StressSession.module.css'
import {
  MAX_STRESS_FACTORS,
  STRESS_FACTORS,
  TOOL_LABEL,
  type QuickTool,
} from './stress-model'

const LEVELS = Array.from({ length: 11 }, (_, level) => level)

export function StepHeading({
  headingRef,
  children,
}: Readonly<{ headingRef: Ref<HTMLHeadingElement>; children: string }>) {
  return (
    <h1 className={styles.title} ref={headingRef} tabIndex={-1}>
      {children}
    </h1>
  )
}

/** 0-10 as eleven native radios: arrow keys, one tab stop and the group name come from the platform. */
function LevelScale({
  name,
  value,
  onChange,
}: Readonly<{
  name: string
  value: number | null
  onChange: (level: number) => void
}>) {
  return (
    <fieldset className={styles.scale}>
      <legend className={styles.srOnly}>
        Mức căng từ 0 (thả lỏng) đến 10 (căng hết mức)
      </legend>
      <div className={styles.levels}>
        {LEVELS.map((level) => (
          <label
            key={level}
            className={`${styles.level} ${styles.press}`}
            data-on={value === level}
          >
            <input
              className={styles.srOnly}
              type="radio"
              name={name}
              value={level}
              checked={value === level}
              onChange={() => onChange(level)}
            />
            {level}
          </label>
        ))}
      </div>
      <div className={styles.ends} aria-hidden="true">
        <div>Thả lỏng</div>
        <div>Căng hết mức</div>
      </div>
    </fieldset>
  )
}

export function MeasureStep({
  headingRef,
  title,
  action,
  value,
  onChange,
  factors,
  onFactors,
  onNext,
}: Readonly<{
  headingRef: Ref<HTMLHeadingElement>
  title: string
  action: string
  value: number | null
  onChange: (level: number) => void
  /** Only the first measure asks what it is about. */
  factors?: readonly CompanionStressFactor[]
  onFactors?: (factors: CompanionStressFactor[]) => void
  onNext: () => void
}>) {
  const id = useId()
  const toggle = (factor: CompanionStressFactor) => {
    if (!factors || !onFactors) return
    if (factors.includes(factor))
      return onFactors(factors.filter((item) => item !== factor))
    if (factors.length < MAX_STRESS_FACTORS) onFactors([...factors, factor])
  }
  return (
    <div className={styles.step}>
      <StepHeading headingRef={headingRef}>{title}</StepHeading>
      <LevelScale name={`${id}-level`} value={value} onChange={onChange} />
      {factors && (
        <div
          role="group"
          aria-labelledby={`${id}-why`}
          className={styles.group}
        >
          <div className={styles.label} id={`${id}-why`}>
            Vì chuyện gì? (tuỳ chọn)
          </div>
          <div className={styles.chips}>
            {STRESS_FACTORS.map(({ value: factor, label }) => {
              const on = factors.includes(factor)
              return (
                <button
                  key={factor}
                  type="button"
                  className={`${styles.chip} ${styles.press}`}
                  aria-pressed={on}
                  aria-disabled={
                    !on && factors.length >= MAX_STRESS_FACTORS
                      ? true
                      : undefined
                  }
                  onClick={() => toggle(factor)}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>
      )}
      <div className={styles.actions}>
        <Button
          className={`${styles.primary} ${styles.press}`}
          disabled={value === null}
          onClick={onNext}
        >
          {action}
        </Button>
      </div>
    </div>
  )
}

export const BURN_MS = 480

/**
 * The vent field. The typed text lives only in this component's state: it is never sent, stored or logged, and it
 * is gone when the step unmounts. "Đốt đi" empties the state itself, after the burn.
 */
export function VentStep({
  headingRef,
  reduced,
  onDone,
}: Readonly<{
  headingRef: Ref<HTMLHeadingElement>
  reduced: boolean
  onDone: () => void
}>) {
  const id = useId()
  const [text, setText] = useState('')
  const [burning, setBurning] = useState<string[] | null>(null)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const burn = () => {
    if (!text.trim() || burning) return
    setBurning(text.split('\n').slice(0, 14))
    timer.current = window.setTimeout(
      () => {
        setText('')
        setBurning(null)
        onDone()
      },
      reduced ? BURN_MS / 2 : BURN_MS,
    )
  }
  const motionDuration = (reduced ? BURN_MS / 2 : BURN_MS) / 1000
  return (
    <div className={styles.step}>
      <StepHeading headingRef={headingRef}>
        Có gì đang đè, gõ hết ra đây.
      </StepHeading>
      <div className={styles.group}>
        <label className={styles.label} htmlFor={`${id}-vent`}>
          Điều đang đè lên bạn
        </label>
        <div className={styles.ventBox}>
          <textarea
            id={`${id}-vent`}
            className={styles.vent}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={2000}
            autoComplete="off"
            spellCheck={false}
            readOnly={burning !== null}
            data-burning={burning !== null}
            aria-describedby={`${id}-note`}
          />
          {burning && (
            <div className={styles.burn} aria-hidden="true">
              {burning.map((line, index) => (
                <motion.div
                  key={index}
                  initial={{ opacity: 1, y: 0, scale: 1 }}
                  animate={{
                    opacity: 0,
                    y: reduced ? 0 : -8,
                    scale: reduced ? 1 : 0.98,
                  }}
                  transition={{
                    duration: motionDuration,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                >
                  {line}
                </motion.div>
              ))}
            </div>
          )}
        </div>
        <p className={styles.note} id={`${id}-note`}>
          Chỉ nằm trên máy bạn. Bấm đốt là mất hẳn.
        </p>
      </div>
      <div className={styles.actions}>
        <Button
          className={`${styles.primary} ${styles.press}`}
          disabled={!text.trim() || burning !== null}
          onClick={burn}
        >
          Đốt đi
        </Button>
        <button
          type="button"
          className={`${styles.link} ${styles.press}`}
          onClick={onDone}
          disabled={burning !== null}
        >
          Bỏ qua
        </button>
      </div>
    </div>
  )
}

export const CALM_MS = 60_000
const BREATH_CYCLE_MS = 12_000
const MOVE_MS = 20_000
const MOVES = [
  'Nhún vai lên sát tai, rồi thả rơi xuống.',
  'Nghiêng đầu sang trái, rồi sang phải, thật chậm.',
  'Vươn hai tay lên cao, thở ra và hạ xuống.',
]
const TOOLS: readonly QuickTool[] = ['BREATHE', 'STRETCH']

const clock = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  // taste-skill-ignore: m:ss countdown, not decorative numbering
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
const phaseWord = (elapsed: number) => {
  const at = elapsed % BREATH_CYCLE_MS
  return at < 4000 ? 'Hít vào' : at < 6000 ? 'Giữ' : 'Thở ra'
}

/** Pick (or arrive with) a tool, then one minute of it. The timer ends the step; "Xong sớm" ends it sooner. */
export function CalmStep({
  headingRef,
  initialTool,
  started,
  onDone,
}: Readonly<{
  headingRef: Ref<HTMLHeadingElement>
  initialTool: QuickTool | null
  /** Quick mode starts the tool at once. */
  started: boolean
  onDone: (tool: QuickTool) => void
}>) {
  const id = useId()
  const [tool, setTool] = useState<QuickTool>(initialTool ?? 'BREATHE')
  const [running, setRunning] = useState(started)
  const [elapsed, setElapsed] = useState(0)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })

  useEffect(() => {
    if (!running) return
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      const spent = Date.now() - startedAt
      if (spent >= CALM_MS) {
        window.clearInterval(timer)
        done.current(tool)
      } else setElapsed(spent)
    }, 200)
    return () => window.clearInterval(timer)
  }, [running, tool])

  return (
    <div className={styles.step}>
      <StepHeading headingRef={headingRef}>
        Cho cơ thể chậm lại một phút.
      </StepHeading>
      {!running ? (
        <>
          <fieldset className={styles.segments}>
            <legend className={styles.srOnly}>Cách hạ nhiệt</legend>
            {TOOLS.map((option) => (
              <label
                key={option}
                className={`${styles.segment} ${styles.press}`}
                data-on={tool === option}
              >
                <input
                  className={styles.srOnly}
                  type="radio"
                  name={`${id}-tool`}
                  checked={tool === option}
                  onChange={() => setTool(option)}
                />
                {TOOL_LABEL[option]}
              </label>
            ))}
          </fieldset>
          <div className={styles.actions}>
            <Button
              className={`${styles.primary} ${styles.press}`}
              onClick={() => setRunning(true)}
            >
              Bắt đầu 1 phút
            </Button>
          </div>
        </>
      ) : (
        <div className={styles.run}>
          {tool === 'BREATHE' ? (
            <>
              <div className={styles.circleWrap} aria-hidden="true">
                <div className={styles.circle} />
              </div>
              {/* Not live: the word changes every few seconds for a minute; a reader would repeat it. */}
              <div className={styles.phase}>{phaseWord(elapsed)}</div>
            </>
          ) : (
            <div
              className={styles.move}
              key={Math.min(MOVES.length - 1, Math.floor(elapsed / MOVE_MS))}
              role="status"
            >
              {MOVES[Math.min(MOVES.length - 1, Math.floor(elapsed / MOVE_MS))]}
            </div>
          )}
          <div className={styles.remaining}>còn {clock(CALM_MS - elapsed)}</div>
          <button
            type="button"
            className={`${styles.link} ${styles.press}`}
            onClick={() => done.current(tool)}
          >
            Xong sớm
          </button>
        </div>
      )}
    </div>
  )
}

const TASKS: readonly Readonly<{
  kind: CompanionCommitmentKind
  minutes: CompanionCommitmentMinutes
  label: string
}>[] = [
  {
    kind: 'STUDY_WORK_STEP',
    minutes: 5,
    label: 'Làm 5 phút việc đang dở',
  },
  { kind: 'REST', minutes: 10, label: 'Nghỉ 10 phút thật sự' },
  { kind: 'MOVE', minutes: 10, label: 'Đi bộ một vòng' },
  { kind: 'CONNECT_PERSON', minutes: null, label: 'Nhắn cho một người' },
]
const LIMIT_LINE = 'Bạn đang có 3 lời hẹn rồi, để sau nha.'

/** One small thing for today as a lời hẹn with Mầm. A full list never blocks the way on. */
export function TaskStep({
  headingRef,
  createCommitment,
  onNext,
}: Readonly<{
  headingRef: Ref<HTMLHeadingElement>
  createCommitment: (body: {
    kind: CompanionCommitmentKind
    minutes: CompanionCommitmentMinutes
    dueOn: string
    source: 'SESSION'
  }) => Promise<CompanionCommitment | 'COMMITMENT_LIMIT' | null>
  onNext: () => void
}>) {
  const id = useId()
  const [choice, setChoice] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<'limit' | 'failed' | null>(null)

  const save = async () => {
    if (choice === null || saving) return
    if (problem === 'limit') return onNext()
    setSaving(true)
    setProblem(null)
    const task = TASKS[choice]
    const result = await createCommitment({
      kind: task.kind,
      minutes: task.minutes,
      dueOn: localToday(),
      source: 'SESSION',
    })
    setSaving(false)
    if (result === 'COMMITMENT_LIMIT') return setProblem('limit')
    if (!result) return setProblem('failed')
    onNext()
  }

  return (
    <div className={styles.step}>
      <StepHeading headingRef={headingRef}>
        Còn một việc nhỏ trong tầm tay hôm nay?
      </StepHeading>
      <fieldset className={styles.options}>
        <legend className={styles.srOnly}>Một việc nhỏ cho hôm nay</legend>
        {TASKS.map((task, index) => (
          <label
            key={task.kind}
            className={`${styles.option} ${styles.press}`}
            data-on={choice === index}
          >
            <input
              className={styles.srOnly}
              type="radio"
              name={`${id}-task`}
              checked={choice === index}
              onChange={() => {
                setChoice(index)
                setProblem(null)
              }}
            />
            {task.label}
          </label>
        ))}
      </fieldset>
      <div role="status">
        {problem && (
          <p className={styles.problem}>
            {problem === 'limit' ? LIMIT_LINE : COMMITMENT_FAILED_LINE}
          </p>
        )}
      </div>
      <div className={styles.actions}>
        <Button
          className={`${styles.primary} ${styles.press}`}
          disabled={choice === null || saving}
          onClick={() => void save()}
        >
          {problem === 'limit' ? 'Tiếp tục' : 'Hẹn với Mầm'}
        </Button>
        <button
          type="button"
          className={`${styles.link} ${styles.press}`}
          onClick={onNext}
        >
          Để sau
        </button>
      </div>
    </div>
  )
}
