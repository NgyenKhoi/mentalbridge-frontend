import { VIETNAM_TIME_ZONE } from '@/config/timezone'
import {
  type InfiniteData,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { Text } from '@/components/Text'
import { ApiError, isAccessLost } from '@/api/api-error'
import {
  isAuthAccessLost,
  revokeQueryAccess,
  runWithAccessLossClear,
} from '@/query/access-loss'
import { BottomSheet } from '@/community/CommunityBottomSheet'
import type { MobileRole } from '@/auth/session'
import { useForegroundRefresh } from '@/api/use-foreground-refresh'
import { useSession } from '@/auth/session-context'
import { Screen } from '@/components/Screen'
import { NotificationPanelInbox } from './NotificationPanelInbox'
import type {
  InboxNotification,
  NotificationPage,
} from './notification-contract'
import type { NotificationApi } from './notification-api'
import { notificationDestination } from './notification-link'
import {
  NotificationButton,
  notificationError,
  styles,
} from './notification-ui'

function AccountInbox({
  api,
  subject,
  role,
  onBack,
  onPreferences,
  onOpen,
  initialAppointmentFilter,
  embedded = false,
  allowPushInvite = true,
}: Readonly<{
  api: NotificationApi
  subject: string
  role: MobileRole
  onBack: () => void
  onPreferences: () => void
  initialAppointmentFilter?: boolean
  embedded?: boolean
  allowPushInvite?: boolean
  onOpen: (
    destination: NonNullable<ReturnType<typeof notificationDestination>>,
  ) => void
}>) {
  const client = useQueryClient()
  const mounted = useRef(true)
  const commandPending = useRef(false)
  const [deleteTarget, setDeleteTarget] = useState<InboxNotification | null>(
    null,
  )
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [onlyAppointments, setOnlyAppointments] = useState(
    initialAppointmentFilter ?? false,
  )
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const key = ['notifications', subject, role, 'inbox'] as const
  const query = useInfiniteQuery({
    queryKey: key,
    initialPageParam: undefined as string | undefined,
    queryFn: (context) =>
      runWithAccessLossClear(context, () => api.list(context.pageParam)),
    getNextPageParam: (page) => (page.hasMore ? page.nextCursor : undefined),
    staleTime: 0,
    refetchOnMount: 'always',
    retryDelay: 250,
    retry: (count, error) =>
      role === 'USER' && count < 1 && !isAccessLost(error),
  })
  useForegroundRefresh(() => {
    if (!commandPending.current && !query.isFetching)
      void query.refetch({ cancelRefetch: false })
  }, role === 'USER')
  const ready = query.isSuccess && !busy
  const visibleData =
    query.isSuccess || (role === 'USER' && !isAccessLost(query.error))
      ? query.data
      : undefined
  const items = visibleData
    ? [
        ...new Map(
          visibleData.pages
            .flatMap((page) => page.items)
            .map((item) => [item.id, item]),
        ).values(),
      ].filter(
        (item) =>
          embedded ||
          !onlyAppointments ||
          item.kind === 'APPOINTMENT' ||
          item.action?.type === 'OPEN_APPOINTMENTS' ||
          item.action?.type === 'OPEN_APPOINTMENT',
      )
    : []
  const unreadCount = visibleData?.pages.at(-1)?.unreadCount
  const retry = () => {
    if (
      query.isFetchNextPageError &&
      role === 'USER' &&
      !isAccessLost(query.error)
    )
      void query.fetchNextPage({ cancelRefetch: false })
    else void query.refetch({ cancelRefetch: false })
  }
  const reloadAfterChange = async (deleted?: InboxNotification) => {
    if (role === 'USER') {
      await client.cancelQueries({ queryKey: key, exact: true })
      client.setQueryData<InfiniteData<NotificationPage>>(key, (previous) => {
        const first = previous?.pages[0]
        if (!first) return previous
        if (deleted) {
          return {
            ...previous,
            pages: previous.pages.map((page) => ({
              ...page,
              items: page.items.filter((item) => item.id !== deleted.id),
            })),
          }
        }
        const count = previous.pages.at(-1)?.unreadCount ?? first.unreadCount
        return {
          pages: [{ ...first, unreadCount: count }],
          pageParams: previous.pageParams.slice(0, 1),
        }
      })
    }
    await client.invalidateQueries({
      queryKey: ['notifications', subject, role],
    })
  }
  const remove = async () => {
    const item = deleteTarget
    if (!item || !ready || !mounted.current || commandPending.current) return
    commandPending.current = true
    setBusy(true)
    setNotice(null)
    try {
      await api.deleteNotification(item.id).catch((error: unknown) => {
        if (!(error instanceof ApiError && error.status === 404)) throw error
      })
      setDeleteTarget(null)
      await reloadAfterChange(item)
      if (mounted.current) setNotice('Đã xóa thông báo.')
    } catch (error) {
      if (isAuthAccessLost(error)) await revokeQueryAccess(client, key, error)
      setDeleteTarget(null)
      if (mounted.current) setNotice(notificationError(error))
    } finally {
      commandPending.current = false
      if (mounted.current) setBusy(false)
    }
  }
  const confirmation = deleteTarget &&
    items.some((item) => item.id === deleteTarget.id) && (
      <BottomSheet
        visible
        title="Xóa thông báo này?"
        onClose={() => {
          if (!commandPending.current) setDeleteTarget(null)
        }}
      >
        <Text style={styles.body}>{deleteTarget.title}</Text>
        <NotificationButton
          label="Hủy"
          disabled={busy}
          onPress={() => setDeleteTarget(null)}
        />
        <NotificationButton
          label={busy ? 'Đang xóa…' : 'Xác nhận xóa'}
          disabled={!ready}
          onPress={() => void remove()}
        />
      </BottomSheet>
    )
  const run = async (id?: string, open = false) => {
    if (!ready || commandPending.current) return
    commandPending.current = true
    setBusy(true)
    setNotice(null)
    try {
      const item = id ? await api.markRead(id) : null
      if (!id) await api.markAllRead()
      if (id)
        await client.invalidateQueries({
          queryKey: ['notifications', subject, role],
        })
      else await reloadAfterChange()
      if (!mounted.current) return
      if (open) {
        const destination = notificationDestination(item?.action ?? null, role)
        if (destination) onOpen(destination)
        else
          setNotice(
            'Liên kết này chưa khả dụng trong ứng dụng. Thông báo đã được đánh dấu đã đọc.',
          )
      } else
        setNotice(
          id
            ? 'Thông báo đã được đánh dấu đã đọc.'
            : 'Đã cập nhật trạng thái đọc từ hệ thống.',
        )
    } catch (error) {
      if (isAuthAccessLost(error)) await revokeQueryAccess(client, key, error)
      await client.invalidateQueries({
        queryKey: ['notifications', subject, role],
      })
      if (mounted.current) setNotice(notificationError(error))
    } finally {
      commandPending.current = false
      if (mounted.current) setBusy(false)
    }
  }
  if (embedded)
    return (
      <>
        <NotificationPanelInbox
          items={items}
          unreadCount={unreadCount}
          loading={query.isPending}
          refreshing={query.isFetching}
          busy={busy}
          error={query.isError ? notificationError(query.error) : null}
          notice={notice}
          hasMore={Boolean(visibleData) && query.hasNextPage}
          loadingMore={query.isFetchingNextPage}
          allowPushInvite={role === 'USER' && allowPushInvite}
          initialAppointmentFilter={initialAppointmentFilter ?? false}
          onClose={onBack}
          onReload={retry}
          onPreferences={onPreferences}
          onRead={(id) => void run(id)}
          onReadAll={() => void run()}
          onOpen={(id) => void run(id, true)}
          onLoadMore={() => void query.fetchNextPage({ cancelRefetch: false })}
          {...(role === 'USER' ? { onDelete: setDeleteTarget } : {})}
          canOpen={(item) =>
            notificationDestination(item.action, role) !== null
          }
        />
        {confirmation}
      </>
    )
  return (
    <Screen onRefresh={() => query.refetch()}>
      <View style={styles.column}>
        <NotificationButton label="Về không gian của bạn" onPress={onBack} />
        <Text accessibilityRole="header" style={styles.title}>
          Thông báo của bạn
        </Text>
        <Text style={styles.muted}>
          Xem lời nhắc và cập nhật. Mở thông báo để tiếp tục đúng hoạt động.
        </Text>
        <NotificationButton
          label="Tùy chọn nhận thông báo"
          onPress={onPreferences}
        />
        {notice && (
          <Text accessibilityLiveRegion="polite" style={styles.body}>
            {notice}
          </Text>
        )}
        {role === 'USER' && (
          <NotificationButton
            label={
              onlyAppointments
                ? 'Xem tất cả thông báo'
                : 'Chỉ xem thông báo lịch hẹn'
            }
            onPress={() => setOnlyAppointments((value) => !value)}
          />
        )}
        {query.isPending ? (
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            Đang tải thông báo…
          </Text>
        ) : null}
        {query.isError && (
          <Text accessibilityRole="alert" style={styles.body}>
            {notificationError(query.error)}
          </Text>
        )}
        <NotificationButton
          label="Tải lại thông báo"
          disabled={query.isFetching || busy}
          onPress={retry}
        />
        {visibleData && (
          <>
            <Text accessibilityLiveRegion="polite" style={styles.body}>
              {unreadCount} thông báo chưa đọc
              {onlyAppointments ? ' trong hộp thư' : ''}
            </Text>
            {!onlyAppointments && (
              <NotificationButton
                label="Đánh dấu tất cả đã đọc"
                disabled={!ready || unreadCount === 0}
                onPress={() => void run()}
              />
            )}
            {!query.isError && items.length === 0 && (
              <Text style={styles.muted}>
                {onlyAppointments
                  ? 'Chưa có thông báo lịch hẹn trong các mục đã tải.'
                  : 'Chưa có thông báo. Những cập nhật mới sẽ xuất hiện tại đây.'}
              </Text>
            )}
            {items.map((item) => (
              <View key={item.id} style={styles.item}>
                <Text style={styles.heading}>{item.title}</Text>
                <Text style={styles.body}>{item.body}</Text>
                <Text style={styles.muted}>
                  {item.read ? 'Đã đọc' : 'Chưa đọc'} ·{' '}
                  {new Intl.DateTimeFormat('vi-VN', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                    timeZone: VIETNAM_TIME_ZONE,
                  }).format(new Date(item.createdAt))}
                </Text>
                {item.action &&
                  (notificationDestination(item.action, role) ? (
                    <NotificationButton
                      label={`Mở: ${item.title}`}
                      disabled={!ready}
                      onPress={() => void run(item.id, true)}
                    />
                  ) : (
                    <Text style={styles.muted}>
                      Liên kết này chưa khả dụng trong ứng dụng.
                    </Text>
                  ))}
                {role === 'USER' && (
                  <NotificationButton
                    label={`Xóa thông báo: ${item.title}`}
                    disabled={!ready}
                    onPress={() => setDeleteTarget(item)}
                  />
                )}
                {!item.read && (
                  <NotificationButton
                    label={`Đánh dấu đã đọc: ${item.title}`}
                    disabled={!ready}
                    onPress={() => void run(item.id)}
                  />
                )}
              </View>
            ))}
            {query.hasNextPage && (
              <NotificationButton
                label={
                  query.isFetchingNextPage
                    ? 'Đang tải thêm…'
                    : 'Xem thông báo cũ hơn'
                }
                disabled={busy || query.isFetching}
                onPress={() =>
                  void query.fetchNextPage({ cancelRefetch: false })
                }
              />
            )}
          </>
        )}
        {confirmation}
      </View>
    </Screen>
  )
}
export function NotificationInboxScreen(
  props: Omit<React.ComponentProps<typeof AccountInbox>, 'subject' | 'role'>,
) {
  const { session } = useSession()
  if (!session)
    return (
      <Screen>
        <Text style={styles.body}>Đăng nhập để xem thông báo.</Text>
      </Screen>
    )
  return (
    <AccountInbox
      key={`${session.subject}:${session.role}`}
      {...props}
      subject={session.subject}
      role={session.role}
    />
  )
}
