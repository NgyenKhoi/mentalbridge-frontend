import { VIETNAM_TIME_ZONE } from '@/config/timezone'
import { useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native'
import { Text } from '@/components/Text'
import { Pressable } from '@/mam/Pressable'
import { AppIcon, type AppIconName } from '@/components/AppIcon'
import { PushInviteCard } from '@/home/PushInviteCard'
import { colors } from '@/theme/tokens'
import type { InboxNotification } from './notification-contract'
import { NotificationButton, NotificationIconButton } from './notification-ui'

type Filter = 'all' | 'unread' | 'appointments' | 'emotion'

function category(item: InboxNotification): {
  group: Filter
  label: string
  icon: AppIconName
  blue?: boolean
} {
  if (
    item.kind === 'APPOINTMENT' ||
    [
      'OPEN_APPOINTMENT',
      'OPEN_APPOINTMENTS',
      'OPEN_SPECIALIST_APPOINTMENTS',
    ].includes(item.action?.type ?? '')
  )
    return {
      group: 'appointments',
      label: 'LỊCH THAM VẤN',
      icon: 'calendar',
      blue: true,
    }
  if (
    item.kind === 'EMOTION_CHECKIN_REMINDER' ||
    item.kind === 'EMOTION_STREAK_MILESTONE'
  )
    return { group: 'emotion', label: 'CẢM XÚC HẰNG NGÀY', icon: 'smile' }
  if (
    item.kind === 'JOURNAL_REMINDER' ||
    item.kind === 'JOURNAL_STREAK_MILESTONE'
  )
    return { group: 'all', label: 'NHẬT KÝ CỦA BẠN', icon: 'book' }
  if (item.kind === 'ACHIEVEMENT_EARNED')
    return { group: 'all', label: 'THÀNH TỰU', icon: 'award' }
  if (item.kind === 'COMMUNITY_POST_REMOVED')
    return { group: 'all', label: 'CỘNG ĐỒNG', icon: 'clipboard' }
  if (item.kind === 'SUPPORT_PLAN_DAILY_REMINDER')
    return { group: 'all', label: 'KẾ HOẠCH HỖ TRỢ', icon: 'clipboard' }
  if (item.kind.includes('MESSAGE') || item.kind.startsWith('COMMUNITY_'))
    return { group: 'all', label: 'TIN NHẮN VÀ CỘNG ĐỒNG', icon: 'chat' }
  return { group: 'all', label: 'CẬP NHẬT CHO BẠN', icon: 'bell' }
}

function actionLabel(item: InboxNotification) {
  const type = item.action?.type
  if (
    type === 'OPEN_APPOINTMENT' ||
    type === 'OPEN_APPOINTMENTS' ||
    type === 'OPEN_SPECIALIST_APPOINTMENTS'
  )
    return 'Xem chi tiết hẹn'
  if (type === 'OPEN_JOURNAL') return 'Mở nhật ký'
  if (type === 'OPEN_SUPPORT_PLAN') return 'Xem kế hoạch'
  if (type === 'OPEN_ACHIEVEMENTS') return 'Xem thành tựu'
  if (type === 'OPEN_COMMUNITY_GUIDELINES') return 'Xem quy tắc cộng đồng'
  if (type === 'OPEN_MESSAGES' || type === 'OPEN_COMMUNITY_CONVERSATION')
    return 'Mở tin nhắn'
  if (type === 'OPEN_RESOURCE' || type === 'OPEN_RESOURCES')
    return 'Xem tài nguyên'
  return 'Xem chi tiết'
}

export function NotificationPanelInbox({
  items,
  unreadCount,
  loading,
  refreshing,
  busy,
  error,
  notice,
  hasMore,
  loadingMore,
  allowPushInvite,
  initialAppointmentFilter,
  onClose,
  onReload,
  onPreferences,
  onRead,
  onReadAll,
  onOpen,
  onLoadMore,
  onDelete,
  canOpen,
}: Readonly<{
  items: readonly InboxNotification[]
  unreadCount: number | undefined
  loading: boolean
  refreshing: boolean
  busy: boolean
  error: string | null
  notice: string | null
  hasMore: boolean
  loadingMore: boolean
  allowPushInvite: boolean
  initialAppointmentFilter: boolean
  onClose: () => void
  onReload: () => void
  onPreferences: () => void
  onRead: (id: string) => void
  onReadAll: () => void
  onOpen: (id: string) => void
  onLoadMore: () => void
  onDelete?: (item: InboxNotification) => void
  canOpen: (item: InboxNotification) => boolean
}>) {
  const [filter, setFilter] = useState<Filter>(
    initialAppointmentFilter ? 'appointments' : 'all',
  )
  const filtered = items.filter(
    (item) =>
      filter === 'all' ||
      (filter === 'unread' ? !item.read : category(item).group === filter),
  )
  const tabs: readonly [Filter, string][] = [
    ['all', 'Tất cả'],
    [
      'unread',
      `Chưa đọc${unreadCount !== undefined ? ` (${unreadCount})` : ''}`,
    ],
    ['appointments', 'Lịch hẹn'],
    ['emotion', 'Cảm xúc'],
  ]
  const ready = !loading && !error && !busy
  return (
    <View style={s.root}>
      <View style={s.heading}>
        <View style={s.bellTile}>
          <AppIcon name="bell" size={26} />
        </View>
        <View style={s.headingCopy}>
          <View style={s.titleRow}>
            <Text accessibilityRole="header" style={s.title}>
              Thông báo
            </Text>
            {unreadCount !== undefined && unreadCount > 0 ? (
              <Text style={s.newBadge}>{unreadCount} mới</Text>
            ) : null}
          </View>
          <Text accessibilityLiveRegion="polite" style={s.subtitle}>
            {unreadCount === undefined
              ? 'Lời nhắc và cập nhật của bạn'
              : `${unreadCount} thông báo chưa đọc`}
          </Text>
        </View>
        <View style={s.headerActions}>
          <NotificationIconButton
            name="refresh"
            label="Tải lại thông báo"
            disabled={refreshing || busy}
            onPress={onReload}
          />
          <NotificationIconButton
            name="sliders"
            label="Tùy chọn nhận thông báo"
            onPress={onPreferences}
          />
          <NotificationIconButton
            name="close"
            label="Đóng thông báo"
            onPress={onClose}
          />
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.filterScroll}
        contentContainerStyle={s.filters}
        accessibilityRole="tablist"
      >
        {tabs.map(([key, label]) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: filter === key }}
            onPress={() => setFilter(key)}
            style={({ pressed }) => [
              s.tab,
              filter === key && s.selectedTab,
              pressed && s.pressed,
            ]}
          >
            <Text style={[s.tabText, filter === key && s.selectedTabText]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={s.dateRow}>
        <Text style={s.date}>
          Hôm nay,{' '}
          {new Intl.DateTimeFormat('vi-VN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            timeZone: VIETNAM_TIME_ZONE,
          }).format(new Date())}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đánh dấu tất cả đã đọc"
          disabled={!ready || !unreadCount}
          accessibilityState={{ disabled: !ready || !unreadCount }}
          onPress={onReadAll}
          style={({ pressed }) => [
            s.readAll,
            (!ready || !unreadCount) && s.disabled,
            pressed && s.pressed,
          ]}
        >
          <AppIcon name="check" size={17} />
          <Text style={s.readAllText}>Đánh dấu tất cả đã đọc</Text>
        </Pressable>
      </View>
      <ScrollView
        style={s.list}
        contentContainerStyle={s.listContent}
        keyboardShouldPersistTaps="handled"
      >
        {allowPushInvite ? (
          <PushInviteCard onEnable={onPreferences} variant="sheet" />
        ) : null}
        {notice ? (
          <Text accessibilityLiveRegion="polite" style={s.message}>
            {notice}
          </Text>
        ) : null}
        {loading ? (
          <View style={s.state}>
            <ActivityIndicator color={colors.tealDeep} />
            <Text accessibilityLiveRegion="polite" style={s.message}>
              Đang tải thông báo…
            </Text>
          </View>
        ) : null}
        {error ? (
          <View style={s.state}>
            <Text accessibilityRole="alert" style={s.message}>
              {error}
            </Text>
          </View>
        ) : null}
        {!loading && !error && filtered.length === 0 ? (
          <View style={s.state}>
            <AppIcon name="bell" size={30} />
            <Text style={s.emptyTitle}>
              Chưa có thông báo
              {filter === 'unread'
                ? ' chưa đọc'
                : filter === 'appointments'
                  ? ' lịch hẹn'
                  : filter === 'emotion'
                    ? ' cảm xúc'
                    : ''}
            </Text>
            <Text style={s.emptyCopy}>
              {hasMore
                ? 'Bạn có thể tải thêm thông báo cũ hơn để tiếp tục xem.'
                : 'Những cập nhật phù hợp sẽ xuất hiện tại đây.'}
            </Text>
          </View>
        ) : null}
        {filtered.map((item) => {
          const meta = category(item)
          return (
            <View key={item.id} style={[s.card, !item.read && s.unreadCard]}>
              <View style={s.cardTop}>
                <View style={[s.kindIcon, meta.blue && s.blueIcon]}>
                  <AppIcon
                    name={meta.icon}
                    size={22}
                    color={meta.blue ? '#2456CC' : colors.tealDeep}
                  />
                </View>
                <Text style={[s.kind, meta.blue && s.blueText]}>
                  {meta.label}
                </Text>
                <Text style={[s.readBadge, !item.read && s.unreadBadge]}>
                  {item.read ? 'Đã đọc' : 'Chưa đọc'}
                </Text>
              </View>
              <Text style={s.cardTitle}>{item.title}</Text>
              <Text style={s.body}>{item.body}</Text>
              <View style={s.timestamp}>
                <AppIcon name="clock" size={16} color={colors.inkFaint} />
                <Text style={s.timeText}>
                  {new Intl.DateTimeFormat('vi-VN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZone: VIETNAM_TIME_ZONE,
                  }).format(new Date(item.createdAt))}
                </Text>
              </View>
              {onDelete ? (
                <NotificationButton
                  label={`Xóa thông báo: ${item.title}`}
                  disabled={!ready}
                  onPress={() => onDelete(item)}
                />
              ) : null}
              {!item.read || canOpen(item) ? (
                <View style={s.cardFooter}>
                  {!item.read ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Đánh dấu đã đọc: ${item.title}`}
                      disabled={!ready}
                      accessibilityState={{ disabled: !ready }}
                      onPress={() => onRead(item.id)}
                      style={({ pressed }) => [
                        s.readButton,
                        pressed && s.pressed,
                      ]}
                    >
                      <Text style={s.readButtonText}>Đánh dấu đã đọc</Text>
                    </Pressable>
                  ) : (
                    <View />
                  )}
                  {canOpen(item) ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Mở: ${item.title}`}
                      disabled={!ready}
                      accessibilityState={{ disabled: !ready }}
                      onPress={() => onOpen(item.id)}
                      style={({ pressed }) => [
                        s.openButton,
                        !ready && s.disabled,
                        pressed && s.pressed,
                      ]}
                    >
                      <Text style={s.openText}>{actionLabel(item)}</Text>
                      <AppIcon name="chevron" size={16} color={colors.white} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          )
        })}
        {hasMore ? (
          <Pressable
            accessibilityRole="button"
            disabled={loading || busy || refreshing}
            onPress={onLoadMore}
            style={s.loadMore}
          >
            <Text style={s.readAllText}>
              {loadingMore ? 'Đang tải thêm…' : 'Xem thông báo cũ hơn'}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: colors.surface },
  heading: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  bellTile: {
    width: 52,
    height: 52,
    borderRadius: 20,
    backgroundColor: '#EFFBF3',
    borderWidth: 1,
    borderColor: '#D5F5DF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headingCopy: { flex: 1, minWidth: 145, gap: 5 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: { fontSize: 26, lineHeight: 34, fontWeight: '800', color: '#161C19' },
  newBadge: {
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '700',
    color: colors.tealDeep,
    backgroundColor: '#D7F9E7',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
  },
  subtitle: { fontSize: 13, lineHeight: 20, color: colors.inkSoft },
  headerActions: { flexDirection: 'row', gap: 8, marginLeft: 'auto' },
  filterScroll: { flexGrow: 0, flexShrink: 0 },
  filters: { gap: 8, paddingHorizontal: 20, paddingBottom: 16 },
  tab: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 24,
    backgroundColor: '#F3F4F3',
  },
  selectedTab: { backgroundColor: '#184B36' },
  tabText: { fontSize: 14, fontWeight: '600', color: '#4E5651' },
  selectedTabText: { color: colors.white },
  dateRow: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#F0F2F0',
    paddingHorizontal: 20,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    columnGap: 12,
  },
  date: { fontSize: 12, lineHeight: 19, color: colors.inkFaint },
  readAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
  },
  readAllText: {
    color: colors.tealDeep,
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '700',
  },
  list: { flex: 1, backgroundColor: '#FAFBFA' },
  listContent: { padding: 16, paddingBottom: 24, gap: 16 },
  card: {
    padding: 18,
    borderWidth: 1,
    borderColor: '#E3E8E4',
    borderRadius: 24,
    backgroundColor: colors.surface,
    gap: 12,
  },
  unreadCard: { borderColor: '#B6EEC8', borderWidth: 2 },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  kindIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#D9F8E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  blueIcon: { backgroundColor: '#EDF4FF' },
  blueText: { color: '#2456CC' },
  kind: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
    color: colors.tealDeep,
    flex: 1,
    minWidth: 90,
  },
  readBadge: { fontSize: 12, color: colors.inkFaint },
  unreadBadge: {
    color: colors.tealDeep,
    backgroundColor: '#E9FAF1',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  cardTitle: {
    fontSize: 17,
    lineHeight: 25,
    fontWeight: '700',
    color: '#17221B',
  },
  body: { fontSize: 15, lineHeight: 23, color: '#555F58' },
  timestamp: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timeText: {
    fontSize: 12,
    lineHeight: 19,
    color: colors.inkFaint,
    flexShrink: 1,
  },
  cardFooter: {
    borderTopWidth: 1,
    borderTopColor: '#EDF0ED',
    paddingTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  readButton: { minHeight: 44, justifyContent: 'center' },
  readButtonText: { fontSize: 13, fontWeight: '600', color: colors.tealDeep },
  openButton: {
    minHeight: 44,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#194B36',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  openText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    color: colors.white,
  },
  state: { padding: 24, alignItems: 'center', gap: 12 },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.tealDeep,
    textAlign: 'center',
  },
  emptyCopy: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.inkSoft,
    textAlign: 'center',
  },
  message: { fontSize: 14, lineHeight: 21, color: colors.inkSoft },
  loadMore: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.45 },
})
