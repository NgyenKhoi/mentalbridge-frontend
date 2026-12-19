'use client'

import Link from 'next/link'
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ExternalLink,
  FolderOpen,
  ShieldAlert,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState, type CSSProperties } from 'react'

import { Dialog } from '@/components/ui/Dialog'
import { Skeleton } from '@/components/ui/Skeleton'
import type { ScreeningLevel } from '@/features/assessment/api/care-contract'
import { levelLabels } from '@/features/assessment/components/assessment-meanings'
import { getSupportGuideHistory } from '../api/browser-support-guide'
import type { SupportGuide } from '../api/support-guide-contract'
import styles from './support-guide-history.module.css'

type Instrument = 'PHQ9' | 'GAD7'
type Result = SupportGuide['provenance']['assessmentResults'][number]

const INSTRUMENTS: readonly Instrument[] = ['PHQ9', 'GAD7']
const instrumentName = { PHQ9: 'PHQ-9', GAD7: 'GAD-7' } as const
const instrumentMeaning = {
  PHQ9: 'Dấu hiệu trầm cảm',
  GAD7: 'Dấu hiệu lo âu',
} as const
const categoryLabels: Record<string, string> = {
  BREATHING: 'Hít thở',
  MEDITATION: 'Thiền',
  JOURNALING: 'Viết nhật ký',
  VIDEO: 'Video',
}

const isFlagged = (guide: SupportGuide) =>
  guide.safety.status === 'POSITIVE_SAFETY_SCREEN'

function knownLevel(value: string | undefined): ScreeningLevel | undefined {
  return value && value in levelLabels ? (value as ScreeningLevel) : undefined
}

const resultOf = (
  guide: SupportGuide,
  instrument: Instrument,
): Result | undefined =>
  guide.provenance.assessmentResults.find((r) => r.instrument === instrument)

function formatDate(value: string) {
  const date = new Date(value)
  const day = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
  const time = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
  return `${day} lúc ${time}`
}

function LevelPill({
  instrument,
  level,
}: Readonly<{ instrument?: Instrument; level: string | undefined }>) {
  const known = knownLevel(level)
  return (
    <span className={styles.pill} data-level={known ?? 'NONE'}>
      {instrument && `${instrumentName[instrument]}: `}
      {known ? levelLabels[known] : 'Chưa có'}
    </span>
  )
}

function compareLines(from: SupportGuide, to: SupportGuide) {
  return INSTRUMENTS.flatMap((instrument) => {
    const before = knownLevel(resultOf(from, instrument)?.screeningLevel)
    const after = knownLevel(resultOf(to, instrument)?.screeningLevel)
    if (!before || !after) return []
    return `${instrumentName[instrument]}: ${levelLabels[before]}${
      before === after ? ' (không đổi)' : ` → ${levelLabels[after]}`
    }`
  })
}

function Drawer({
  guide,
  newest,
  compare,
  open,
  onOpenChange,
  onCompare,
}: Readonly<{
  guide: SupportGuide
  newest: SupportGuide
  compare: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onCompare: () => void
}>) {
  const isNewest = guide.supportGuideId === newest.supportGuideId
  const lines = compare && !isNewest ? compareLines(guide, newest) : []
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      labelledBy="guide-history-drawer-title"
      className={styles.drawer}
    >
      <header className={styles.drawerHead}>
        <h2 id="guide-history-drawer-title" className={styles.drawerTitle}>
          Gợi ý ngày {formatDate(guide.generatedAt)}
        </h2>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Đóng"
          onClick={() => onOpenChange(false)}
        >
          <X aria-hidden="true" />
        </button>
      </header>
      <div className={styles.drawerBody}>
        {isFlagged(guide) && (
          <div className={styles.safety} role="note">
            <ShieldAlert aria-hidden="true" />
            <div>{guide.safety.guidance}</div>
          </div>
        )}
        <section
          className={styles.section}
          aria-labelledby="guide-history-results"
        >
          <h3 id="guide-history-results" className={styles.sectionTitle}>
            Kết quả sàng lọc dùng cho gợi ý
          </h3>
          <div className={styles.tiles}>
            {INSTRUMENTS.map((instrument) => (
              <div key={instrument} className={styles.tile}>
                <div>
                  <div className={styles.tileName}>
                    {instrumentName[instrument]}
                  </div>
                  <div className={styles.muted}>
                    {instrumentMeaning[instrument]}
                  </div>
                </div>
                <LevelPill
                  level={resultOf(guide, instrument)?.screeningLevel}
                />
              </div>
            ))}
          </div>
        </section>
        {compare && !isNewest && (
          <section
            className={styles.compare}
            aria-labelledby="guide-history-compare"
          >
            <h3 id="guide-history-compare" className={styles.sectionTitle}>
              So với gợi ý hiện tại
            </h3>
            <div className={styles.muted}>
              Mức sàng lọc từ gợi ý này đến gợi ý hiện tại
            </div>
            {lines.length > 0 ? (
              <ul className={styles.compareList}>
                {lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              <div className={styles.muted}>
                Chưa đủ kết quả để so sánh hai gợi ý này.
              </div>
            )}
          </section>
        )}
        <section
          className={styles.section}
          aria-labelledby="guide-history-meaning"
        >
          <h3 id="guide-history-meaning" className={styles.sectionTitle}>
            Ý nghĩa kết hợp
          </h3>
          <div className={styles.meaning}>{guide.explanation.text}</div>
        </section>
        {guide.resources.length > 0 && (
          <section
            className={styles.section}
            aria-labelledby="guide-history-resources"
          >
            <h3 id="guide-history-resources" className={styles.sectionTitle}>
              Tài nguyên được gợi ý
            </h3>
            <ul className={styles.resources}>
              {guide.resources.map((resource) => {
                const category = categoryLabels[resource.category]
                return (
                  <li key={`${resource.resourceId}:${resource.contentVersion}`}>
                    <div className={styles.resourceTop}>
                      <div className={styles.resourceTitle}>
                        {resource.title}
                      </div>
                      {resource.externalUrl && (
                        <a
                          className={styles.iconLink}
                          href={resource.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Mở ${resource.title} trong tab mới`}
                        >
                          <ExternalLink aria-hidden="true" />
                        </a>
                      )}
                    </div>
                    <div className={styles.resourceText}>
                      {resource.summary}
                    </div>
                    <div className={styles.muted}>
                      {resource.domain === 'DEPRESSIVE_SYMPTOMS'
                        ? 'Tâm trạng'
                        : 'Lo âu'}
                      {category && ` · ${category}`}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>
      <footer className={styles.drawerFoot}>
        {!isNewest && (
          <button
            type="button"
            className={styles.secondary}
            onClick={onCompare}
          >
            <ArrowLeftRight aria-hidden="true" />
            So sánh với gợi ý hiện tại
          </button>
        )}
        <Link
          className={styles.primary}
          href={`/support-guides/${guide.supportGuideId}?from=screening-history`}
        >
          <FolderOpen aria-hidden="true" />
          Mở lại hướng dẫn này
        </Link>
      </footer>
    </Dialog>
  )
}

export default function SupportGuideHistory() {
  const [items, setItems] = useState<SupportGuide[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [moreError, setMoreError] = useState(false)
  const [onlySafety, setOnlySafety] = useState(false)
  const [selected, setSelected] = useState<SupportGuide | null>(null)
  const [compare, setCompare] = useState(false)
  const [open, setOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const page = await getSupportGuideHistory()
      setItems(page.items)
      setCursor(page.nextCursor ?? null)
      setHasMore(page.hasMore)
    } catch {
      setError('Chưa tải được lịch sử gợi ý. Hãy thử lại sau giây lát.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timeout)
  }, [load])

  const loadMore = async () => {
    if (!cursor || loadingMore) return
    setLoadingMore(true)
    setMoreError(false)
    try {
      const page = await getSupportGuideHistory(cursor)
      setItems((current) => [
        ...current,
        ...page.items.filter(
          (item) =>
            !current.some((c) => c.supportGuideId === item.supportGuideId),
        ),
      ])
      setCursor(page.nextCursor ?? null)
      setHasMore(page.hasMore)
    } catch {
      setMoreError(true)
    } finally {
      setLoadingMore(false)
    }
  }

  const show = (guide: SupportGuide, withCompare: boolean) => {
    setSelected(guide)
    setCompare(withCompare)
    setOpen(true)
  }

  const newest = items[0]
  const hasFlagged = items.some(isFlagged)
  const filtered = hasFlagged && onlySafety ? items.filter(isFlagged) : items
  const rise = (position: number) =>
    ({ '--d': `${position * 70}ms` }) as CSSProperties

  return (
    <div className={styles.page}>
      <header className={`${styles.head} ${styles.rise}`} style={rise(0)}>
        <Link className={styles.back} href="/support-guides">
          <ArrowLeft aria-hidden="true" />
          Quay lại gợi ý hiện tại
        </Link>
        <div className={styles.titleRow}>
          <h1 className={styles.title}>Lịch sử gợi ý hỗ trợ</h1>
          {items.length > 0 && (
            <div className={styles.count}>
              {items.length}
              {hasMore ? '+' : ''} bản gợi ý
            </div>
          )}
        </div>
        <p className={styles.intro}>
          Các gợi ý bạn đã nhận sau mỗi lần sàng lọc. Chọn một bản để xem lại.
        </p>
      </header>

      {loading ? (
        <div
          className={styles.list}
          role="status"
          aria-busy="true"
          aria-label="Đang tải lịch sử gợi ý"
        >
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} className={styles.skeleton} height={128} />
          ))}
        </div>
      ) : error ? (
        <div className={styles.state} role="alert">
          <p>{error}</p>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => void load()}
          >
            Thử lại
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className={`${styles.state} ${styles.rise}`} style={rise(1)}>
          <p>Chưa có gợi ý nào trước đây</p>
          <Link className={styles.secondary} href="/support-guides">
            Xem gợi ý hiện tại
          </Link>
        </div>
      ) : (
        <>
          {hasFlagged && (
            <div
              className={`${styles.filter} ${styles.rise}`}
              style={rise(1)}
              role="group"
              aria-label="Lọc gợi ý"
            >
              <button
                type="button"
                aria-pressed={!onlySafety}
                onClick={() => setOnlySafety(false)}
              >
                Tất cả
              </button>
              <button
                type="button"
                aria-pressed={onlySafety}
                onClick={() => setOnlySafety(true)}
              >
                Cần chú ý an toàn
              </button>
            </div>
          )}
          <ul className={styles.list}>
            {filtered.map((guide, position) => {
              const when = formatDate(guide.generatedAt)
              const isNewest = guide.supportGuideId === newest.supportGuideId
              return (
                <li
                  key={guide.supportGuideId}
                  className={`${styles.row} ${styles.rise}`}
                  style={rise(Math.min(position, 6) + 2)}
                >
                  <button
                    type="button"
                    className={styles.rowMain}
                    aria-haspopup="dialog"
                    aria-label={`Xem gợi ý ngày ${when}`}
                    onClick={() => show(guide, false)}
                  >
                    <span className={styles.rowTop}>
                      <span className={styles.date}>{when}</span>
                      {isNewest && (
                        <span className={styles.tag}>Gợi ý hiện tại</span>
                      )}
                      {isFlagged(guide) && (
                        <span className={styles.tag} data-tone="safety">
                          Cần chú ý an toàn
                        </span>
                      )}
                      <span className={styles.muted}>
                        {guide.resources.length} tài nguyên
                      </span>
                    </span>
                    <span className={styles.pills}>
                      {INSTRUMENTS.map((instrument) => (
                        <LevelPill
                          key={instrument}
                          instrument={instrument}
                          level={resultOf(guide, instrument)?.screeningLevel}
                        />
                      ))}
                    </span>
                    <span className={styles.excerpt}>
                      {guide.explanation.text}
                    </span>
                  </button>
                  <div className={styles.actions}>
                    {!isNewest && (
                      <button
                        type="button"
                        className={styles.secondary}
                        onClick={() => show(guide, true)}
                      >
                        <ArrowLeftRight aria-hidden="true" />
                        So sánh với gợi ý hiện tại
                      </button>
                    )}
                    <Link
                      className={styles.textLink}
                      href={`/support-guides/${guide.supportGuideId}?from=screening-history`}
                    >
                      Mở lại hướng dẫn này
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </div>
                </li>
              )
            })}
          </ul>
          {onlySafety && hasMore && (
            <div className={styles.muted}>
              Chỉ gồm các gợi ý đã tải. Xem thêm để tìm các bản cũ hơn.
            </div>
          )}
          {moreError && (
            <div className={styles.state} role="alert">
              <p>Chưa tải thêm được lịch sử gợi ý. Bấm Xem thêm để thử lại.</p>
            </div>
          )}
          {hasMore && (
            <button
              type="button"
              className={styles.more}
              disabled={loadingMore}
              onClick={() => void loadMore()}
            >
              {loadingMore ? 'Đang tải…' : 'Xem thêm'}
            </button>
          )}
        </>
      )}

      {selected && newest && (
        <Drawer
          guide={selected}
          newest={newest}
          compare={compare}
          open={open}
          onOpenChange={setOpen}
          onCompare={() => setCompare(true)}
        />
      )}
    </div>
  )
}
