'use client'

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { activeStressChapter } from '@/features/chapter-report/chapter-report-model'
import { localToday } from '@/features/mam/companion-copy'
import { dispatchMamEvent } from '@/features/mam/mam-events'
import { useMamAccountId } from '@/features/mam/MamDockSlot'
import { useCompanionState } from '@/features/mam/use-companion-state'
import type {
  CompanionStressFactor,
  CompanionStressSession,
} from '@/lib/companion-state/contract'

import { ChapterOffer, ChapterStarted } from './ChapterOffer'
import { Figures } from './Figures'
import styles from './StressSession.module.css'
import {
  CalmStep,
  MeasureStep,
  StepHeading,
  TaskStep,
  VentStep,
} from './StressSteps'
import { Who5Form } from './Who5Form'
import {
  TOOL_LABEL,
  needsHelp,
  previousFinished,
  resultCopy,
  type QuickTool,
} from './stress-model'

type Step = 'measure' | 'vent' | 'calm' | 'task' | 'remeasure' | 'result'
const FULL_FLOW: readonly Step[] = [
  'measure',
  'vent',
  'calm',
  'task',
  'remeasure',
]
// "Cứu nguy 2 phút": measure, the tool at once, measure again.
const QUICK_FLOW: readonly Step[] = ['measure', 'calm', 'remeasure']
const STEP_NAME: Record<Exclude<Step, 'result'>, string> = {
  measure: 'Đo',
  vent: 'Xả',
  calm: 'Hạ nhiệt',
  task: 'Gỡ một việc',
  remeasure: 'Đo lại',
}
const EASE = [0.16, 1, 0.3, 1] as const

type Outcome = Readonly<{
  before: number
  after: number
  previous: (CompanionStressSession & { after: number }) | null
}>

function Result({
  outcome,
  saved,
  headingRef,
  canOffer,
  onStartChapter,
  onAgain,
}: Readonly<{
  outcome: Outcome
  saved: 'pending' | 'ok' | 'failed'
  headingRef: React.Ref<HTMLHeadingElement>
  /** No open 7-day chặng yet (and the state has loaded). */
  canOffer: boolean
  onStartChapter: (items: number[]) => Promise<boolean>
  onAgain: () => void
}>) {
  const { before, after, previous } = outcome
  const help = needsHelp(before, after)
  const copy = resultCopy(before, after)
  const [view, setView] = useState<'result' | 'who5' | 'started' | 'later'>(
    'result',
  )
  const offer = canOffer && !help && view === 'result'
  if (view === 'who5')
    return (
      <Who5Form
        headingRef={headingRef}
        title="Trước khi bắt đầu"
        onLater={() => setView('later')}
        onSubmit={async (items) => {
          const ok = await onStartChapter(items)
          if (ok) setView('started')
          return ok
        }}
      />
    )
  if (view === 'started') return <ChapterStarted headingRef={headingRef} />
  return (
    <div className={styles.step}>
      <StepHeading headingRef={headingRef}>Đây là lần này của bạn.</StepHeading>
      <Figures
        before={before}
        after={after}
        still={help}
        label="Mức căng lúc đầu và bây giờ"
      />
      <p className={styles.resultLine}>{copy.text}</p>
      {copy.action && (
        <div className={styles.actions}>
          <Link className={styles.link} href={copy.action.href}>
            {copy.action.label}
          </Link>
        </div>
      )}
      {help && (
        <div className={styles.help}>
          <p>Nếu đang quá sức, có người trực ngay bây giờ.</p>
          <div className={styles.actions}>
            <Link className={styles.link} href="/safety-directory">
              Tôi cần hỗ trợ ngay
            </Link>
          </div>
        </div>
      )}
      {previous && (
        <p className={styles.quiet}>
          Lần trước: {previous.before} → {previous.after}
          {previous.tool && previous.tool in TOOL_LABEL
            ? ` · ${TOOL_LABEL[previous.tool]}`
            : ''}
        </p>
      )}
      <div role="status">
        {saved === 'failed' && (
          <p className={styles.quiet}>Lần này chưa lưu được.</p>
        )}
      </div>
      {offer && (
        <ChapterOffer
          onStart={() => setView('who5')}
          onLater={() => setView('later')}
        />
      )}
      <div className={styles.actions}>
        <Link
          className={`${offer ? styles.link : styles.primary} ${styles.press}`}
          href="/dashboard"
        >
          Về trang chủ
        </Link>
        <button
          type="button"
          className={`${styles.link} ${styles.press}`}
          onClick={onAgain}
        >
          Làm thêm một lần
        </button>
      </div>
    </div>
  )
}

/**
 * Gỡ stress session: measure, vent (local only), calm the body for a minute, one small task, measure again, see the
 * change. Saving never blocks the user: the session is created when the first level is set and finished at the end,
 * and a failure only adds one quiet line to the result.
 */
export function StressSession({
  initialTool,
  quick,
}: Readonly<{ initialTool: QuickTool | null; quick: boolean }>) {
  const accountId = useMamAccountId()
  const {
    state,
    createStressSession,
    updateStressSession,
    createCommitment,
    patch,
  } = useCompanionState(accountId)
  const reduced = useReducedMotion() ?? false
  const flow = quick && initialTool ? QUICK_FLOW : FULL_FLOW
  const [step, setStep] = useState<Step>('measure')
  const [before, setBefore] = useState<number | null>(null)
  const [after, setAfter] = useState<number | null>(null)
  const [factors, setFactors] = useState<CompanionStressFactor[]>([])
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [saved, setSaved] = useState<'pending' | 'ok' | 'failed'>('pending')
  const session = useRef<Promise<CompanionStressSession | null> | null>(null)
  const tool = useRef<QuickTool | null>(initialTool)
  const run = useRef(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const touched = useRef(false)

  // A new step takes focus on its heading so a keyboard or screen-reader user lands on it, not on the old button.
  useEffect(() => {
    if (!touched.current) return void (touched.current = true)
    heading.current?.focus({ preventScroll: true })
  }, [step])

  const go = (from: Step) => setStep(flow[flow.indexOf(from) + 1] ?? 'result')

  const start = () => {
    if (before === null) return
    run.current += 1
    session.current = createStressSession({
      localDate: localToday(),
      before,
      factors,
      ...(quick && initialTool ? { tool: initialTool } : {}),
    })
    go('measure')
  }

  const finish = () => {
    if (before === null || after === null) return
    const mine = run.current
    const result: Outcome = {
      before,
      after,
      previous: previousFinished(state?.sessions ?? [], null),
    }
    setOutcome(result)
    setSaved('pending')
    setStep('result')
    void (async () => {
      const made = await session.current
      const updated = made
        ? await updateStressSession(made.id, {
            after,
            ...(tool.current ? { tool: tool.current } : {}),
          })
        : null
      if (run.current !== mine) return
      setSaved(updated ? 'ok' : 'failed')
      if (!updated) return
      // Only a confirmed save reaches Mầm, and only the direction: never a level or the vented text.
      if (after > before)
        dispatchMamEvent({ type: 'stress-done', change: 'HIGHER' })
      else if (before - after >= 2 && !needsHelp(before, after))
        dispatchMamEvent({ type: 'stress-done', change: 'LOWER' })
    })()
  }

  const again = () => {
    run.current += 1
    session.current = null
    tool.current = initialTool
    setBefore(null)
    setAfter(null)
    setFactors([])
    setOutcome(null)
    setStep('measure')
  }

  const position = flow.indexOf(step)
  return (
    <section className={styles.page} aria-label="Gỡ căng cùng Mầm">
      <div className={`${styles.progress} ${styles.rise}`}>
        {step !== 'result' && position >= 0 && (
          <>
            <span className={styles.progressCount}>
              {position + 1}/{flow.length}
            </span>
            <span>{STEP_NAME[step]}</span>
          </>
        )}
      </div>
      <div
        className={`${styles.stage} ${styles.rise}`}
        style={{ '--rise-i': 1 } as React.CSSProperties}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, y: reduced ? 0 : 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: 0.24, ease: EASE }}
          >
            {step === 'measure' && (
              <MeasureStep
                headingRef={heading}
                title="Giờ bạn đang căng cỡ nào?"
                action="Tiếp"
                value={before}
                onChange={setBefore}
                factors={factors}
                onFactors={setFactors}
                onNext={start}
              />
            )}
            {step === 'vent' && (
              <VentStep
                headingRef={heading}
                reduced={reduced}
                onDone={() => go('vent')}
              />
            )}
            {step === 'calm' && (
              <CalmStep
                headingRef={heading}
                initialTool={initialTool}
                started={quick && initialTool !== null}
                onDone={(used) => {
                  tool.current = used
                  go('calm')
                }}
              />
            )}
            {step === 'task' && (
              <TaskStep
                headingRef={heading}
                createCommitment={createCommitment}
                onNext={() => go('task')}
              />
            )}
            {step === 'remeasure' && (
              <MeasureStep
                headingRef={heading}
                title="Giờ thì sao?"
                action="Xem kết quả"
                value={after}
                onChange={setAfter}
                onNext={finish}
              />
            )}
            {step === 'result' && outcome && (
              <Result
                outcome={outcome}
                saved={saved}
                headingRef={heading}
                canOffer={
                  state !== null &&
                  activeStressChapter(state.chapters, localToday()) === null
                }
                onStartChapter={async (who5Start) =>
                  (await patch({
                    chapter: {
                      startedOn: localToday(),
                      kind: 'STRESS',
                      who5Start,
                    },
                  })) !== null
                }
                onAgain={again}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  )
}
