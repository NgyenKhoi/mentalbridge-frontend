import { Heart, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'

import { moodLabel } from '../look-back-copy'
import {
  getEmotionFilterSummary,
  type EmotionFilterCounts,
  type SkyEmotionFilter,
} from './lookBackLogic'
import { MoodStarGlyph } from './MoodStar'
import type { EmotionLevel } from './look-back-view-model'
import styles from './SkyEmotionFilterBar.module.css'

const LEVELS: EmotionLevel[] = [5, 4, 3, 2, 1]

/** Chips that light one mood, or a group of moods, in the sky; the others dim but stay. */
export function SkyEmotionFilterBar({
  value,
  counts,
  onChange,
}: Readonly<{
  value: SkyEmotionFilter
  counts: EmotionFilterCounts
  onChange: (next: SkyEmotionFilter) => void
}>) {
  const toggle = (target: SkyEmotionFilter) =>
    onChange(value === target ? 'ALL' : target)
  const matchCount =
    value === 'ALL'
      ? counts.all
      : value === 'BRIGHT'
        ? counts.bright
        : value === 'CARE'
          ? counts.care
          : counts.byLevel[value]
  const summary = getEmotionFilterSummary(value, matchCount)

  const chip = (
    target: SkyEmotionFilter,
    count: number,
    children: ReactNode,
    tone?: 'bright' | 'care',
  ) => (
    <button
      key={target}
      type="button"
      aria-pressed={value === target}
      data-tone={tone}
      data-empty={(count === 0 && value !== target) || undefined}
      className={styles.chip}
      onClick={() => (target === 'ALL' ? onChange('ALL') : toggle(target))}
    >
      {children}
      <span className={styles.count}>{count}</span>
    </button>
  )

  return (
    <div className={styles.wrapper}>
      <div
        className={styles.bar}
        role="group"
        aria-label="Lọc ánh sao theo mức độ cảm xúc"
      >
        <div className={styles.group}>
          {chip('ALL', counts.all, <span>Tất cả</span>)}
          {chip(
            'BRIGHT',
            counts.bright,
            <>
              <Sparkles size={13} aria-hidden="true" />
              <span>Ngày vui</span>
            </>,
            'bright',
          )}
          {chip(
            'CARE',
            counts.care,
            <>
              <Heart size={13} aria-hidden="true" />
              <span>Cần chăm sóc</span>
            </>,
            'care',
          )}
        </div>
        <span className={styles.divider} aria-hidden="true" />
        <div className={styles.group}>
          {LEVELS.map((level) =>
            chip(
              level,
              counts.byLevel[level],
              <>
                <span className={styles.badge} aria-hidden="true">
                  <MoodStarGlyph level={level} size={13} />
                </span>
                <span>{moodLabel(level).label}</span>
              </>,
            ),
          )}
        </div>
      </div>

      {/* Always mounted, so a screen reader hears the text change. */}
      <div
        className={styles.summary}
        data-empty={!summary || undefined}
        data-tone={
          value === 'BRIGHT' || value === 5 || value === 4
            ? 'bright'
            : value === 'CARE' || value === 1 || value === 2
              ? 'care'
              : undefined
        }
      >
        <span role="status">{summary}</span>
        {summary && (
          <button
            type="button"
            className={styles.clear}
            onClick={() => onChange('ALL')}
          >
            Hiện tất cả
          </button>
        )}
      </div>
    </div>
  )
}
