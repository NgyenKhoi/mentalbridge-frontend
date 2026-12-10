import { useState } from 'react'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { formatPaddedDate, type ScreeningProgressionRow } from './lookBackLogic'
import {
  INSTRUMENT_LABELS,
  LEVEL_LABELS,
  type ChapterConversationEntry,
  type ChapterScreeningEntry,
} from './look-back-view-model'
import styles from './DetailsDisclosure.module.css'

interface OverviewDetailsProps {
  mode: 'overview'
  rows: ScreeningProgressionRow[]
}

interface ChapterDetailsProps {
  mode: 'chapter'
  screening: ChapterScreeningEntry[]
  checkInDays: number
  totalDays?: number
  support?: { completed: number; skipped: number }
  conversations?: ChapterConversationEntry[]
}

type DetailsDisclosureProps = OverviewDetailsProps | ChapterDetailsProps

export function DetailsDisclosure(props: DetailsDisclosureProps) {
  const [open, setOpen] = useState(false)

  return (
    <section aria-label="Chi tiết số liệu" className={styles.card}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={styles.toggle}
      >
        <span>Xem chi tiết</span>
        <span className={styles.toggleHint}>
          {open ? 'Thu gọn' : 'Thang đo & thống kê chặng'}
        </span>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`}
        />
      </button>

      <div className={`${styles.drawerWrap} ${open ? styles.drawerOpen : ''}`}>
        <div className={styles.drawerInner}>
          {open && (
            <div className={styles.body}>
              {props.mode === 'overview' ? (
                <div className={styles.rows}>
                  {props.rows.map((row) => (
                    <div key={row.instrument} className={styles.row}>
                      <span className={styles.scaleName}>
                        {row.instrumentLabel}
                      </span>
                      <div className={styles.progression}>
                        <span className={styles.stageLabel}>Lúc bắt đầu</span>
                        <span className={styles.readingBadge}>
                          {row.startLabel} · {row.startScore}
                        </span>
                        <ArrowRight size={14} aria-hidden="true" />
                        <span className={styles.stageLabel}>Gần nhất</span>
                        <span className={styles.readingBadge}>
                          {row.latestLabel} · {row.latestScore}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <div className={styles.rows}>
                    {props.screening.map((s) => (
                      <div key={s.instrument} className={styles.row}>
                        <span className={styles.scaleName}>
                          {INSTRUMENT_LABELS[s.instrument]}
                        </span>
                        <div className={styles.progression}>
                          <span className={styles.stageLabel}>Trước</span>
                          <span className={styles.readingBadge}>
                            {LEVEL_LABELS[s.previous.level]} ·{' '}
                            {s.previous.score}
                          </span>
                          <ArrowRight size={14} aria-hidden="true" />
                          <span className={styles.stageLabel}>Sau</span>
                          <span className={styles.readingBadge}>
                            {LEVEL_LABELS[s.current.level]} · {s.current.score}
                          </span>
                        </div>
                      </div>
                    ))}

                    <div className={styles.row}>
                      <span className={styles.scaleName}>
                        Số ngày ghi cảm xúc
                      </span>
                      <span className={styles.readingBadge}>
                        {props.checkInDays}/{props.totalDays ?? 14} ngày
                      </span>
                    </div>

                    {props.support && (
                      <div className={styles.row}>
                        <span className={styles.scaleName}>
                          Hoạt động trong kế hoạch
                        </span>
                        <span className={styles.readingBadge}>
                          {props.support.completed} hoàn thành ·{' '}
                          {props.support.skipped} bỏ qua
                        </span>
                      </div>
                    )}
                  </div>

                  {props.conversations && props.conversations.length > 0 && (
                    <div>
                      <p className={styles.subSectionTitle}>
                        Cuộc trò chuyện với Mầm
                      </p>
                      <ul className={styles.conversationList}>
                        {props.conversations.map((conv) => (
                          <li
                            key={`${conv.localDate}-${conv.title}`}
                            className={styles.conversationItem}
                          >
                            <span>{conv.title}</span>
                            <span className={styles.conversationDate}>
                              {formatPaddedDate(conv.localDate)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
