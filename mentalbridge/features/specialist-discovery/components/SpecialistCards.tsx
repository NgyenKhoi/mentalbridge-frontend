'use client'

import { useId, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight, Check, Clock3, Star } from 'lucide-react'
import type {
  DiscoverySlot,
  SpecialistDiscoveryItem,
} from '@/lib/consultation/consultation-validation'
import AccountAvatar, {
  type AccountAvatarSource,
} from '@/features/community/components/AccountAvatar'
import { ratingText } from '@/features/mam/assist/assist-slot-flow'
import styles from './SpecialistCards.module.css'

export const VIETNAM_TIME_ZONE = 'Asia/Ho_Chi_Minh'

const supportAreaLabels: Record<string, string> = {
  DEPRESSIVE_SYMPTOMS: 'Khí sắc và trầm buồn',
  ANXIETY_SYMPTOMS: 'Lo âu',
}

export function supportAreaLabel(area: string) {
  return supportAreaLabels[area] ?? area
}

// Tags come only from Consultation-owned support areas (no invented specialties).
export function getSpecialistTags(item: SpecialistDiscoveryItem): string[] {
  return item.supportAreas.map(supportAreaLabel)
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0]?.toLocaleUpperCase('vi-VN'))
    .join('')
}

/** "Hôm nay, 07:00" / "Ngày mai, 08:30" / "T5, 2/1, 09:00". */
export function slotLabel(startAt: string) {
  const date = new Date(startAt)
  // Calendar days are compared in Vietnam time, like the labels themselves.
  const dayKey = (value: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: VIETNAM_TIME_ZONE }).format(
      value,
    )
  const now = new Date()
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000)
  const time = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: VIETNAM_TIME_ZONE,
  }).format(date)
  if (dayKey(date) === dayKey(now)) return `Hôm nay, ${time}`
  if (dayKey(date) === dayKey(tomorrow)) return `Ngày mai, ${time}`
  const day = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    timeZone: VIETNAM_TIME_ZONE,
  }).format(date)
  return `${day}, ${time}`
}

function earliestLabel(item: SpecialistDiscoveryItem) {
  const earliest = item.explanation.earliestSelectableStartAt
  return earliest ? `Gần nhất: ${slotLabel(earliest)}` : 'Chưa có lịch trống'
}

export type OpenSpecialist = (
  id: string,
  tab: 'profile' | 'slots',
  slot?: DiscoverySlot,
) => void

function Rating({ item }: Readonly<{ item: SpecialistDiscoveryItem }>) {
  const rating = item.ratingAggregate
  return (
    <>
      {rating && <Star size={13} className={styles.star} aria-hidden="true" />}
      {rating && <span className="sr-only">Điểm: </span>}
      <span>{ratingText(rating)}</span>
    </>
  )
}

// The discovery contract carries no portrait; the community avatar (photo or preset) is the real
// field, so the portrait slot is a tinted panel holding it, with initials as the fallback.
function Portrait({
  item,
  avatar,
  tone,
  children,
}: Readonly<{
  item: SpecialistDiscoveryItem
  avatar: AccountAvatarSource | null
  tone: number
  children?: ReactNode
}>) {
  const photo = avatar?.avatarImage
  return (
    <div className={styles.portrait} data-tone={tone % 4}>
      {photo ? (
        // The uploaded photo (512px square from the avatar editor) fills the panel like a portrait.
        // eslint-disable-next-line @next/next/no-img-element -- signed Cloudinary URL, not optimisable
        <img
          className={styles.portraitPhoto}
          src={photo.url}
          alt=""
          width={photo.width}
          height={photo.height}
          loading="lazy"
          decoding="async"
        />
      ) : (
        <div
          className={styles.portraitAvatar}
          data-available={Boolean(item.explanation.earliestSelectableStartAt)}
          aria-hidden="true"
        >
          <AccountAvatar
            avatar={avatar}
            fallback={initials(item.displayName)}
          />
        </div>
      )}
      {children}
    </div>
  )
}

export function SpecialistCard({
  item,
  index,
  avatar,
  onOpen,
}: Readonly<{
  item: SpecialistDiscoveryItem
  index: number
  avatar: AccountAvatarSource | null
  onOpen: OpenSpecialist
}>) {
  const nameId = useId()
  const tags = getSpecialistTags(item)
  return (
    <div
      className={styles.cell}
      style={{ '--i': Math.min(index, 8) } as CSSProperties}
    >
      <article className={styles.card}>
        <Portrait item={item} avatar={avatar} tone={index}>
          <div className={styles.portraitCaption}>
            <span>{item.yearsOfExperience} năm kinh nghiệm</span>
          </div>
        </Portrait>
        <div className={styles.body}>
          <span className={styles.verified}>
            <Check size={12} strokeWidth={2.5} aria-hidden="true" /> Hồ sơ đã
            duyệt
          </span>
          <h3 id={nameId} className={styles.name}>
            {item.displayName}
          </h3>
          <p className={styles.rating}>
            <Rating item={item} />
          </p>
          {tags.length > 0 && (
            <p className={styles.topics}>{tags.join(' · ')}</p>
          )}
          <p className={styles.bio}>{item.bio}</p>
          <div className={styles.footer}>
            <p className={styles.nearest}>
              <Clock3 size={15} aria-hidden="true" />
              <span>{earliestLabel(item)}</span>
            </p>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.profileBtn}
                aria-describedby={nameId}
                onClick={() => onOpen(item.specialistAccountId, 'profile')}
              >
                Hồ sơ
              </button>
              <button
                type="button"
                className={styles.slotBtn}
                aria-describedby={nameId}
                onClick={() => onOpen(item.specialistAccountId, 'slots')}
              >
                Lịch trống
              </button>
            </div>
          </div>
        </div>
      </article>
    </div>
  )
}

export function FeaturedSpecialist({
  item,
  avatar,
  session,
  onOpen,
}: Readonly<{
  item: SpecialistDiscoveryItem
  avatar: AccountAvatarSource | null
  session: string
  onOpen: OpenSpecialist
}>) {
  const tags = getSpecialistTags(item)
  const slots = [...item.selectableSlots]
    .sort((a, b) => a.startAt.localeCompare(b.startAt))
    .slice(0, 3)
  return (
    <section
      className={styles.hero}
      aria-label="Chuyên gia nổi bật"
      data-testid="featured-specialist"
    >
      <span className={styles.halo} aria-hidden="true" />
      <Portrait item={item} avatar={avatar} tone={0}>
        <div className={styles.portraitCaption} data-stacked="">
          <strong>Hồ sơ đã duyệt</strong>
          <span>{item.yearsOfExperience} năm kinh nghiệm</span>
        </div>
      </Portrait>
      <div className={styles.heroBody}>
        <div>
          <p className={styles.heroTag}>
            Chuyên gia nổi bật{session && <> · {session}</>}
          </p>
          <h2 className={styles.heroName}>{item.displayName}</h2>
          <p className={styles.heroMeta}>
            <span className={styles.heroRating}>
              <Rating item={item} />
            </span>
            {tags.length > 0 && <span>{tags.join(' · ')}</span>}
          </p>
          <p className={styles.quote}>“{item.bio}”</p>
        </div>
        <div>
          <p className={styles.slotLabel}>Chọn nhanh lịch trống gần nhất</p>
          <div className={styles.slotChips}>
            {slots.map((slot) => (
              <button
                key={slot.id}
                type="button"
                className={styles.slotChip}
                aria-label={`Đặt lịch ${slotLabel(slot.startAt)} với ${item.displayName}`}
                onClick={() => onOpen(item.specialistAccountId, 'slots', slot)}
              >
                {slotLabel(slot.startAt)}
              </button>
            ))}
          </div>
          <div className={styles.heroActions}>
            <button
              type="button"
              className={styles.heroPrimary}
              onClick={() => onOpen(item.specialistAccountId, 'slots')}
            >
              Đặt lịch ngay
              <ArrowRight size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={styles.heroSecondary}
              onClick={() => onOpen(item.specialistAccountId, 'profile')}
            >
              Xem hồ sơ đầy đủ
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

export function GuideCard({
  options,
  activeId,
  onPick,
}: Readonly<{
  options: readonly { id: string; label: string }[]
  activeId: string
  onPick: (id: string) => void
}>) {
  return (
    <aside className={styles.guide} aria-label="Gợi ý chọn chuyên gia nhanh">
      <h3>Chưa biết bắt đầu với ai?</h3>
      <p>
        Chọn điều bạn muốn trao đổi nhất lúc này, danh sách sẽ chỉ còn những
        chuyên gia đồng hành ở chủ đề đó.
      </p>
      <div className={styles.guideOptions}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={activeId === option.id}
            onClick={() => onPick(option.id)}
          >
            <span>{option.label}</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        ))}
      </div>
    </aside>
  )
}
