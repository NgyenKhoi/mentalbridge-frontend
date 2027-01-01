'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarDays,
  LayoutGrid,
  LifeBuoy,
  List,
  Lock,
  RefreshCw,
  Search,
  Shield,
} from 'lucide-react'
import { Skeleton } from '@/components/ui/Skeleton'
import { ApiError } from '@/lib/api/api-error'
import {
  SERVICE_PACKAGE_LABELS,
  type DiscoverySlot,
  type ServiceCreditAccount,
  type SpecialistDiscoveryItem,
  type SpecialistDiscoveryPage,
} from '@/lib/consultation/consultation-validation'
import {
  getCommunityAvatars,
  type CommunityAvatarSummary,
} from '@/features/community/api/browser-community'
import { browserServiceCredits } from '@/features/service-credits/api/browser-client'
import { MamAskButton } from '@/features/mam/assist/MamAskButton'
import { useMamAskParam } from '@/features/mam/assist/use-mam-ask-param'
import { useSpecialistAssist } from '@/features/mam/assist/use-specialist-assist'
import type { VerifiedCredentialBadge } from '@/features/specialist-profile/api/credential-validation'
import {
  specialistDiscoveryBrowserClient,
  type DiscoveryFilters,
} from '../api/browser-client'
import SpecialistDetailDialog from './SpecialistDetailDialog'
import {
  FeaturedSpecialist,
  GuideCard,
  SpecialistCard,
  VIETNAM_TIME_ZONE,
  getSpecialistTags,
  slotLabel,
  supportAreaLabel,
  type OpenSpecialist,
} from './SpecialistCards'
import styles from './SpecialistDiscovery.module.css'
import cardStyles from './SpecialistCards.module.css'

const TOPICS = [
  { id: 'all', label: 'Tất cả', supportArea: '' },
  {
    id: 'anxiety',
    label: 'Lo âu & Căng thẳng',
    supportArea: 'ANXIETY_SYMPTOMS',
  },
  {
    id: 'depression',
    label: 'Khí sắc & Trầm buồn',
    supportArea: 'DEPRESSIVE_SYMPTOMS',
  },
] as const

// Helper-card prompts: each applies one of the topic filters above.
const GUIDE_OPTIONS = [
  { id: 'anxiety', label: 'Lo âu, suy nghĩ nhiều' },
  { id: 'depression', label: 'Khí sắc trầm, thiếu năng lượng' },
]

function formatTime(value: string) {
  const date = new Date(value)
  const day = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    timeZone: VIETNAM_TIME_ZONE,
  }).format(date)
  const time = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: VIETNAM_TIME_ZONE,
  }).format(date)
  return `${day}, ${time}`
}

function discoveryError(error: unknown) {
  if (!(error instanceof ApiError))
    return 'Không thể tải danh sách chuyên gia. Vui lòng thử lại.'
  if (error.status === 401)
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
  if (error.status === 403)
    return 'Tài khoản hiện không thể xem danh sách chuyên gia.'
  if (error.code === 'DISCOVERY_CURSOR_STALE')
    return 'Danh sách đã thay đổi. Hãy tải lại từ đầu.'
  return 'Danh sách chuyên gia đang tạm thời không khả dụng. Vui lòng thử lại.'
}

export default function SpecialistDiscovery({
  returnSupportGuideId,
  openSpecialistId,
  askBook = false,
}: Readonly<{
  returnSupportGuideId?: string
  /** Opens this specialist's slots on arrival (rebook links). */
  openSpecialistId?: string
  /** Arrived from "Nhờ Mầm giúp" on the plan: Mầm starts the booking ask. */
  askBook?: boolean
}> = {}) {
  const [originatingPlanActionId, setOriginatingPlanActionId] = useState<
    string | null
  >(null)
  useEffect(() => {
    const hydrationTimer = window.setTimeout(() => {
      const candidate = new URLSearchParams(window.location.search).get(
        'planActionId',
      )
      setOriginatingPlanActionId(
        candidate &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            candidate,
          )
          ? candidate
          : null,
      )
    }, 0)

    return () => window.clearTimeout(hydrationTimer)
  }, [])

  const [selectedTopicId, setSelectedTopicId] = useState<string>('all')
  const [supportArea, setSupportArea] = useState<
    DiscoveryFilters['supportArea'] | ''
  >('')
  const [modality, setModality] = useState<DiscoveryFilters['modality'] | ''>(
    '',
  )
  const timezone = VIETNAM_TIME_ZONE
  const [page, setPage] = useState<SpecialistDiscoveryPage | null>(null)
  const [items, setItems] = useState<SpecialistDiscoveryItem[]>([])
  const [avatars, setAvatars] = useState<
    Record<string, CommunityAvatarSummary>
  >({})
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [detailId, setDetailId] = useState<string | null>(null)
  const [detail, setDetail] = useState<SpecialistDiscoveryItem | null>(null)
  // null: the read failed, which must not look like "no verified documents".
  const [detailBadges, setDetailBadges] = useState<
    VerifiedCredentialBadge[] | null
  >([])
  const [badgesRetrying, setBadgesRetrying] = useState(false)
  // Each badges read gets a number; only the newest may write, so a late retry never lands on another profile.
  const badgeRequest = useRef(0)
  const detailRequest = useRef(0)
  const bookingKeys = useRef(new Map<string, string>())
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [initialTab, setInitialTab] = useState<'profile' | 'slots'>('profile')
  const [initialSlot, setInitialSlot] = useState<DiscoverySlot | null>(null)
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const pendingDeepLink = useRef(openSpecialistId)
  // Default keeps the server's specialist-discovery-v2 order; rating and years
  // of experience are not user-facing rank keys under the consultation policy.
  const [sortBy, setSortBy] = useState<'recommended' | 'nearest'>('recommended')
  const [searchQuery, setSearchQuery] = useState('')
  const [availableCredits, setAvailableCredits] = useState<number | null>(null)
  const [reservationCapacity, setReservationCapacity] = useState<
    ServiceCreditAccount['reservationCapacity'] | null
  >(null)
  const [bookedSlot, setBookedSlot] = useState<{
    slot: DiscoverySlot
    name: string
  } | null>(null)

  // Booking is gated on this balance, so re-read it whenever it may have changed
  // elsewhere (another tab, a released credit, an upgrade).
  const creditRequest = useRef(0)
  const refreshCredits = useCallback(() => {
    // Only the latest read may set the balance; an older zero must not win.
    const request = ++creditRequest.current
    void browserServiceCredits
      .get()
      .catch(() => null)
      .then((account) => {
        if (request !== creditRequest.current) return
        setAvailableCredits(account?.balance.available ?? null)
        setReservationCapacity(account?.reservationCapacity ?? null)
      })
  }, [])

  useEffect(() => {
    refreshCredits()
    const onSearch = (event: Event) =>
      setSearchQuery((event as CustomEvent<string>).detail ?? '')
    window.addEventListener('mentalbridge:specialist-search', onSearch)
    return () =>
      window.removeEventListener('mentalbridge:specialist-search', onSearch)
  }, [refreshCredits])

  const filters = useMemo<DiscoveryFilters>(
    () => ({
      ...(supportArea ? { supportArea } : {}),
      ...(modality ? { modality } : {}),
      timezone,
    }),
    [modality, supportArea, timezone],
  )

  // Only the newest list read may write; an older filter or page must not land on it.
  const listRequest = useRef(0)
  const load = useCallback(
    async (cursor?: string) => {
      const request = ++listRequest.current
      if (cursor) setLoadingMore(true)
      else setLoading(true)
      setError('')
      try {
        const result = await specialistDiscoveryBrowserClient.list({
          ...filters,
          ...(cursor ? { cursor } : {}),
        })
        if (request !== listRequest.current) return
        setPage(result)
        setItems((current) =>
          cursor ? [...current, ...result.items] : result.items,
        )
        // One lookup per result page; photos are optional, so any failure keeps initials.
        if (result.items.length > 0)
          getCommunityAvatars(
            result.items.map((entry) => entry.specialistAccountId).slice(0, 50),
          )
            .then((rows) =>
              setAvatars((current) => ({
                ...current,
                ...Object.fromEntries(rows.map((row) => [row.accountId, row])),
              })),
            )
            .catch(() => undefined)
      } catch (caught) {
        if (request !== listRequest.current) return
        setError(discoveryError(caught))
        if (!cursor) {
          setPage(null)
          setItems([])
        }
      } finally {
        if (request === listRequest.current) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    },
    [filters],
  )

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    const refresh = () => {
      void load()
      refreshCredits()
    }
    window.addEventListener('focus', refresh)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [load, refreshCredits])

  const loadDetail = useCallback(
    async (id: string) => {
      const request = ++detailRequest.current
      setDetailLoading(true)
      setDetailError('')
      setDetail(null)
      setDetailBadges([])
      badgeRequest.current += 1
      setBadgesRetrying(false)
      try {
        const [profile, badges] = await Promise.all([
          specialistDiscoveryBrowserClient.detail(id, {
            ...(modality ? { modality } : {}),
            timezone,
          }),
          specialistDiscoveryBrowserClient.badges(id).catch(() => null),
        ])
        if (request !== detailRequest.current) return
        setDetail(profile)
        setDetailBadges(badges)
      } catch (caught) {
        if (request !== detailRequest.current) return
        if (caught instanceof ApiError && caught.status === 404)
          setDetailError(
            'Hồ sơ không còn trong danh sách hiện tại. Hãy đóng cửa sổ và tải lại.',
          )
        else setDetailError(discoveryError(caught))
      } finally {
        if (request === detailRequest.current) setDetailLoading(false)
      }
    },
    [modality, timezone],
  )

  const reloadBadges = useCallback(async (id: string) => {
    const request = ++badgeRequest.current
    setBadgesRetrying(true)
    const badges = await specialistDiscoveryBrowserClient
      .badges(id)
      .catch(() => null)
    if (request !== badgeRequest.current) return
    setDetailBadges(badges)
    setBadgesRetrying(false)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const id = pendingDeepLink.current
      pendingDeepLink.current = undefined
      if (!id) return
      setInitialTab('slots')
      setDetailId(id)
      void loadDetail(id)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadDetail])

  const openDetail: OpenSpecialist = (id, tab, slot) => {
    setInitialTab(tab)
    setInitialSlot(slot ?? null)
    setDetailId(id)
    void loadDetail(id)
    refreshCredits()
  }

  async function booked() {
    await load()
    refreshCredits()
  }

  // Mầm can find free slots and book one after the user's confirm (Plus and Premium).
  const mam = useSpecialistAssist({
    originatingPlanActionId,
    onBooked: () => void booked(),
  })
  useMamAskParam(askBook, mam.askBook)

  const avatarOf = (entry: SpecialistDiscoveryItem) => {
    const row = avatars[entry.specialistAccountId]
    return row
      ? {
          displayName: entry.displayName,
          avatarPreset: row.avatarPreset,
          avatarImage: row.avatarImage,
        }
      : null
  }

  const visibleItems = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase('vi-VN')
    let result = items

    if (query) {
      result = result.filter((item) =>
        [item.displayName, item.bio, ...getSpecialistTags(item)].some((value) =>
          value.toLocaleLowerCase('vi-VN').includes(query),
        ),
      )
    }

    if (sortBy === 'recommended') return result
    return [...result].sort((a, b) =>
      (a.explanation.earliestSelectableStartAt ?? 'Z').localeCompare(
        b.explanation.earliestSelectableStartAt ?? 'Z',
      ),
    )
  }, [items, searchQuery, sortBy])

  const activeFilters = [
    ...(supportArea ? [supportAreaLabel(supportArea)] : []),
    ...(modality ? [modality === 'IN_APP_VIDEO' ? 'Video' : 'Chat'] : []),
    ...(searchQuery.trim() ? [`từ khóa "${searchQuery.trim()}"`] : []),
  ]

  function selectTopic(topic: (typeof TOPICS)[number]) {
    setSelectedTopicId(topic.id)
    setSupportArea(topic.supportArea)
  }

  // The featured specialist is the first one in the current order who can be booked now.
  const featured = useMemo(
    () =>
      view === 'grid' && !searchQuery.trim() && visibleItems.length > 1
        ? (visibleItems.find((item) => item.selectableSlots.length > 0) ?? null)
        : null,
    [view, searchQuery, visibleItems],
  )
  const gridItems = featured
    ? visibleItems.filter((item) => item !== featured)
    : visibleItems
  const showGuide =
    view === 'grid' && !searchQuery.trim() && visibleItems.length > 0

  // Header facts come from the loaded list; the session length is the first slot's own length.
  const soonest = items
    .flatMap((item) => item.explanation.earliestSelectableStartAt ?? [])
    .sort()[0]
  const firstSlot = items.find((item) => item.selectableSlots.length > 0)
    ?.selectableSlots[0]
  const minutes = firstSlot
    ? Math.round(
        (Date.parse(firstSlot.endAt) - Date.parse(firstSlot.startAt)) / 60000,
      )
    : 0
  const session = [
    `${page?.videoEnabled ? 'Chat hoặc video' : 'Chat'} 1-1`,
    ...(minutes > 0 ? [`${minutes} phút`] : []),
  ].join(' · ')
  const meta = [
    `${items.length}${page?.nextCursor ? '+' : ''} chuyên gia đã duyệt`,
    soonest ? `Sớm nhất: ${slotLabel(soonest)}` : 'Chưa có lịch trống',
    session,
  ].join(' · ')

  function resetFilters() {
    setSelectedTopicId('all')
    setSupportArea('')
    setModality('')
    setSearchQuery('')
    setSortBy('recommended')
    window.dispatchEvent(new Event('mentalbridge:specialist-search-reset'))
    void load()
    refreshCredits()
  }

  return (
    <div className={styles.page} data-discovery-ui="">
      {returnSupportGuideId && (
        <Link
          className="btn btn-ghost"
          href={`/support-guides/${returnSupportGuideId}`}
        >
          Quay lại gợi ý hỗ trợ
        </Link>
      )}
      <header className={styles.header} data-user-page-header>
        <div data-user-page-heading>
          <h1>Kết nối chuyên gia tâm lý</h1>
          {page && <p className={styles.headerMeta}>{meta}</p>}
        </div>
        <div className={styles.headerAction}>
          <MamAskButton onAsk={mam.askHelp} />
        </div>
      </header>

      <section className={styles.toolbar} aria-label="Bộ lọc chuyên gia">
        <div className={styles.toolbarMain}>
          <div className={styles.search}>
            <Search
              size={16}
              className={styles.searchIcon}
              aria-hidden="true"
            />
            <input
              type="search"
              className={styles.searchInput}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Tìm chuyên gia"
              aria-label="Tìm trong danh sách chuyên gia"
            />
          </div>
          <div className={styles.controls}>
            <div
              className={styles.segmented}
              role="group"
              aria-label="Lọc theo chủ đề"
            >
              {TOPICS.map((topic) => {
                const isActive = selectedTopicId === topic.id
                return (
                  <button
                    key={topic.id}
                    type="button"
                    className={`${styles.segment} ${isActive ? styles.segmentActive : ''}`}
                    data-active={isActive}
                    disabled={loading}
                    onClick={() => selectTopic(topic)}
                  >
                    {topic.label}
                  </button>
                )
              })}
            </div>
            <select
              className={styles.sort}
              value={sortBy}
              disabled={loading}
              aria-label="Sắp xếp chuyên gia"
              onChange={(event) =>
                setSortBy(event.target.value as typeof sortBy)
              }
            >
              <option value="recommended">Phù hợp nhất</option>
              <option value="nearest">Lịch trống gần nhất</option>
            </select>
            <div
              className={styles.view}
              role="group"
              aria-label="Chế độ hiển thị"
            >
              <button
                type="button"
                aria-pressed={view === 'grid'}
                aria-label="Xem dạng lưới"
                title="Dạng lưới"
                onClick={() => setView('grid')}
              >
                <LayoutGrid size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-pressed={view === 'list'}
                aria-label="Xem dạng danh sách"
                title="Dạng danh sách"
                onClick={() => setView('list')}
              >
                <List size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div className={styles.toolbarSub}>
          <div className={styles.subGroup}>
            <span className={styles.filterLabel}>Hình thức</span>
            <div
              className={styles.segmented}
              role="group"
              aria-label="Lọc theo hình thức"
            >
              <button
                type="button"
                className={`${styles.segment} ${modality === '' ? styles.segmentActive : ''}`}
                data-active={modality === ''}
                disabled={loading}
                onClick={() => setModality('')}
              >
                Tất cả
              </button>
              <button
                type="button"
                className={`${styles.segment} ${modality === 'IN_APP_CHAT' ? styles.segmentActive : ''}`}
                data-active={modality === 'IN_APP_CHAT'}
                disabled={loading}
                onClick={() => setModality('IN_APP_CHAT')}
              >
                Chat
              </button>
              {page?.videoEnabled ? (
                <button
                  type="button"
                  className={`${styles.segment} ${modality === 'IN_APP_VIDEO' ? styles.segmentActive : ''}`}
                  data-active={modality === 'IN_APP_VIDEO'}
                  disabled={loading}
                  onClick={() => setModality('IN_APP_VIDEO')}
                >
                  Video
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  aria-label="Video · sắp có"
                  className={styles.segmentSoon}
                  title="Video trong ứng dụng hiện chưa khả dụng"
                >
                  Video <span className={styles.badgeSoon}>sắp có</span>
                </button>
              )}
            </div>
          </div>
          <button
            className={styles.reload}
            type="button"
            onClick={resetFilters}
            disabled={loading}
          >
            <RefreshCw
              size={14}
              className={loading ? styles.spinning : undefined}
              aria-hidden="true"
            />
            <span>Tải lại</span>
          </button>
        </div>

        {page && (
          <p className={styles.notice}>
            {page.packageCode === 'FREE' ? (
              <>
                <strong>Bạn đang dùng gói Miễn phí.</strong> Bạn có thể xem hồ
                sơ và khung giờ; đặt lịch cần gói Plus hoặc Premium.
              </>
            ) : (
              <>
                <strong>Gói {SERVICE_PACKAGE_LABELS[page.packageCode]}.</strong>{' '}
                {availableCredits !== null &&
                  `Còn ${availableCredits} buổi tư vấn theo gói. `}
                Khi gửi yêu cầu, quyền lợi và buổi tư vấn sẽ được kiểm tra lại.
              </>
            )}
            {!page.videoEnabled &&
              ' Video trong ứng dụng hiện chưa khả dụng; chỉ hiển thị lịch chat.'}
          </p>
        )}
      </section>

      {bookedSlot && (
        <section className={styles.upcoming} aria-label="Lịch hẹn sắp tới">
          <CalendarDays size={20} aria-hidden="true" />
          <div>
            <strong>Lịch hẹn sắp tới</strong>
            <span>
              {bookedSlot.name} · {formatTime(bookedSlot.slot.startAt)} · Chờ
              chuyên gia xác nhận
            </span>
          </div>
        </section>
      )}

      {error && (
        <section className={styles.state} role="alert">
          <h2>Chưa thể tải danh sách</h2>
          <p>{error}</p>
          <button type="button" onClick={() => void load()}>
            Thử lại
          </button>
        </section>
      )}

      {loading ? (
        <div
          className={cardStyles.grid}
          role="status"
          aria-busy="true"
          aria-label="Đang tải chuyên gia"
        >
          {[0, 1, 2].map((value) => (
            <div className={cardStyles.skeleton} key={value}>
              <Skeleton height="120px" />
              <Skeleton height="24px" width="70%" />
              <Skeleton height="18px" width="50%" />
              <Skeleton height="40px" />
            </div>
          ))}
        </div>
      ) : !error && visibleItems.length === 0 ? (
        <section className={styles.state}>
          <h2>Chưa có chuyên gia phù hợp</h2>
          <p>
            {activeFilters.length > 0
              ? `Chưa có chuyên gia khớp với ${activeFilters.join(', ')}. Hãy bỏ bớt bộ lọc để xem thêm.`
              : 'Hiện chưa có chuyên gia nào để hiển thị. Bạn hãy quay lại sau nhé.'}
          </p>
          {activeFilters.length > 0 && (
            <button type="button" onClick={resetFilters}>
              Xóa bộ lọc
            </button>
          )}
        </section>
      ) : (
        visibleItems.length > 0 && (
          <>
            {featured && (
              <FeaturedSpecialist
                item={featured}
                avatar={avatarOf(featured)}
                session={session}
                onOpen={openDetail}
              />
            )}
            <div className={styles.sectionHead}>
              <h2 className={styles.sectionTitle}>
                {featured
                  ? 'Đội ngũ chuyên gia đồng hành'
                  : 'Chuyên gia phù hợp'}
              </h2>
              <span className={styles.sectionCount}>
                {featured
                  ? `${gridItems.length} hồ sơ khác`
                  : `${visibleItems.length} chuyên gia`}
              </span>
            </div>
            <div className={cardStyles.grid} data-view={view}>
              {gridItems.map((item, index) => (
                <SpecialistCard
                  key={item.specialistAccountId}
                  item={item}
                  index={index}
                  avatar={avatarOf(item)}
                  onOpen={openDetail}
                />
              ))}
              {showGuide && (
                <GuideCard
                  options={GUIDE_OPTIONS}
                  activeId={selectedTopicId}
                  onPick={(id) =>
                    selectTopic(TOPICS.find((topic) => topic.id === id)!)
                  }
                />
              )}
            </div>
          </>
        )
      )}

      {/* Pagination (if any) */}
      {page?.nextCursor && !error && (
        <button
          className={styles.more}
          type="button"
          disabled={loadingMore}
          onClick={() => void load(page.nextCursor ?? undefined)}
        >
          {loadingMore ? 'Đang tải thêm…' : 'Xem thêm chuyên gia'}
        </button>
      )}

      {/* Trust & Security Banner */}
      <section
        className={styles.trustBanner}
        aria-label="Cam kết bảo mật và chuẩn mực"
      >
        <h3 className={styles.trustTitle}>Bảo mật và phạm vi hỗ trợ</h3>
        <div className={styles.trustGrid}>
          <div className={styles.trustItem}>
            <div className={styles.trustIconBox}>
              <Lock size={20} className={styles.trustIcon} aria-hidden="true" />
            </div>
            <div className={styles.trustContent}>
              <h4>Kết nối được mã hóa</h4>
              <p>
                Phiên chat và video trong ứng dụng dùng kết nối được mã hóa khi
                truyền.
              </p>
            </div>
          </div>

          <div className={styles.trustItem}>
            <div className={styles.trustIconBox}>
              <Shield
                size={20}
                className={styles.trustIcon}
                aria-hidden="true"
              />
            </div>
            <div className={styles.trustContent}>
              <h4>Hồ sơ đã được phê duyệt</h4>
              <p>
                Chỉ chuyên gia có hồ sơ đã duyệt và còn khung giờ trống mới xuất
                hiện tại đây.
              </p>
            </div>
          </div>

          <div className={styles.trustItem}>
            <div className={styles.trustIconBox}>
              <LifeBuoy
                size={20}
                className={styles.trustIcon}
                aria-hidden="true"
              />
            </div>
            <div className={styles.trustContent}>
              <h4>Hỗ trợ phi lâm sàng</h4>
              <p>
                Buổi tư vấn không thay thế chẩn đoán hay điều trị y tế. Khi cần
                giúp ngay, hãy dùng mục hỗ trợ khẩn cấp.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className={styles.footer}>
        <p>
          © 2026 MentalBridge Health Tech. Bảo lưu mọi quyền. Nền tảng chăm sóc
          sức khỏe tinh thần đáng tin cậy.
        </p>
      </footer>

      <SpecialistDetailDialog
        key={detailId ?? 'closed'}
        bookingKeys={bookingKeys}
        avatar={detail ? avatarOf(detail) : null}
        open={detailId !== null}
        item={detail}
        badges={detailBadges}
        badgesRetrying={badgesRetrying}
        loading={detailLoading}
        error={detailError}
        packageCode={page?.packageCode ?? null}
        initialTab={initialTab}
        initialSlot={initialSlot}
        availableCredits={availableCredits}
        reservationCapacity={reservationCapacity}
        onClose={() => {
          setDetailId(null)
          setDetail(null)
          setDetailBadges([])
          badgeRequest.current += 1
          detailRequest.current += 1
          setBadgesRetrying(false)
          setDetailError('')
        }}
        onRetry={() => detailId && void loadDetail(detailId)}
        onRetryBadges={() => detailId && void reloadBadges(detailId)}
        onBooked={(slot, name) => {
          setBookedSlot({ slot, name })
          void booked()
        }}
        originatingPlanActionId={originatingPlanActionId}
      />
    </div>
  )
}
