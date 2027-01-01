import { formatChapterDateRange } from './lookBackLogic'
import {
  CHANGED_ASPECT_LABELS,
  FEELING_LABELS,
  type ChapterData,
} from './look-back-view-model'
import styles from './ToldCard.module.css'

type ToldTimelineProps = Readonly<{
  mode: 'timeline'
  chapters: ChapterData[]
  /** The running chặng waiting for its close step, listed last with the way in. */
  due?: { chapterNumber: number; dateRange: string } | null
  onCloseChapter: () => void
  closePending?: boolean
}>

type ToldSingleProps = Readonly<{
  mode: 'single'
  chapter: ChapterData
}>

type ToldCardProps = ToldTimelineProps | ToldSingleProps

function Aspects({ chapter }: Readonly<{ chapter: ChapterData }>) {
  if (chapter.changedAspects.length === 0) return null
  return (
    <ul className={styles.aspectRow} aria-label="Điều đã khác đi">
      {chapter.changedAspects.map((aspect) => (
        <li key={aspect} className={styles.aspectMark}>
          {CHANGED_ASPECT_LABELS[aspect]}
        </li>
      ))}
    </ul>
  )
}

export function ToldCard(props: ToldCardProps) {
  if (props.mode === 'single') {
    const { chapter } = props
    return (
      <section aria-labelledby="told-single-heading" className={styles.card}>
        <div className={styles.header}>
          <h2 id="told-single-heading" className={styles.sectionTitle}>
            Bạn nói về chặng này
          </h2>
        </div>
        {chapter.feeling ? (
          <>
            <div className={styles.feelingHeading}>
              {FEELING_LABELS[chapter.feeling]}
            </div>
            <Aspects chapter={chapter} />
            {(chapter.helpfulContext || chapter.difficultContext) && (
              <dl className={styles.contextBlocks}>
                {chapter.helpfulContext && (
                  <div className={styles.contextItem}>
                    <dt className={styles.contextLabel}>Điều giúp bạn</dt>
                    <dd className={styles.contextText}>
                      {chapter.helpfulContext}
                    </dd>
                  </div>
                )}
                {chapter.difficultContext && (
                  <div className={styles.contextItem}>
                    <dt className={styles.contextLabel}>Điều khó</dt>
                    <dd className={styles.contextText}>
                      {chapter.difficultContext}
                    </dd>
                  </div>
                )}
              </dl>
            )}
          </>
        ) : (
          <div className={styles.entryCardMuted}>
            <p className={styles.mutedText}>
              Chặng này chưa có cảm nhận bạn ghi.
            </p>
          </div>
        )}
      </section>
    )
  }

  const closedChapters = props.chapters.filter((chapter) => chapter.closed)
  return (
    <section aria-labelledby="told-timeline-heading" className={styles.card}>
      <div className={styles.header}>
        <h2 id="told-timeline-heading" className={styles.sectionTitle}>
          Bạn đã nói
        </h2>
      </div>
      <ol className={styles.timeline}>
        {closedChapters.map((chapter) => {
          const dateRange = formatChapterDateRange(
            chapter.startLocalDate,
            chapter.endLocalDate,
          )
          return (
            <li key={chapter.number} className={styles.timelineItem}>
              <span
                className={`${styles.timelineDot} ${chapter.feeling ? '' : styles.timelineDotMuted}`}
                aria-hidden="true"
              />
              {chapter.feeling ? (
                <div className={styles.entryFlow}>
                  <div className={styles.chapterMeta}>
                    <div className={styles.chapterName}>
                      Chặng {chapter.number} · {dateRange}
                    </div>
                  </div>
                  <div className={styles.feelingHeadline}>
                    {FEELING_LABELS[chapter.feeling]}
                  </div>
                  <Aspects chapter={chapter} />
                  {chapter.helpfulContext && (
                    <blockquote className={styles.singleQuote}>
                      “{chapter.helpfulContext}”
                    </blockquote>
                  )}
                </div>
              ) : (
                <div className={styles.entryCardMuted}>
                  <div>
                    <div className={styles.chapterName}>
                      Chặng {chapter.number} · {dateRange}
                    </div>
                    <p className={styles.mutedText}>
                      Chưa có cảm nhận bạn ghi.
                    </p>
                  </div>
                </div>
              )}
            </li>
          )
        })}
        {props.due && (
          <li className={styles.timelineItem}>
            <span
              className={`${styles.timelineDot} ${styles.timelineDotMuted}`}
              aria-hidden="true"
            />
            <div className={styles.entryCardMuted}>
              <div>
                <div className={styles.chapterName}>
                  Chặng {props.due.chapterNumber} · {props.due.dateRange}
                </div>
                <p className={styles.mutedText}>Đã đủ 14 ngày, chưa khép.</p>
              </div>
              <button
                type="button"
                onClick={props.onCloseChapter}
                disabled={props.closePending}
                className={styles.closeActionButton}
              >
                Khép chặng
              </button>
            </div>
          </li>
        )}
      </ol>
    </section>
  )
}
