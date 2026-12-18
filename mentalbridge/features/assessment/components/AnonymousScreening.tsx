'use client'

import Link from 'next/link'
import { ArrowRight, Info, RotateCcw, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { Disclosure } from '@/components/ui/Disclosure'
import type { Instrument } from '@/features/assessment/api/care-contract'
import {
  clearAnonymousAssessmentSession,
  getAnonymousCombinedMeaning,
  type AssessmentView,
} from '@/features/assessment/api/browser-care'
import type { AnonymousCombinedScreeningMeaning } from '@/features/assessment/api/care-contract'
import { savePendingAnonymousClaim } from '@/features/assessment/api/anonymous-claim'
import { ScreeningRiverStage } from '@/features/initial-check/components/screening-river/ScreeningRiverStage'
import { isCalmMode } from '@/features/initial-check/components/screening-river/river-mam-cues'
import { useReactiveReducedMotion } from '@/lib/animations/use-reduced-motion'
import AssessmentFlow, {
  screeningMeanings,
  type AssessmentProgress,
} from './AssessmentFlow'
import { CombinedMeaningCard, SeverityBand } from './CombinedMeaningCard'

import './combined-meaning-card.css'
import './anonymous-screening.css'

type Choice = Instrument | 'BOTH'

const choices: ReadonlyArray<{ value: Choice; label: string; hint: string }> = [
  {
    value: 'BOTH',
    label: 'Cả hai bài (nên chọn)',
    hint: 'Tâm trạng và lo âu · 16 câu',
  },
  { value: 'PHQ9', label: 'Tâm trạng', hint: 'Bài PHQ-9 · 9 câu' },
  { value: 'GAD7', label: 'Lo âu', hint: 'Bài GAD-7 · 7 câu' },
]
const names: Record<Instrument, string> = { PHQ9: 'PHQ-9', GAD7: 'GAD-7' }
const order: readonly Instrument[] = ['PHQ9', 'GAD7']
// Each instrument's first station on the screening river (PHQ-9 has 9 questions, GAD-7 has 7).
const riverStart: Record<Instrument, number> = { PHQ9: 0, GAD7: 9 }
const riverCount: Record<Instrument, number> = { PHQ9: 9, GAD7: 7 }
const noop = () => undefined

function Actions({
  missing,
  onAddOther,
  onRestart,
}: Readonly<{
  missing?: Instrument
  onAddOther: () => void
  onRestart: () => void
}>) {
  return (
    <>
      <div className="combined-meaning-actions">
        <Link className="combined-meaning-secondary" href="/safety-directory">
          Tôi cần hỗ trợ ngay
        </Link>
      </div>
      <section
        className="anonymous-next"
        aria-labelledby="anonymous-next-title"
      >
        <h2 id="anonymous-next-title">Bước tiếp theo</h2>
        <p>
          Kết quả này chưa được lưu. Tạo tài khoản để giữ lại và xem lại sau.
        </p>
        <div className="anonymous-next-actions">
          <Link
            className="combined-meaning-primary"
            href="/register"
            onClick={() => savePendingAnonymousClaim()}
          >
            Tạo tài khoản để lưu kết quả
          </Link>
          <Link
            className="combined-meaning-quiet"
            href="/login"
            onClick={() => savePendingAnonymousClaim()}
          >
            Đăng nhập
          </Link>
        </div>
      </section>
      <div className="combined-meaning-utility">
        {missing && (
          <button
            className="combined-meaning-quiet"
            type="button"
            onClick={onAddOther}
          >
            Làm thêm bài {names[missing]}
          </button>
        )}
        <button
          className="combined-meaning-quiet"
          type="button"
          onClick={onRestart}
        >
          <RotateCcw aria-hidden="true" />
          Làm lại từ đầu
        </button>
        <Link className="combined-meaning-quiet" href="/">
          Về trang chủ
        </Link>
      </div>
    </>
  )
}

// Two separate results; `combinedNote` says why Care's combined meaning is not shown (yet).
function Result({
  results,
  combinedNote,
  onAddOther,
  onRestart,
}: Readonly<{
  results: AssessmentView[]
  combinedNote?: string
  onAddOther: () => void
  onRestart: () => void
}>) {
  const sorted = order.flatMap((instrument) =>
    results.filter((item) => item.instrument === instrument),
  )
  const missing = order.find((i) => !sorted.some((r) => r.instrument === i))
  const positive = sorted.some(
    (item) => item.result.safetyStatus === 'POSITIVE_SAFETY_SCREEN',
  )
  const limitation =
    screeningMeanings[sorted[0].instrument][sorted[0].result.screeningLevel]
      .limitation

  return (
    <article
      className="combined-meaning"
      data-page-motion="off"
      aria-labelledby="anonymous-result-title"
    >
      {positive && (
        <section
          className="combined-meaning-safety"
          aria-labelledby="anonymous-safety-title"
        >
          <div className="combined-meaning-safety-icon">
            <ShieldCheck aria-hidden="true" />
          </div>
          <div>
            <h2 id="anonymous-safety-title">Có câu trả lời cần bạn lưu ý</h2>
            <p>Bạn có thể xem các thông tin hỗ trợ trong khu vực của mình.</p>
            <Link
              className="combined-meaning-primary"
              href="/safety-directory?trigger=positive-item-9"
            >
              Xem hỗ trợ trong khu vực <ArrowRight aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      <section className="combined-meaning-summary">
        <h1 id="anonymous-result-title" className="combined-meaning-title">
          {sorted.length > 1
            ? 'Kết quả hai bài sàng lọc của bạn'
            : `Kết quả bài ${names[sorted[0].instrument]} của bạn`}
        </h1>
        <div className="combined-meaning-result">
          <div
            className="combined-meaning-scores"
            role="group"
            aria-label="Kết quả từng bài"
          >
            {sorted.map((item) => (
              <div className="anonymous-screening-item" key={item.assessmentId}>
                <SeverityBand
                  heading="h2"
                  evidence={{
                    assessmentId: item.assessmentId,
                    instrument: item.instrument,
                    questionnaireVersion: item.questionnaireVersion,
                    scoringVersion: item.result.scoringVersion,
                    totalScore: item.result.totalScore,
                    screeningLevel: item.result.screeningLevel,
                    safetyStatus: item.result.safetyStatus,
                  }}
                />
                <p className="anonymous-screening-meaning">
                  {
                    screeningMeanings[item.instrument][
                      item.result.screeningLevel
                    ].text
                  }
                </p>
              </div>
            ))}
          </div>
          <p className="combined-meaning-disclaimer">
            <Info aria-hidden="true" />
            Dựa trên câu trả lời trong 14 ngày qua, không phải chẩn đoán y khoa.
          </p>
          {combinedNote && (
            <p className="combined-meaning-disclaimer" role="status">
              <Info aria-hidden="true" />
              {combinedNote}
            </p>
          )}
        </div>

        <Actions
          missing={missing}
          onAddOther={onAddOther}
          onRestart={onRestart}
        />
        <div className="combined-meaning-disclosures">
          <Disclosure
            summaryLabel="Điều cần biết về kết quả này"
            summary={
              <span>
                <Info aria-hidden="true" />
                Điều cần biết về kết quả này
              </span>
            }
          >
            <p>{limitation}</p>
            <p>
              MentalBridge không cung cấp dịch vụ ứng cứu khẩn cấp, không giám
              sát con người 24/7 và không tự động liên hệ bên thứ ba.
            </p>
          </Disclosure>
        </div>
      </section>
    </article>
  )
}

function Results({
  results,
  onAddOther,
  onRestart,
}: Readonly<{
  results: AssessmentView[]
  onAddOther: () => void
  onRestart: () => void
}>) {
  const [phq9, gad7] = order.map(
    (instrument) =>
      results.find((item) => item.instrument === instrument)?.assessmentId,
  )
  const [combined, setCombined] = useState<
    AnonymousCombinedScreeningMeaning | 'unavailable' | null
  >(null)
  // Care owns the combined meaning (never derived here); the two single results stay visible meanwhile.
  useEffect(() => {
    if (!phq9 || !gad7) return
    let active = true
    getAnonymousCombinedMeaning(phq9, gad7).then(
      (meaning) => active && setCombined(meaning),
      () => active && setCombined('unavailable'),
    )
    return () => {
      active = false
    }
  }, [phq9, gad7])

  if (combined && combined !== 'unavailable')
    return (
      <CombinedMeaningCard
        meaning={combined}
        afterActions={<Actions onAddOther={onAddOther} onRestart={onRestart} />}
      />
    )
  return (
    <Result
      results={results}
      combinedNote={
        phq9 && gad7
          ? combined === 'unavailable'
            ? 'Ý nghĩa chung của hai bài chưa hiển thị được lúc này. Hai kết quả riêng vẫn đúng như trên.'
            : 'Đang tổng hợp ý nghĩa chung của hai bài…'
          : undefined
      }
      onAddOther={onAddOther}
      onRestart={onRestart}
    />
  )
}

export default function AnonymousScreening() {
  const [pick, setPick] = useState<Choice>('BOTH')
  const [choice, setChoice] = useState<Choice | null>(null)
  const [results, setResults] = useState<AssessmentView[]>([])
  const [starting, setStarting] = useState(false)
  const [progress, setProgress] = useState<AssessmentProgress | null>(null)
  const reducedMotion = useReactiveReducedMotion()

  const start = async () => {
    setStarting(true)
    // A fresh run must not reopen an earlier result left in this browser session.
    await clearAnonymousAssessmentSession().catch(() => undefined)
    setResults([])
    setChoice(pick)
    setStarting(false)
  }
  const onProgress = useCallback(
    (value: AssessmentProgress) => setProgress(value),
    [],
  )
  const reset = () => {
    setChoice(null)
    setResults([])
    setProgress(null)
  }

  if (!choice) {
    return (
      <section
        className="care-questionnaire"
        aria-labelledby="anonymous-choose-title"
      >
        <header>
          <h1 id="anonymous-choose-title">Bạn muốn làm bài nào?</h1>
          <p>
            Không cần đăng nhập. Làm xong, bạn có thể tạo tài khoản để lưu kết
            quả.
          </p>
        </header>
        <fieldset className="care-question">
          <legend className="sr-only">Chọn bài sàng lọc</legend>
          <div className="care-options">
            {choices.map((option) => (
              <label
                key={option.value}
                className={pick === option.value ? 'selected' : ''}
              >
                <input
                  type="radio"
                  name="anonymous-screening-choice"
                  value={option.value}
                  checked={pick === option.value}
                  onChange={() => setPick(option.value)}
                />
                <i aria-hidden="true" />
                <span className="anonymous-screening-option">
                  <strong>{option.label}</strong>
                  <small>{option.hint}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <footer className="care-question-actions">
          <Link href="/" className="btn btn-ghost">
            Quay lại
          </Link>
          <button
            className="btn btn-primary"
            type="button"
            aria-busy={starting}
            onClick={() => void start()}
          >
            {starting ? 'Đang chuẩn bị…' : 'Bắt đầu'}
          </button>
        </footer>
      </section>
    )
  }

  const instruments = choice === 'BOTH' ? order : [choice]
  const next = instruments.find((i) => !results.some((r) => r.instrument === i))
  const live = next ? progress : null
  const stations = (instrument: Instrument) =>
    Array.from(
      { length: riverCount[instrument] },
      (_, i) => riverStart[instrument] + i,
    )

  // One questionnaire on its own frames only its reach: 9 or 7 stations, no bridge.
  const part = choice === 'BOTH' ? undefined : choice

  return (
    <div
      className="anonymous-screening"
      data-step={next ? 'questions' : 'result'}
    >
      {next ? (
        <>
          <div className="anonymous-screening-bar">
            <button
              className="combined-meaning-quiet"
              type="button"
              onClick={reset}
            >
              ← Chọn bài khác
            </button>
            {instruments.length > 1 && (
              <p>
                Bài {results.length + 1}/{instruments.length}
              </p>
            )}
          </div>
          <div className="anonymous-flow">
            <div className="anonymous-river" data-part={part}>
              <ScreeningRiverStage
                part={part}
                stepIndex={riverStart[next] + (live?.step ?? 0)}
                answered={[
                  ...results.flatMap((item) => stations(item.instrument)),
                  ...(live?.answered ?? []).map((i) => riverStart[next] + i),
                ]}
                calm={
                  isCalmMode(live?.item9) ||
                  results.some(
                    (item) =>
                      item.result.safetyStatus === 'POSITIVE_SAFETY_SCREEN',
                  )
                }
                submitting={live?.submitting ?? false}
                submitFailed={false}
                pickTick={live?.answered.length ?? 0}
                mamVisible
                reducedMotion={reducedMotion}
                finishing={
                  // The harbor sits on the GAD-7 reach; a PHQ-9-only map never shows it.
                  part !== 'PHQ9' &&
                  (live?.submitting ?? false) &&
                  next === instruments[instruments.length - 1]
                }
                startAtDock={choice === 'GAD7'}
                onCrossed={noop}
              />
            </div>
            <div className="anonymous-side">
              <AssessmentFlow
                key={next}
                onProgress={onProgress}
                mode="anonymous"
                instrument={next}
                returnHref="/"
                completionLabel={
                  instruments.length - results.length > 1
                    ? 'Sang bài tiếp theo'
                    : 'Xem kết quả'
                }
                onCompleted={(assessment) => {
                  setProgress(null)
                  setResults((current) => [...current, assessment])
                }}
              />
            </div>
          </div>
        </>
      ) : (
        <Results
          results={results}
          onRestart={reset}
          onAddOther={() => setChoice('BOTH')}
        />
      )}
    </div>
  )
}
