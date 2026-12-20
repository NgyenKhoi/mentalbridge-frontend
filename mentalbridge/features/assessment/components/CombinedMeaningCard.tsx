'use client'

import Link from 'next/link'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  FileText,
  History,
  Info,
  LoaderCircle,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'

import { Disclosure } from '@/components/ui/Disclosure'
import type {
  AnonymousCombinedScreeningMeaning,
  CombinedScreeningMeaning,
  ScreeningLevel,
} from '@/features/assessment/api/care-contract'
import { MAM_ASSET } from '@/features/mam/mam-contract'
import { useMamSuppress } from '@/features/mam/mam-suppression'
import { ensureCurrentSupportGuide } from '@/features/support-guide/api/browser-support-guide'

import {
  computeRingDashoffset,
  computeSegmentedScorePercent,
  scaleBands,
} from './severity-scale'

import './combined-meaning-card.css'

const levelLabels: Record<ScreeningLevel, string> = {
  MINIMAL: 'Tối thiểu',
  MILD: 'Nhẹ',
  MODERATE: 'Trung bình',
  MODERATELY_SEVERE: 'Khá nặng',
  SEVERE: 'Nặng',
}
const levelRanges: Record<ScreeningLevel, string> = {
  MINIMAL: '0–4',
  MILD: '5–9',
  MODERATE: '10–14',
  MODERATELY_SEVERE: '15–19',
  SEVERE: '20–27',
}
const completedAtFormat = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
})

const levelClass = (evidence: CombinedScreeningMeaning['evidence'][number]) =>
  evidence.screeningLevel.toLowerCase().replaceAll('_', '-')

// Plain-language band and its score; what the band means and the answers behind it come from Care as written.
export function SeverityBand({
  evidence,
  heading: BandHeading,
}: Readonly<{
  evidence: CombinedScreeningMeaning['evidence'][number]
  heading: 'h2' | 'h3'
}>) {
  const isPhq9 = evidence.instrument === 'PHQ9'
  const maximum = isPhq9 ? 27 : 21
  const activeBand =
    evidence.screeningLevel === 'MINIMAL'
      ? 0
      : evidence.screeningLevel === 'MILD'
        ? 1
        : evidence.screeningLevel === 'MODERATE'
          ? 2
          : 3
  // The final visual group spans two PHQ-9 bands. The exact classification
  // remains in the badge and expanded score details, from Care.
  const bands = scaleBands(evidence.instrument)
  const markerLeft = computeSegmentedScorePercent(evidence.totalScore, bands)
  const frequentTitle = 'Ghi nhận thường xuyên'
  const answers = (
    [
      [frequentTitle, evidence.answerHighlights?.frequent ?? []],
      ['Không ghi nhận', evidence.answerHighlights?.fine ?? []],
    ] as const
  ).filter(([, labels]) => labels.length > 0)
  // Care omits "vài ngày" answers; with item 9 negative, a score above 0 and no frequent label means only those remain.
  const onlySomeDays =
    evidence.answerHighlights !== undefined &&
    evidence.answerHighlights.frequent.length === 0 &&
    evidence.totalScore > 0 &&
    evidence.safetyStatus !== 'POSITIVE_SAFETY_SCREEN'
  return (
    <section
      className={`combined-meaning-score instrument-${evidence.instrument.toLowerCase()} level-${levelClass(evidence)}`}
      aria-labelledby={`combined-${evidence.instrument}-title`}
    >
      <header>
        <div className="combined-meaning-score-name">
          <BandHeading id={`combined-${evidence.instrument}-title`}>
            {isPhq9 ? 'Dấu hiệu trầm cảm' : 'Dấu hiệu lo âu'}
          </BandHeading>
          <div className="combined-meaning-code">
            {isPhq9 ? 'PHQ-9' : 'GAD-7'}
          </div>
        </div>
        <div className="combined-meaning-readout">
          <strong>
            {evidence.totalScore}/{maximum}
            <span className="combined-meaning-unit"> điểm</span>
          </strong>
          <div className="combined-meaning-level">
            <span className="combined-meaning-level-dot" aria-hidden="true" />
            Mức {levelLabels[evidence.screeningLevel].toLowerCase()}
          </div>
        </div>
      </header>
      <div
        className="combined-meaning-scale"
        style={{ '--marker-left': `${markerLeft}%` } as CSSProperties}
      >
        <div className="combined-meaning-marker" aria-hidden="true">
          <div className="combined-meaning-marker-pin">
            <div className="combined-meaning-marker-value">
              {evidence.totalScore}
            </div>
          </div>
        </div>
        <div className="combined-meaning-scale-bars" aria-hidden="true">
          {bands.map(({ label }, index) => (
            <span
              className={
                index === activeBand
                  ? 'is-active'
                  : index < activeBand
                    ? 'is-passed'
                    : undefined
              }
              key={label}
            />
          ))}
        </div>
        <ol className="combined-meaning-scale-labels" aria-label="Các mức">
          {bands.map(({ label, range }, index) => (
            <li
              className={index === activeBand ? 'is-active' : undefined}
              aria-current={index === activeBand ? 'true' : undefined}
              key={label}
            >
              {label} <small>({range})</small>
            </li>
          ))}
        </ol>
      </div>
      {evidence.bandExplanation && (
        <p className="combined-meaning-explanation">
          {evidence.bandExplanation}
        </p>
      )}
      {(onlySomeDays || answers.length > 0) && (
        <div className="combined-meaning-signal-grid">
          {onlySomeDays && (
            <div className="combined-meaning-signals is-frequent">
              <div className="combined-meaning-signals-title">
                <CircleAlert aria-hidden="true" />
                {frequentTitle}
              </div>
              <p>
                Chưa có dấu hiệu nào lặp lại hơn một nửa số ngày, nhưng có dấu
                hiệu xuất hiện vài ngày.
              </p>
            </div>
          )}
          {answers.map(([title, labels], index) => {
            const isFrequent = title === frequentTitle
            const Icon = isFrequent ? CircleAlert : CircleCheck
            return (
              <div
                className={`combined-meaning-signals ${isFrequent ? 'is-frequent' : 'is-fine'}`}
                key={title}
              >
                {/* A div, not a strong: the shell forces strong text to ink, which would lose the box tone. */}
                <div
                  className="combined-meaning-signals-title"
                  id={`combined-${evidence.instrument}-answers-${index}`}
                >
                  <Icon aria-hidden="true" />
                  {title}
                </div>
                <ul
                  aria-labelledby={`combined-${evidence.instrument}-answers-${index}`}
                >
                  {labels.map((label) => (
                    <li key={label}>{label}</li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

/** Hero ring: the visual twin of the score card below (same numbers and level), so it stays out of the reading order. */
function ScoreRing({
  evidence,
}: Readonly<{ evidence: CombinedScreeningMeaning['evidence'][number] }>) {
  const isPhq9 = evidence.instrument === 'PHQ9'
  const maximum = isPhq9 ? 27 : 21
  return (
    <div
      className={`combined-meaning-ring instrument-${evidence.instrument.toLowerCase()} level-${levelClass(evidence)}`}
      style={
        {
          '--ring-offset': computeRingDashoffset(evidence.totalScore, maximum),
        } as CSSProperties
      }
    >
      <div className="combined-meaning-ring-dial">
        <svg viewBox="0 0 56 56" aria-hidden="true">
          <circle
            className="combined-meaning-ring-track"
            cx="28"
            cy="28"
            r="22"
          />
          <circle
            className="combined-meaning-ring-fill"
            cx="28"
            cy="28"
            r="22"
            pathLength="100"
          />
        </svg>
        <div className="combined-meaning-ring-value">
          {evidence.totalScore}
          <span>/{maximum}</span>
        </div>
      </div>
      <div className="combined-meaning-ring-name">
        {isPhq9 ? 'Trầm cảm' : 'Lo âu'}
      </div>
    </div>
  )
}

export function CombinedMeaningCard({
  meaning,
  historical = false,
  headingLevel = 'h1',
  showHistoryNavigation = true,
  onRestart,
  restarting = false,
  afterActions,
  ensureLatestGuide = false,
}: Readonly<{
  /** The anonymous draft carries no saved ids, so it never offers saved-Guide, history or resource actions. */
  meaning: CombinedScreeningMeaning | AnonymousCombinedScreeningMeaning
  historical?: boolean
  /** This is the latest completed screening: prepare its Guide here when none is saved yet. */
  ensureLatestGuide?: boolean
  headingLevel?: 'h1' | 'h2'
  showHistoryNavigation?: boolean
  onRestart?: () => void
  restarting?: boolean
  /** Rendered right under the actions, for example a restart confirmation. */
  afterActions?: ReactNode
}>) {
  const Heading = headingLevel
  const saved = 'supportEvaluationId' in meaning ? meaning : null
  // The Guide follows the latest screening, so a latest result without one prepares it in place.
  const needsGuide = ensureLatestGuide && !!saved && !saved.supportGuideId
  const [attempt, setAttempt] = useState(0)
  const [outcome, setOutcome] = useState<{
    attempt: number
    guideId?: string
  } | null>(null)
  useEffect(() => {
    if (!needsGuide) return
    let active = true
    ensureCurrentSupportGuide().then(
      (guide) =>
        active && setOutcome({ attempt, guideId: guide.supportGuideId }),
      () => active && setOutcome({ attempt }),
    )
    return () => {
      active = false
    }
  }, [needsGuide, attempt])
  const settled = outcome?.attempt === attempt
  const preparing = needsGuide && !settled
  const guideId = saved?.supportGuideId ?? (settled ? outcome.guideId : null)
  // After "Tạo gợi ý" the clicked button unmounts, so focus follows the retry: status while
  // preparing, then the new Guide link (or the retry button on failure) unless the user moved away.
  const articleRef = useRef<HTMLElement>(null)
  const statusRef = useRef<HTMLElement>(null)
  const guideLinkRef = useRef<HTMLAnchorElement>(null)
  const retryRef = useRef<HTMLButtonElement>(null)
  const retryFocus = useRef(false)
  useEffect(() => {
    if (!retryFocus.current) return
    if (preparing) return statusRef.current?.focus()
    retryFocus.current = false
    const active = document.activeElement
    if (
      active &&
      active !== document.body &&
      !articleRef.current?.contains(active)
    )
      return
    ;(guideLinkRef.current ?? retryRef.current)?.focus()
  }, [preparing])
  const occurredAt = saved
    ? (saved.episodeCompletedAt ?? saved.evaluatedAt)
    : ''
  const isSafety = meaning.presentationPriority === 'SAFETY'
  // Safety never shares the screen with Mầm (care-support-and-intervention-policy.md:63-67).
  useMamSuppress(isSafety, 'hide')
  const SubHeading = isSafety || headingLevel === 'h2' ? 'h3' : 'h2'
  const professional = meaning.presentationPriority === 'PROFESSIONAL_SUPPORT'
  const urgentProfessional = meaning.evidence.some(
    (item) =>
      item.screeningLevel === 'MODERATELY_SEVERE' ||
      item.screeningLevel === 'SEVERE',
  )
  const purposeLabel =
    saved?.episodePurpose === 'REASSESSMENT'
      ? 'Đánh giá lại'
      : saved?.episodePurpose === 'INITIAL_CHECK'
        ? 'Bài sàng lọc'
        : 'Kết quả sàng lọc'
  // A current reassessment continues only to its own saved Guide, never the initial-check one.
  const continuesToGuide =
    !historical &&
    !!saved &&
    (saved.episodePurpose === 'INITIAL_CHECK' || !!guideId)
  const currentGuideHref = guideId
    ? `/support-guides/${guideId}`
    : '/support-guides'
  const guideHref =
    guideId && saved
      ? `/support-guides/${guideId}?from=screening-history&resultEvaluationId=${saved.supportEvaluationId}`
      : undefined

  return (
    <article
      ref={articleRef}
      data-page-motion="off"
      className={`combined-meaning priority-${meaning.presentationPriority.toLowerCase()}`}
      aria-labelledby="combined-meaning-title"
    >
      {historical && showHistoryNavigation && (
        <div className="combined-meaning-history-bar">
          <Link href="/assessments">
            <ArrowLeft aria-hidden="true" />
            Quay lại lịch sử sàng lọc
          </Link>
        </div>
      )}

      {isSafety && (
        <section
          className={`combined-meaning-safety${historical ? ' combined-meaning-safety-historical' : ''}`}
          aria-labelledby="combined-safety-title"
        >
          <div className="combined-meaning-safety-icon">
            <ShieldCheck aria-hidden="true" />
          </div>
          <div>
            <Heading id="combined-safety-title">
              {historical
                ? 'Thông tin an toàn của lần sàng lọc này'
                : 'Xem hướng dẫn an toàn và tìm hỗ trợ trực tiếp'}
            </Heading>
            {historical && (
              <p>
                Hướng dẫn dưới đây gắn với câu trả lời của lần sàng lọc đã lưu,
                không khẳng định tình trạng hiện tại của bạn.
              </p>
            )}
            <p>{meaning.safetyGuidance}</p>
            <p>
              MentalBridge không cung cấp ứng cứu khẩn cấp, không giám sát 24/7
              và không tự động liên hệ người khác.
            </p>
            <Link
              className="combined-meaning-primary"
              href={
                historical
                  ? '/safety-directory'
                  : '/safety-directory?trigger=positive-item-9'
              }
            >
              {historical
                ? 'Nếu bạn cần hỗ trợ ngay'
                : 'Xem hỗ trợ trong khu vực'}{' '}
              <ArrowRight aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      <div className="combined-meaning-body">
        <section className="combined-meaning-hero" data-surface="dark">
          <div className="combined-meaning-hero-copy">
            {historical && (
              <p className="combined-meaning-context">
                <span>
                  <CalendarDays aria-hidden="true" />
                  <span>{purposeLabel}</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={occurredAt}>
                    {completedAtFormat.format(new Date(occurredAt))}
                  </time>
                </span>
              </p>
            )}
            {!historical && saved && (
              <p className="combined-meaning-context combined-meaning-done">
                <span>
                  <CircleCheck aria-hidden="true" />
                  Đã lưu kết quả {purposeLabel.toLowerCase()}
                </span>
              </p>
            )}
            {isSafety ? (
              <h2
                id="combined-meaning-title"
                className="combined-meaning-title"
              >
                {historical
                  ? 'Kết quả đã lưu của lần sàng lọc này'
                  : 'Kết quả hai bài sàng lọc của bạn'}
              </h2>
            ) : (
              <Heading
                id="combined-meaning-title"
                className="combined-meaning-title"
              >
                {meaning.baseMeaning.text}
              </Heading>
            )}
            <p className="combined-meaning-disclaimer">
              <Info aria-hidden="true" />
              {historical
                ? 'Phản ánh câu trả lời trong 14 ngày trước thời điểm làm bài, không phải chẩn đoán y khoa.'
                : 'Dựa trên câu trả lời trong 14 ngày qua, không phải chẩn đoán y khoa.'}
            </p>
          </div>
          <div className="combined-meaning-rings" aria-hidden="true">
            {meaning.evidence.map((item) => (
              <ScoreRing evidence={item} key={item.assessmentId} />
            ))}
          </div>
        </section>

        <div
          className="combined-meaning-scores"
          role="group"
          aria-label="Hai kết quả riêng"
        >
          {meaning.evidence.map((item) => (
            <SeverityBand
              evidence={item}
              heading={SubHeading}
              key={item.assessmentId}
            />
          ))}
        </div>

        <div className={`combined-meaning-guide${isSafety ? ' is-plain' : ''}`}>
          {preparing && (
            <aside
              className="combined-meaning-guide-status"
              role="status"
              ref={statusRef}
              tabIndex={-1}
            >
              <LoaderCircle
                className="combined-meaning-spin"
                aria-hidden="true"
              />
              <p>Đang chuẩn bị gợi ý từ lần sàng lọc này…</p>
            </aside>
          )}
          {!preparing && !guideHref && !continuesToGuide && saved && (
            <aside className="combined-meaning-guide-status" role="note">
              <Info aria-hidden="true" />
              <p>
                <strong>Lần sàng lọc này chưa có gợi ý đã lưu.</strong> Bạn có
                thể xem các lựa chọn hỗ trợ hiện tại bên dưới.
                {needsGuide && (
                  <>
                    {' '}
                    <button
                      className="combined-meaning-quiet"
                      type="button"
                      ref={retryRef}
                      onClick={() => {
                        retryFocus.current = true
                        setAttempt((value) => value + 1)
                      }}
                    >
                      Tạo gợi ý
                    </button>
                  </>
                )}
              </p>
            </aside>
          )}
          {!isSafety && (
            <div className="combined-meaning-next">
              {/* Static pose of the house Mầm; this card never animates her and shows no pose on a safety result. */}
              <div className="combined-meaning-mam" aria-hidden="true">
                {/* eslint-disable-next-line @next/next/no-img-element -- static SVG; next/image adds nothing here. */}
                <img
                  src={MAM_ASSET.fallbackSrc}
                  alt=""
                  width={56}
                  height={56}
                  draggable={false}
                />
              </div>
              <div className="combined-meaning-next-copy">
                {professional && (
                  <SubHeading className="combined-meaning-next-title">
                    {urgentProfessional
                      ? 'Nên sớm trao đổi với chuyên gia'
                      : 'Trao đổi với chuyên gia khi bạn sẵn sàng'}
                  </SubHeading>
                )}
                <p>{meaning.nextStep.text}</p>
              </div>
            </div>
          )}
          <div className="combined-meaning-actions">
            {continuesToGuide && (
              <Link
                className={
                  isSafety
                    ? 'combined-meaning-secondary'
                    : 'combined-meaning-primary'
                }
                href={currentGuideHref}
                ref={guideLinkRef}
              >
                Tiếp tục xem gợi ý hỗ trợ <ArrowRight aria-hidden="true" />
              </Link>
            )}
            {!isSafety && professional && (
              <Link
                className={
                  continuesToGuide
                    ? 'combined-meaning-secondary'
                    : 'combined-meaning-primary'
                }
                href="/specialists"
              >
                {historical
                  ? 'Tìm chuyên gia hiện tại'
                  : saved
                    ? 'Xem chuyên gia'
                    : 'Đăng nhập để xem chuyên gia'}{' '}
                <ArrowRight aria-hidden="true" />
              </Link>
            )}
            {historical && guideHref && (
              <Link
                className={
                  professional || isSafety
                    ? 'combined-meaning-secondary'
                    : 'combined-meaning-primary'
                }
                href={guideHref}
                ref={guideLinkRef}
              >
                {isSafety ? 'Xem gợi ý an toàn đã lưu' : 'Xem gợi ý đã lưu'}{' '}
                <ArrowRight aria-hidden="true" />
              </Link>
            )}
            {!guideHref && !isSafety && !continuesToGuide && saved && (
              <Link
                className={
                  professional
                    ? 'combined-meaning-secondary'
                    : 'combined-meaning-primary'
                }
                href="/resources"
              >
                <BookOpen aria-hidden="true" />
                Xem tài nguyên hiện tại
              </Link>
            )}
          </div>
          {!historical && saved && (
            <div className="combined-meaning-utility">
              <Link className="combined-meaning-quiet" href="/assessments">
                <History aria-hidden="true" />
                Xem lịch sử sàng lọc
              </Link>
              {onRestart && (
                <button
                  className="combined-meaning-quiet"
                  type="button"
                  onClick={onRestart}
                  disabled={restarting}
                  aria-busy={restarting}
                  aria-expanded={Boolean(afterActions)}
                >
                  <RotateCcw aria-hidden="true" />
                  {restarting ? 'Đang chuẩn bị…' : 'Làm lại bài sàng lọc'}
                </button>
              )}
            </div>
          )}
          {afterActions}
        </div>
        <div className="combined-meaning-disclosures">
          <Disclosure
            className="combined-meaning-more"
            contentClassName="combined-meaning-more-body"
            summaryLabel={
              isSafety ? 'Điều cần biết về kết quả này' : 'Vì sao có gợi ý này?'
            }
            summary={
              <span>
                <span className="combined-meaning-more-icon">
                  <Info aria-hidden="true" />
                </span>
                {isSafety
                  ? 'Điều cần biết về kết quả này'
                  : 'Vì sao có gợi ý này?'}
              </span>
            }
          >
            {!isSafety && <p>{meaning.baseMeaning.rationale}</p>}
            <p>{meaning.nextStep.boundary}</p>
          </Disclosure>
          <Disclosure
            className="combined-meaning-more"
            contentClassName="combined-meaning-more-body"
            summaryLabel="Xem chi tiết điểm số và giới hạn công cụ"
            summary={
              <span>
                <span className="combined-meaning-more-icon">
                  <FileText aria-hidden="true" />
                </span>
                Xem chi tiết điểm số và giới hạn công cụ
              </span>
            }
          >
            <div className="combined-meaning-detail-scores">
              {meaning.evidence.map((item) => (
                <div key={item.assessmentId}>
                  <strong>
                    {item.instrument === 'PHQ9' ? 'PHQ-9' : 'GAD-7'}
                  </strong>
                  <span>
                    {item.totalScore}/{item.instrument === 'PHQ9' ? 27 : 21}{' '}
                    điểm · {levelLabels[item.screeningLevel]}
                  </span>
                  <p>
                    {item.instrument === 'GAD7' &&
                    item.screeningLevel === 'SEVERE'
                      ? '15–21'
                      : levelRanges[item.screeningLevel]}{' '}
                    điểm
                  </p>
                </div>
              ))}
            </div>
            <p>{meaning.disclaimer}</p>
          </Disclosure>
        </div>
      </div>
      {!isSafety && !professional && saved && (
        <aside className="combined-meaning-reassurance">
          <ShieldCheck aria-hidden="true" />
          <p>
            Nếu bạn không yên tâm về tình trạng của mình, bạn có thể chủ động
            trao đổi với chuyên gia tâm lý.
          </p>
          <Link href="/specialists">
            Tìm chuyên gia <ArrowRight aria-hidden="true" />
          </Link>
        </aside>
      )}
    </article>
  )
}
