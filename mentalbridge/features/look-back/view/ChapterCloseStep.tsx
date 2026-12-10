import Link from 'next/link'
import { useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  CloudRain,
  Loader2,
  Sun,
  Waves,
  Wind,
} from 'lucide-react'
import { isAspectDimmed, toggleChangedAspect } from './lookBackLogic'
import {
  CHANGED_ASPECT_LABELS,
  CHANGED_ASPECT_ORDER,
  FEELING_LABELS,
  FEELING_ORDER,
  type ChangedAspect,
  type FeelingOption,
} from './look-back-view-model'
import styles from './ChapterCloseStep.module.css'

export interface ChapterCloseDraft {
  feeling: FeelingOption
  changedAspects: ChangedAspect[]
  helpfulContext: string
  difficultContext: string
}

interface ChapterCloseStepProps {
  chapterNumber: number
  dateRangeLabel: string
  initialValues?: {
    feeling: FeelingOption | null
    changedAspects: ChangedAspect[]
    helpfulContext?: string
    difficultContext?: string
  }
  isSaving?: boolean
  saveError?: string | null
  onDismissLater: () => void
  onSaveAndLater: (draft: ChapterCloseDraft) => void
  onContinueScreening: (draft: ChapterCloseDraft) => void
  expertHref: string
}

const MAX_CONTEXT_CHARS = 500

function renderFeelingMetaphor(option: FeelingOption) {
  switch (option) {
    case 'BETTER':
      return <Sun size={18} strokeWidth={1.75} aria-hidden="true" />
    case 'ABOUT_THE_SAME':
      return <Waves size={18} strokeWidth={1.75} aria-hidden="true" />
    case 'MORE_DIFFICULT':
      return <CloudRain size={18} strokeWidth={1.75} aria-hidden="true" />
    case 'UNSURE':
      return <Wind size={18} strokeWidth={1.75} aria-hidden="true" />
  }
}

function getBackdropToneClass(feeling: FeelingOption | null): string {
  switch (feeling) {
    case 'BETTER':
      return styles.toneBetter
    case 'ABOUT_THE_SAME':
      return styles.toneSame
    case 'MORE_DIFFICULT':
      return styles.toneDifficult
    case 'UNSURE':
      return styles.toneUnsure
    case null:
      return ''
  }
}

export function ChapterCloseStep({
  chapterNumber,
  dateRangeLabel,
  initialValues,
  isSaving = false,
  saveError = null,
  onDismissLater,
  onSaveAndLater,
  onContinueScreening,
  expertHref,
}: ChapterCloseStepProps) {
  const [feeling, setFeeling] = useState<FeelingOption | null>(
    initialValues?.feeling ?? null,
  )
  const [changedAspects, setChangedAspects] = useState<ChangedAspect[]>(
    initialValues?.changedAspects ?? [],
  )
  const [helpfulContext, setHelpfulContext] = useState(
    initialValues?.helpfulContext ?? '',
  )
  const [difficultContext, setDifficultContext] = useState(
    initialValues?.difficultContext ?? '',
  )
  const [notesOpen, setNotesOpen] = useState(
    Boolean(initialValues?.helpfulContext || initialValues?.difficultContext),
  )
  const [savingTarget, setSavingTarget] = useState<'next' | 'later' | null>(
    null,
  )

  const nonNothingSelectedCount = changedAspects.filter(
    (item) => item !== 'NOTHING_YET',
  ).length
  const reachedAspectLimit = nonNothingSelectedCount >= 2

  const canContinue = feeling !== null && !isSaving

  const buildDraft = (): ChapterCloseDraft | null => {
    if (!feeling) return null
    return {
      feeling,
      changedAspects,
      helpfulContext,
      difficultContext,
    }
  }

  return (
    <div className={`${styles.backdrop} ${getBackdropToneClass(feeling)}`}>
      <div className={styles.container}>
        {/* Top Step Bar */}
        <header className={styles.topBar}>
          <ol className={styles.steps} aria-label="Tiến trình khép chặng">
            <li className={styles.stepActive} aria-current="step">
              1 Cảm nhận
            </li>
            <li className={styles.stepSep} aria-hidden="true">
              ·
            </li>
            <li>2 Bài sàng lọc</li>
            <li className={styles.stepSep} aria-hidden="true">
              ·
            </li>
            <li>3 Chọn hướng tiếp</li>
          </ol>

          <button
            type="button"
            onClick={onDismissLater}
            disabled={isSaving}
            className={styles.laterTopButton}
          >
            Để sau
          </button>
        </header>

        {/* Chapter Context Header */}
        <div className={styles.headerBlock}>
          <h1 className={styles.heading}>Khép chặng {chapterNumber}</h1>
          <p className={styles.lead}>
            {dateRangeLabel} · Dành vài phút nhìn lại chặng vừa qua.
          </p>
        </div>

        {/* Single Quiet Washi Clearing Sheet */}
        <div className={styles.clearingSheet}>
          <section
            aria-labelledby="q1-heading"
            className={styles.questionBlock}
          >
            <div>
              <h2 id="q1-heading" className={styles.questionTitle}>
                Chặng vừa rồi, bạn cảm thấy thế nào so với lúc bắt đầu?
              </h2>
              <p className={styles.questionHint}>
                Chọn một trạng thái gần với cảm nhận của bạn nhất.
              </p>
            </div>

            <div
              role="radiogroup"
              aria-labelledby="q1-heading"
              aria-required="true"
              className={styles.radioList}
            >
              {FEELING_ORDER.map((option, index) => {
                const selected = feeling === option
                // Radio pattern: one tab stop (the checked option, else the first); arrows move and select.
                const tabStop = feeling === null ? index === 0 : selected
                return (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    tabIndex={tabStop ? 0 : -1}
                    onClick={() => setFeeling(option)}
                    onKeyDown={(event) => {
                      const step =
                        event.key === 'ArrowDown' || event.key === 'ArrowRight'
                          ? 1
                          : event.key === 'ArrowUp' || event.key === 'ArrowLeft'
                            ? -1
                            : 0
                      if (!step) return
                      event.preventDefault()
                      const next =
                        (index + step + FEELING_ORDER.length) %
                        FEELING_ORDER.length
                      setFeeling(FEELING_ORDER[next])
                      const group = event.currentTarget.parentElement
                      ;(
                        group?.children[next] as HTMLElement | undefined
                      )?.focus()
                    }}
                    className={`${styles.radioCard} ${
                      selected ? styles.radioCardSelected : ''
                    }`}
                  >
                    <span className={styles.radioLead}>
                      <span className={styles.radioGlyph}>
                        {renderFeelingMetaphor(option)}
                      </span>
                      <span>{FEELING_LABELS[option]}</span>
                    </span>
                    <span className={styles.radioMark} aria-hidden="true">
                      {selected && <Check size={13} strokeWidth={2.5} />}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          <section
            aria-labelledby="q2-heading"
            className={`${styles.questionBlock} ${styles.questionDivider}`}
          >
            <div>
              <h2 id="q2-heading" className={styles.questionTitle}>
                Điều gì đã khác đi?
              </h2>
              <p className={styles.questionHint}>Không bắt buộc.</p>
            </div>

            <div
              role="group"
              aria-labelledby="q2-heading"
              className={styles.chipsWrap}
            >
              {CHANGED_ASPECT_ORDER.map((aspect) => {
                const selected = changedAspects.includes(aspect)
                const dimmed = isAspectDimmed(changedAspects, aspect)
                return (
                  <button
                    key={aspect}
                    type="button"
                    aria-pressed={selected}
                    // Focusable while dimmed, so the limit note below can explain why.
                    aria-disabled={dimmed || undefined}
                    aria-describedby={dimmed ? 'aspect-limit' : undefined}
                    onClick={() => {
                      if (!dimmed)
                        setChangedAspects((prev) =>
                          toggleChangedAspect(prev, aspect),
                        )
                    }}
                    className={`${styles.chipButton} ${
                      selected ? styles.chipSelected : ''
                    } ${dimmed ? styles.chipDimmed : ''}`}
                  >
                    {CHANGED_ASPECT_LABELS[aspect]}
                  </button>
                )
              })}
            </div>

            {/* Always mounted, so the message is announced when it appears. */}
            <p id="aspect-limit" className={styles.limitNote} role="status">
              {reachedAspectLimit ? 'Chọn tối đa 2' : ''}
            </p>
          </section>
        </div>

        {/* Collapsible Additional Lines with Smooth Drawer Reveal */}
        <section
          aria-label="Thêm vài dòng không bắt buộc"
          className={styles.disclosureCard}
        >
          <button
            type="button"
            aria-expanded={notesOpen}
            onClick={() => setNotesOpen((prev) => !prev)}
            className={styles.disclosureToggle}
          >
            <span>Thêm vài dòng (không bắt buộc)</span>
            <ChevronDown
              size={18}
              aria-hidden="true"
              className={`${styles.chevron} ${notesOpen ? styles.chevronOpen : ''}`}
            />
          </button>

          <div
            className={`${styles.drawerWrap} ${notesOpen ? styles.drawerOpen : ''}`}
          >
            <div className={styles.drawerInner}>
              {notesOpen && (
                <div className={styles.disclosureBody}>
                  <div className={styles.fieldGroup}>
                    <div className={styles.fieldHeader}>
                      <label
                        htmlFor="helpful-context-input"
                        className={styles.fieldLabel}
                      >
                        Điều gì giúp bạn?
                      </label>
                      <span className={styles.charCounter}>
                        {helpfulContext.length}/{MAX_CONTEXT_CHARS}
                      </span>
                    </div>
                    <textarea
                      id="helpful-context-input"
                      value={helpfulContext}
                      maxLength={MAX_CONTEXT_CHARS}
                      onChange={(e) => setHelpfulContext(e.target.value)}
                      placeholder="Ví dụ: đi bộ 10 phút sau giờ học..."
                      className={styles.textarea}
                    />
                  </div>

                  <div className={styles.fieldGroup}>
                    <div className={styles.fieldHeader}>
                      <label
                        htmlFor="difficult-context-input"
                        className={styles.fieldLabel}
                      >
                        Điều gì khó?
                      </label>
                      <span className={styles.charCounter}>
                        {difficultContext.length}/{MAX_CONTEXT_CHARS}
                      </span>
                    </div>
                    <textarea
                      id="difficult-context-input"
                      value={difficultContext}
                      maxLength={MAX_CONTEXT_CHARS}
                      onChange={(e) => setDifficultContext(e.target.value)}
                      placeholder="Ví dụ: tuần thi hoặc giấc ngủ chập chờn..."
                      className={styles.textarea}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Actions */}
        <div className={styles.actionsBlock}>
          <div className={styles.actionRow}>
            <button
              type="button"
              disabled={!canContinue}
              onClick={() => {
                const draft = buildDraft()
                if (!draft) return
                setSavingTarget('next')
                onContinueScreening(draft)
              }}
              className={styles.primaryButton}
            >
              {isSaving && savingTarget === 'next' ? (
                <>
                  <Loader2
                    size={17}
                    className={styles.spinner}
                    aria-hidden="true"
                  />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <span>Tiếp: bài sàng lọc (khoảng 3 phút)</span>
                  <ArrowRight size={17} aria-hidden="true" />
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                setSavingTarget('later')
                if (feeling) {
                  onSaveAndLater({
                    feeling,
                    changedAspects,
                    helpfulContext,
                    difficultContext,
                  })
                } else {
                  onDismissLater()
                }
              }}
              className={styles.secondaryButton}
            >
              {isSaving && savingTarget === 'later' ? (
                <>
                  <Loader2
                    size={16}
                    className={styles.spinner}
                    aria-hidden="true"
                  />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <span>Lưu và để sau</span>
              )}
            </button>
          </div>

          {saveError && (
            <p role="alert" className={styles.errorNote}>
              {saveError}
            </p>
          )}

          {feeling === 'MORE_DIFFICULT' && (
            <div className={styles.expertPointerCard}>
              <p className={styles.expertPointerText}>
                Nếu bạn muốn, có thể nói chuyện với chuyên gia
              </p>
              <Link href={expertHref} className={styles.expertPointerLink}>
                <span>Xem chuyên gia</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
