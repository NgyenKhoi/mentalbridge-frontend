'use client'

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Bird,
  Fish,
  Flower2,
  Leaf,
  LockKeyhole,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { useMamPageTarget } from '@/features/mam/use-mam-target'
import { ApiError } from '@/lib/api/api-error'
import {
  ACHIEVEMENT_RECHECK_EVENT,
  achievementSeenKey,
  findNewAchievements,
  isEarned,
  markAchievementsSeen,
} from '../achievement-celebration'
import { useAccountId } from '@/features/auth/components/AccountScope'
import {
  getAchievements,
  type AchievementCollection,
  type AchievementItem,
} from '../api/browser-achievements'
import {
  domainLabel,
  gardenStats,
  localDate,
  statusLabel,
  toGardenMilestones,
  unitLabel,
} from '../model/garden-presentation'
import type { GardenTimeMood } from '../types/achievements'
import styles from './AchievementGallery.module.css'

const GardenCanvas3D = dynamic(
  () => import('./GardenCanvas3D').then((module) => module.GardenCanvas3D),
  {
    ssr: false,
    loading: () => (
      <div className={styles.sceneLoading} role="status">
        Đang mở khu vườn…
      </div>
    ),
  },
)
type Filter = 'ALL' | 'EARNED' | 'UNEARNED'

function scrollToGarden(garden: HTMLElement | null) {
  garden?.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth',
    block: 'center',
  })
}

export default function AchievementGallery() {
  useMamPageTarget({ kind: 'achievements.page' })
  const [collection, setCollection] = useState<AchievementCollection | null>(
    null,
  )
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState<Filter>('ALL')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mood, setMood] = useState<GardenTimeMood>('morning')
  const [replay, setReplay] = useState({
    nonce: 0,
    targetId: null as string | null,
  })
  const [overview, setOverview] = useState(0)
  const [celebration, setCelebration] = useState<AchievementItem | null>(null)
  const [celebrationOpen, setCelebrationOpen] = useState(false)
  const [pending, setPending] = useState<AchievementItem[]>([])
  const [selectionNotice, setSelectionNotice] = useState('')
  // The flower a notification or link pointed at; cleared by choosing another.
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const router = useRouter()
  const highlightParam = useSearchParams()?.get('highlight') ?? null
  const handledHighlight = useRef<string | null>(null)
  const latestRead = useRef(0)
  const alive = useRef(false)
  const celebrationId = useId()
  const accountId = useAccountId()
  const galleryRef = useRef<HTMLElement>(null)
  const postCelebrationView = useRef<string | null>(null)
  const timezone = useMemo(
    () =>
      Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh',
    [],
  )

  const load = useCallback(
    async (initial = false) => {
      const requestId = ++latestRead.current
      if (initial) setLoading(true)
      else setRefreshing(true)
      setError(null)
      try {
        const { collection: next } = await getAchievements(timezone)
        if (!alive.current || requestId !== latestRead.current) return
        setCelebrationOpen(false)
        setCelebration(null)
        setPending(findNewAchievements(next, accountId))
        setCollection(next)
      } catch (reason) {
        if (!alive.current || requestId !== latestRead.current) return
        setCollection(null)
        setError(
          reason instanceof ApiError && reason.status === 401
            ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
            : 'Chưa tải được bộ sưu tập. Hãy thử lại sau một chút.',
        )
      } finally {
        if (alive.current && requestId === latestRead.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [timezone, accountId],
  )

  useEffect(() => {
    alive.current = true
    void Promise.resolve().then(() => load(true))
    const recheck = () => {
      void load()
    }
    window.addEventListener(ACHIEVEMENT_RECHECK_EVENT, recheck)
    return () => {
      alive.current = false
      latestRead.current += 1
      window.removeEventListener(ACHIEVEMENT_RECHECK_EVENT, recheck)
    }
  }, [load])
  useEffect(() => {
    if (
      collection?.visibilityState !== 'VISIBLE' ||
      pending.length === 0 ||
      celebrationOpen
    )
      return
    const timer = window.setTimeout(() => {
      setCelebration(pending[0])
      setCelebrationOpen(true)
    }, 900)
    return () => window.clearTimeout(timer)
  }, [collection, pending, celebrationOpen])

  const milestones = useMemo(
    () => toGardenMilestones(collection?.items ?? []),
    [collection],
  )
  const stats = useMemo(() => gardenStats(milestones), [milestones])
  const latest = milestones.find((milestone) => milestone.isLatest) ?? null
  const highlightedItem =
    (highlightId &&
      collection?.items.find((entry) => entry.definitionId === highlightId)) ||
    null
  const selected =
    milestones.find((milestone) => milestone.id === selectedId) ?? null
  useEffect(() => {
    if (!highlightParam) {
      handledHighlight.current = null
      return
    }
    if (!collection || handledHighlight.current === highlightParam) return
    const item = collection.items.find(
      (entry) => entry.definitionId === highlightParam,
    )
    if (!item) return
    const timer = window.setTimeout(() => {
      handledHighlight.current = highlightParam
      setFilter('ALL')
      setSelectedId(highlightParam)
      setHighlightId(highlightParam)
      setSelectionNotice(`${item.title}. ${statusLabel[item.status]}.`)
      scrollToGarden(galleryRef.current)
      // Drop the param so the same link, used again later, is handled again.
      router.replace('/achievements', { scroll: false })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [collection, highlightParam, router])
  useEffect(() => {
    if (!highlightId) return
    const timer = window.setTimeout(() => {
      galleryRef.current?.focus({ preventScroll: true })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [highlightId])

  const select = (id: string) => {
    setHighlightId((current) => (current === id ? current : null))
    setSelectedId(id)
    const item = collection?.items.find((entry) => entry.definitionId === id)
    if (item) setSelectionNotice(`${item.title}. ${statusLabel[item.status]}.`)
  }
  const replayBloom = (id: string) => {
    const item = collection?.items.find((entry) => entry.definitionId === id)
    if (!item || !isEarned(item)) return
    select(id)
    setReplay((current) => ({ nonce: current.nonce + 1, targetId: id }))
  }
  const viewInGarden = (id: string, play = false) => {
    if (play) replayBloom(id)
    else select(id)
    scrollToGarden(galleryRef.current)
  }
  const closeCelebration = (all = false) => {
    const acknowledged = all ? pending : celebration ? [celebration] : []
    markAchievementsSeen(accountId, acknowledged.map(achievementSeenKey))
    const keys = new Set(acknowledged.map(achievementSeenKey))
    setPending((current) =>
      current.filter((item) => !keys.has(achievementSeenKey(item))),
    )
    setCelebrationOpen(false)
  }
  const onFilterKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const filters: Filter[] = ['ALL', 'EARNED', 'UNEARNED']
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % 3
        : event.key === 'ArrowLeft'
          ? (index + 2) % 3
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? 2
              : null
    if (next === null) return
    event.preventDefault()
    setFilter(filters[next])
    document.getElementById(`achievement-filter-${filters[next]}`)?.focus()
  }

  if (loading)
    return (
      <div
        className={styles.page}
        aria-busy="true"
        aria-label="Đang tải bộ sưu tập"
      >
        <h1>Dấu mốc của bạn</h1>
        <div className={styles.sceneLoading} role="status">
          Đang kiểm tra các dấu mốc đã lưu…
        </div>
      </div>
    )
  if (!collection)
    return (
      <div className={styles.page}>
        <section className={styles.fullState} role="alert">
          <Leaf aria-hidden="true" />
          <h1>Chưa thể mở bộ sưu tập</h1>
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            disabled={refreshing}
          >
            <RefreshCw aria-hidden="true" size={16} />
            Thử lại
          </button>
        </section>
      </div>
    )

  const earnedCount = collection.items.filter(isEarned).length
  const unearnedCount = collection.items.filter(
    (item) => item.status === 'UNEARNED',
  ).length
  const total = collection.items.length
  const filtered = collection.items
    .filter(
      (item) =>
        filter === 'ALL' ||
        (filter === 'EARNED' ? isEarned(item) : item.status === 'UNEARNED'),
    )
    .sort((a, b) => {
      if (isEarned(a) !== isEarned(b)) return isEarned(a) ? -1 : 1
      return isEarned(a)
        ? Date.parse(b.unlockedAt ?? '') - Date.parse(a.unlockedAt ?? '')
        : (b.progress ? b.progress.current / b.progress.target : 0) -
            (a.progress ? a.progress.current / a.progress.target : 0)
    })
  const unavailable =
    collection.sources.some(
      (source) => source.availability === 'UNAVAILABLE',
    ) || collection.items.some((item) => item.status === 'SOURCE_UNAVAILABLE')
  const ring = 2 * Math.PI * 34

  return (
    <div className={styles.page}>
      <header className={styles.hero} data-user-page-header>
        <div data-user-page-heading>
          <h1>Dấu mốc của bạn</h1>
          <p className={styles.privacy}>
            <LockKeyhole size={14} aria-hidden="true" />
            Riêng tư cho bạn
          </p>
          <p>
            Những lần bạn đã chăm sóc mình. Không có chuỗi nào bị mất; quay lại
            lúc nào cũng được.
          </p>
          <p className={styles.quote}>
            Mỗi bước nhỏ gieo thêm một mầm hoa trong khu vườn của bạn.
          </p>
          {latest && (
            <p className={styles.latest}>
              Dấu mốc gần nhất: <strong>{latest.title}</strong>&nbsp;·{' '}
              <span className={styles.latestDate}>{latest.unlockedAt}</span>
            </p>
          )}
        </div>
        <div
          className={styles.progress}
          aria-label={`${earnedCount} dấu mốc đã ghi nhận`}
        >
          <div className={styles.ring}>
            <svg viewBox="0 0 84 84" aria-hidden="true">
              <circle cx="42" cy="42" r="34" />
              <circle
                className={styles.ringFill}
                cx="42"
                cy="42"
                r="34"
                strokeDasharray={ring}
                strokeDashoffset={ring * (1 - earnedCount / Math.max(1, total))}
              />
            </svg>
            <strong>
              {earnedCount}/{total}
              <small>Mốc đã nở</small>
            </strong>
          </div>
          <div>
            <p>Khu vườn của bạn</p>
            <small>Cập nhật {localDate(collection.calculatedAt)}</small>
            <button
              className={styles.primary}
              type="button"
              disabled={!latest}
              onClick={() => {
                if (latest) {
                  replayBloom(latest.id)
                  galleryRef.current?.scrollIntoView({
                    behavior: window.matchMedia(
                      '(prefers-reduced-motion: reduce)',
                    ).matches
                      ? 'auto'
                      : 'smooth',
                    block: 'center',
                  })
                }
              }}
            >
              <Sparkles size={16} aria-hidden="true" />
              Xem đóa hoa vừa nở
            </button>
          </div>
        </div>
      </header>
      <section
        className={styles.garden}
        ref={galleryRef}
        tabIndex={-1}
        aria-label={
          highlightedItem
            ? `Khu vườn đang nở hoa của bạn, đang chỉ vào ${highlightedItem.title}`
            : 'Khu vườn đang nở hoa của bạn'
        }
      >
        <header className={styles.gardenHeader}>
          <div>
            <h2>Đảo hoa, nhà gỗ & hồ cá</h2>
            <p>
              Mỗi dấu mốc mở thêm một sắc hoa, một người bạn trong khu vườn.
            </p>
          </div>
          <div className={styles.counts}>
            <span>
              <Flower2 size={16} aria-hidden="true" />
              {stats.bloomed} hoa đã nở
            </span>
            <span>
              <Fish size={16} aria-hidden="true" />
              {stats.fish} cá
            </span>
            <span>
              <Bird size={16} aria-hidden="true" />
              {stats.wildlife} thú, chim & côn trùng
            </span>
          </div>
        </header>
        <GardenCanvas3D
          key={milestones.map((milestone) => milestone.id).join('|')}
          milestones={milestones}
          selectedId={selectedId}
          highlightId={highlightId}
          mood={mood}
          replayNonce={replay.nonce}
          replayTargetId={replay.targetId}
          overviewNonce={overview}
          onSelectMilestone={select}
          onChangeMood={setMood}
          onReplayBloom={replayBloom}
          onResetOverview={() => {
            setSelectedId(null)
            setHighlightId(null)
            setOverview((value) => value + 1)
          }}
        />
        {selected && (
          <section className={styles.story} aria-label="Chi tiết dấu mốc">
            <div>
              <p className={styles.meta}>
                {
                  domainLabel[
                    collection.items.find(
                      (item) => item.definitionId === selected.id,
                    )!.domain
                  ]
                }{' '}
                · {statusLabel[selected.backendStatus]}
              </p>
              <h3>{selected.title}</h3>
              <p>{selected.story}</p>
              <p className={styles.reward}>
                <Leaf size={16} aria-hidden="true" />
                {selected.stage === 'bloomed'
                  ? 'Đã hiện diện'
                  : 'Trong khu vườn'}
                : {selected.reward.label}
              </p>
              <p className={styles.meta}>{selected.promptHint}</p>
            </div>
            {selected.stage === 'bloomed' ? (
              <button type="button" onClick={() => replayBloom(selected.id)}>
                <RotateCcw size={16} aria-hidden="true" />
                Ngắm hoa nở lại
              </button>
            ) : selected.sourceHref ? (
              <Link className={styles.primary} href={selected.sourceHref}>
                Tới{' '}
                {selected.category === 'journal'
                  ? 'hoạt động của bạn'
                  : selected.category === 'emotion'
                    ? 'check-in cảm xúc'
                    : 'tài nguyên'}
              </Link>
            ) : null}
          </section>
        )}
      </section>
      <section className={styles.catalog}>
        <div className={styles.filterRow}>
          <div
            role="tablist"
            aria-label="Trạng thái dấu mốc"
            className={styles.filters}
          >
            {(
              [
                { value: 'ALL', label: 'Tất cả', count: total },
                { value: 'EARNED', label: 'Đã có', count: earnedCount },
                { value: 'UNEARNED', label: 'Sắp mở', count: unearnedCount },
              ] as const
            ).map((option, index) => (
              <button
                id={`achievement-filter-${option.value}`}
                key={option.value}
                role="tab"
                type="button"
                tabIndex={filter === option.value ? 0 : -1}
                aria-selected={filter === option.value}
                aria-controls="achievement-panel"
                onKeyDown={(event) => onFilterKeyDown(event, index)}
                onClick={() => setFilter(option.value)}
              >
                {option.label} <span>{option.count}</span>
              </button>
            ))}
          </div>
          <p>
            Hiển thị {filtered.length}/{total} dấu mốc
          </p>
        </div>
        <div
          role="tabpanel"
          id="achievement-panel"
          aria-labelledby={`achievement-filter-${filter}`}
        >
          {filtered.length === 0 ? (
            <div className={styles.fullState}>
              <h2>
                {filter === 'EARNED'
                  ? 'Chưa có dấu mốc nào'
                  : 'Chưa có dấu mốc nào trong nhóm này'}
              </h2>
              <p>
                Những dấu mốc được ghi nhận sẽ xuất hiện ở đây, theo nhịp của
                bạn.
              </p>
              <button type="button" onClick={() => setFilter('ALL')}>
                Xem tất cả dấu mốc
              </button>
            </div>
          ) : (
            <div className={styles.cards}>
              {filtered.map((item) => {
                const visual = milestones.find(
                  (milestone) => milestone.id === item.definitionId,
                )!
                return (
                  <article
                    id={`achievement-card-${item.definitionId}`}
                    key={item.definitionId}
                    data-status={item.status}
                    className={styles.card}
                    data-selected={item.definitionId === selectedId}
                    data-highlighted={item.definitionId === highlightId}
                  >
                    <div className={styles.cardMeta}>
                      <span>{domainLabel[item.domain]}</span>
                      <span>{statusLabel[item.status]}</span>
                    </div>
                    <h3>
                      <button
                        className={styles.cardSelect}
                        type="button"
                        onClick={() => viewInGarden(item.definitionId)}
                        aria-pressed={item.definitionId === selectedId}
                      >
                        <span
                          className={styles.flowerDot}
                          style={{
                            backgroundColor:
                              visual.stage === 'bloomed'
                                ? visual.petalColor
                                : 'var(--ink-soft)',
                          }}
                        />
                        {item.title}
                      </button>
                    </h3>
                    <p>{item.description}</p>
                    <p className={styles.reward}>
                      <Leaf size={14} aria-hidden="true" />
                      {visual.reward.label}
                    </p>
                    {isEarned(item) && item.unlockedAt ? (
                      <small>
                        Đã ghi nhận ngày {localDate(item.unlockedAt)}
                      </small>
                    ) : item.status === 'UNEARNED' && item.progress ? (
                      <small>
                        {item.progress.current}/{item.progress.target}{' '}
                        {unitLabel[item.progress.unit]}
                      </small>
                    ) : item.status === 'SOURCE_UNAVAILABLE' ? (
                      <small>Thông tin đang chờ được xác minh.</small>
                    ) : (
                      <small>Dấu mốc này hiện chưa mở.</small>
                    )}
                    <div className={styles.cardActions}>
                      <button
                        type="button"
                        onClick={() => viewInGarden(item.definitionId)}
                        aria-label={`Xem trong vườn: ${item.title}`}
                      >
                        Xem trong vườn
                      </button>
                      {isEarned(item) && (
                        <button
                          type="button"
                          onClick={() => viewInGarden(item.definitionId, true)}
                          aria-label={`Phát lại nảy mầm: ${item.title}`}
                        >
                          <RotateCcw size={14} aria-hidden="true" />
                          Ngắm hoa
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>
      <aside className={styles.disclosure}>
        <LockKeyhole size={18} aria-hidden="true" />
        <div>
          <h2>Cách dữ liệu được ghi nhận</h2>
          <p>
            MentalBridge chỉ dùng sự kiện và ngày tối thiểu cần thiết. Nội dung
            Nhật ký, ghi chú cảm xúc, PHQ-9/GAD-7 và dữ liệu tham vấn không được
            dùng cho bộ sưu tập này.
          </p>
          {unavailable && (
            <>
              <p>
                Một số dấu mốc chưa thể xác minh. Tiến độ từ các nguồn đó đang
                được ẩn.
              </p>
              <button
                type="button"
                disabled={refreshing}
                onClick={() => void load()}
              >
                <RefreshCw size={16} aria-hidden="true" />
                {refreshing ? 'Đang kiểm tra…' : 'Thử lại kết nối'}
              </button>
            </>
          )}
        </div>
      </aside>
      <span className={styles.srOnly} role="status" aria-live="polite">
        {selectionNotice}
      </span>
      {celebration && (
        <Dialog
          open={celebrationOpen}
          onOpenChange={(open) => {
            if (!open) closeCelebration()
          }}
          labelledBy={celebrationId}
          onAfterClose={() => {
            const id = postCelebrationView.current
            postCelebrationView.current = null
            setCelebration(null)
            if (id) {
              viewInGarden(id, true)
              galleryRef.current
                ?.querySelector<HTMLButtonElement>('button')
                ?.focus({ preventScroll: true })
            }
          }}
        >
          <div className={styles.celebration}>
            <button
              type="button"
              className={styles.close}
              aria-label="Đóng cửa sổ chúc mừng"
              onClick={() => closeCelebration()}
            >
              <X aria-hidden="true" size={18} />
            </button>
            <Flower2
              className={styles.celebrationFlower}
              size={64}
              aria-hidden="true"
            />
            <h2 id={celebrationId}>
              Một bông hoa vừa nở trong khu vườn của bạn
            </h2>
            <strong>{celebration.title}</strong>
            <p>{celebration.description}</p>
            <button
              className={styles.primary}
              type="button"
              onClick={() => {
                postCelebrationView.current = celebration.definitionId
                closeCelebration()
              }}
            >
              Xem đóa hoa trong khu vườn
            </button>
            <button type="button" onClick={() => closeCelebration()}>
              Cảm ơn, mình đã nhận lấy
            </button>
            {pending.length > 1 && (
              <button
                type="button"
                className={styles.textAction}
                onClick={() => closeCelebration(true)}
              >
                Nhận tất cả (còn {pending.length})
              </button>
            )}
          </div>
        </Dialog>
      )}
    </div>
  )
}
