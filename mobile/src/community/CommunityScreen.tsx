import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useFocusEffect } from 'expo-router'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  BackHandler,
  type FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'

import { ApiError, isAccessLost } from '@/api/api-error'
import {
  runWithAccessLossClear,
  withAccessLossClear,
} from '@/query/access-loss'
import type { AssessmentApi } from '@/assessment/assessment-api'
import { HelpNowPanel } from '@/assessment/AssessmentJourneyScreen'
import { useSession } from '@/auth/session-context'
import { PressableScale } from '@/components/PressableScale'
import { Screen, type ScreenList } from '@/components/Screen'
import type { ResourceApi } from '@/resources/resource-api'
import type { CareProfileApi } from '@/profile/profile-api'
import type { ProfileAvatarApi } from '@/profile/avatar-api'
import { Txt } from '@/theme/dashboard'
import { spacing } from '@/theme/tokens'

import type { CommunityApi } from './community-api'
import type {
  CommunityPostKind,
  CommunitySummary,
  CommunityTopicCode,
  VersionedPost,
} from './community-contract'
import { setFeedMediaInView } from './community-feed-view'
import type { CommunityMediaTransport } from './community-media'
import { useReels } from './community-moments'
import { usePostCommands } from './community-reaction-hooks'
import { communityColors } from './community-theme'
import { CommunityComposer } from './CommunityComposer'
import { CommunityDetail } from './CommunityDetail'
import { CommunityFeedPost } from './CommunityFeedPost'
import { CommunityMePanel } from './CommunityMePanel'
import { CommunityMomentsPanel } from './CommunityMomentsPanel'
import { CommunityMomentsStrip } from './CommunityMomentsStrip'
import { CommunityReelsViewer } from './CommunityReelsViewer'
import { CommunityPostMenu } from './CommunityPostMenu'
import { CommunityProfileEditor } from './CommunityProfileEditor'
import {
  Avatar,
  Band,
  Chip,
  CommunityButton,
  CommunityHeader,
  CommunityIcon,
  CommunityMessage,
  communityMessage,
  communityStyles as styles,
  communityText,
  uniqueItems,
  IconButton,
  OfflineBanner,
  Reveal,
  SkeletonGroup,
  SkeletonPost,
  StateCard,
  CommunityTabBar,
  type CommunityTab,
} from './community-ui'

type Props = Readonly<{
  initialPostId?: string
  initialPanel?: 'feed' | 'moments' | 'me' | 'composer'
  api: CommunityApi
  resources: ResourceApi
  accountProfile?: Pick<CareProfileApi, 'getProfile'>
  avatarApi?: ProfileAvatarApi
  safety: AssessmentApi
  media: CommunityMediaTransport
  onBack: () => void
  onResource: (id: string) => void
  /** Tin nhắn tab: the route replaces this screen with the chat inbox. */
  onChat?: () => void
  onPeerChat?: (id: string) => void
}>
type Panel =
  'feed' | 'moments' | 'me' | 'composer' | 'detail' | 'profile' | 'help'

/** Entrance only: no other motion on safety help. */
function HelpPanel({
  safety,
  onBack,
}: Readonly<{ safety: AssessmentApi; onBack: () => void }>) {
  return (
    <Screen
      layout="dashboard"
      backgroundColor={communityColors.background}
      header={
        <CommunityHeader
          padded
          title="Hỗ trợ ngay"
          backLabel="Quay lại cộng đồng"
          onBack={onBack}
        />
      }
    >
      <View style={styles.column}>
        <Reveal step={0} style={local.helpTitle}>
          <CommunityIcon name="lifebuoy" color={communityColors.terracotta} />
          <Txt style={[communityText.body, local.helpText]}>
            Bạn chủ động tìm thông tin. MentalBridge không tự động gọi, điều
            phối hoặc liên hệ bên thứ ba.
          </Txt>
        </Reveal>
        <Reveal step={1}>
          <HelpNowPanel api={safety} defaultTrigger="HELP_NOW" />
        </Reveal>
      </View>
    </Screen>
  )
}

function AccountCommunityScreen({
  initialPostId,
  initialPanel = 'feed',
  api,
  resources,
  accountProfile,
  avatarApi,
  safety,
  media,
  onBack,
  onResource,
  onChat,
  onPeerChat,
  subject,
}: Props & { subject: string }) {
  const client = useQueryClient()
  const [panel, setPanel] = useState<Panel>(
    initialPostId ? 'detail' : initialPanel,
  )
  const [topics, setTopics] = useState<CommunityTopicCode[]>([])
  const [postId, setPostId] = useState<string | null>(initialPostId ?? null)
  const [editing, setEditing] = useState<VersionedPost | null>(null)
  const [composeKind, setComposeKind] = useState<CommunityPostKind>('POST')
  const [notice, setNotice] = useState<string | null>(null)
  // The post id of the reel open in the viewer.
  const [viewer, setViewer] = useState<string | null>(null)
  // Where the post detail returns to: Trang của tôi when opened from its saved grid.
  const [origin, setOrigin] = useState<'feed' | 'me'>('feed')
  const [menu, setMenu] = useState<{ postId: string; open: boolean } | null>(
    null,
  )
  const browsing = panel === 'feed' || panel === 'moments' || panel === 'me'
  const topicQuery = useQuery({
    queryKey: ['community', subject, 'topics'],
    queryFn: () => api.topics(),
  })
  // Same key as the profile editor: its saves invalidate this avatar too.
  const profileQuery = useQuery({
    queryKey: ['community', subject, 'profile'],
    queryFn: withAccessLossClear(() => api.profile()),
    enabled: browsing,
  })
  const query = useInfiniteQuery({
    queryKey: ['community', subject, 'feed', topics],
    enabled: browsing,
    initialPageParam: undefined as string | undefined,
    queryFn: (context) =>
      runWithAccessLossClear(context, () =>
        api.feed(topics, context.pageParam),
      ),
    getNextPageParam: (page) => (page.hasMore ? page.nextCursor : undefined),
    staleTime: 0,
  })
  const { query: reelsQuery, moments } = useReels(api, subject, browsing)
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ['community', subject] })
  }
  const feedList = useRef<FlatList<CommunitySummary>>(null)
  const [reloading, setReloading] = useState(false)
  // Back from another route (chat, member page): the stack kept this screen mounted, so reload it.
  const focusedBefore = useRef(false)
  useFocusEffect(
    useCallback(() => {
      if (!focusedBefore.current) {
        focusedBefore.current = true
        return
      }
      void client.invalidateQueries({ queryKey: ['community', subject] })
    }, [client, subject]),
  )
  const commands = usePostCommands(api, subject, refresh)
  // Cards stagger in once; pagination and refetches do not replay the entrance.
  const [arrived, setArrived] = useState(false)
  const markArrived = useCallback(() => setArrived(true), [])
  useEffect(() => {
    if (panel === 'composer') return
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (panel === 'feed') return false
        setPanel(
          panel === 'profile' ? 'me' : panel === 'detail' ? origin : 'feed',
        )
        return true
      },
    )
    return () => subscription.remove()
  }, [panel, origin])
  const closeViewer = useCallback(() => setViewer(null), [])
  const openPost = (id: string, from: 'feed' | 'me' = 'feed') => {
    setViewer(null)
    setPostId(id)
    setNotice(null)
    setOrigin(from)
    setPanel('detail')
  }
  const feed = () => {
    setPanel('feed')
    setEditing(null)
  }
  const savedPost = async (value: VersionedPost) => {
    await refresh()
    setEditing(null)
    if (value.post.kind === 'REEL') {
      // A reel has no article page: reload the Reels feed (inactive until now) and play it there.
      await client.refetchQueries({ queryKey: ['community', subject, 'reels'] })
      setViewer(value.post.postId)
      setPanel('moments')
      return
    }
    setPostId(value.post.postId)
    setPanel('detail')
    setNotice('Chia sẻ đã được lưu.')
  }
  const startCompose = (kind: CommunityPostKind) => {
    setEditing(null)
    setNotice(null)
    setComposeKind(kind)
    setPanel('composer')
  }
  const compose = () => startCompose('POST')
  // "Tạo" in the moments strip and tab opens the composer on Reels.
  const composeReel = () => startCompose('REEL')
  const selectTab = (tab: CommunityTab) => {
    if (tab === 'compose') compose()
    else if (tab === 'chat') onChat?.()
    else if (tab === 'feed' && panel === 'feed') {
      // Tap on the tab already open: back to the top and reload.
      feedList.current?.scrollToOffset({ offset: 0, animated: true })
      if (!reloading) {
        setReloading(true)
        refresh()
          .catch(() => undefined)
          .finally(() => setReloading(false))
      }
    } else {
      if (tab === 'me') void profileQuery.refetch({ cancelRefetch: false })
      setPanel(tab)
    }
  }
  const tabBar = (active: Exclude<CommunityTab, 'compose' | 'chat'>) => (
    <CommunityTabBar active={active} onSelect={selectTab} />
  )
  const profile = isAccessLost(profileQuery.error)
    ? undefined
    : profileQuery.data?.profile
  const posts = isAccessLost(query.error)
    ? []
    : uniqueItems(
        query.data?.pages.flatMap((page) => page.items) ?? [],
        (post) => post.postId,
      )
  const retryFeed = () => {
    if (query.isFetchNextPageError && !isAccessLost(query.error))
      void query.fetchNextPage({ cancelRefetch: false })
    else void query.refetch({ cancelRefetch: false })
  }
  const retryReels = () => {
    if (reelsQuery.isFetchNextPageError && !isAccessLost(reelsQuery.error))
      void reelsQuery.fetchNextPage({ cancelRefetch: false })
    else void reelsQuery.refetch({ cancelRefetch: false })
  }
  const openMoment = (index: number) =>
    setViewer(moments[index]?.postId ?? null)
  // The posts at least 60 % on screen: only their videos may play (stable callback, a FlatList cannot swap it).
  const onViewable = useCallback<
    NonNullable<ScreenList<CommunitySummary>['onViewableItemsChanged']>
  >(
    ({ viewableItems }) =>
      setFeedMediaInView(
        new Set(
          viewableItems.flatMap(({ item }) =>
            item.media.map((media) => media.mediaId),
          ),
        ),
      ),
    [],
  )
  // Leaving the feed list (another panel, unmount): no list reports any more, so every video counts as in view again.
  useEffect(() => () => setFeedMediaInView(null), [panel])
  const reels = moments.flatMap((post) =>
    post.media
      .filter((media) => media.type === 'VIDEO')
      .map((media) => ({
        id: [post.postId, media.mediaId].join(':'),
        media,
        post,
      })),
  )
  const initialReel =
    viewer === null
      ? undefined
      : reels.find((reel) => reel.post.postId === viewer)
  const overlay = initialReel ? (
    <CommunityReelsViewer
      items={reels}
      initialId={initialReel.id}
      api={api}
      onClose={closeViewer}
      onOpenPost={openPost}
      onLoadMore={
        reelsQuery.hasNextPage && !reelsQuery.isFetchingNextPage
          ? () => void reelsQuery.fetchNextPage()
          : undefined
      }
    />
  ) : null
  // The panel under the viewer stays mounted but silent for screen readers.
  const withViewer = (screen: ReactNode) => (
    <View style={local.fill}>
      <View
        accessibilityElementsHidden={overlay !== null}
        importantForAccessibility={overlay ? 'no-hide-descendants' : 'auto'}
        style={local.fill}
      >
        {screen}
      </View>
      {overlay}
    </View>
  )
  const own = profile && {
    displayName: profile.displayName,
    avatarPreset: profile.avatarPreset,
    avatarImage: profile.avatarImage,
    state:
      profile.status === 'ACTIVE' ? ('ACTIVE' as const) : ('DELETED' as const),
  }
  if (panel === 'detail' && postId)
    return (
      <CommunityDetail
        key={postId}
        api={api}
        subject={subject}
        postId={postId}
        own={own || undefined}
        onBack={() => {
          setEditing(null)
          setPanel(origin)
        }}
        onEdit={(value) => {
          setEditing(value)
          setPanel('composer')
        }}
        onHelp={() => setPanel('help')}
        onResource={onResource}
        {...(onPeerChat ? { onPeerChat } : {})}
        onGone={(message) => {
          setNotice(message)
          feed()
        }}
      />
    )
  if (panel === 'composer')
    return (
      <CommunityComposer
        api={api}
        resources={resources}
        subject={subject}
        initial={editing}
        initialKind={composeKind}
        author={own || undefined}
        transport={media}
        onCancel={feed}
        onSaved={(value) => void savedPost(value)}
      />
    )
  if (panel === 'profile')
    return (
      <CommunityProfileEditor
        api={api}
        subject={subject}
        {...(accountProfile ? { accountProfile } : {})}
        {...(avatarApi ? { avatarApi } : {})}
        onBack={() => setPanel('me')}
      />
    )
  if (panel === 'help') return <HelpPanel safety={safety} onBack={feed} />
  if (panel === 'moments')
    return withViewer(
      <CommunityMomentsPanel
        key="moments"
        moments={moments}
        loading={reelsQuery.isPending}
        failed={reelsQuery.isError}
        hasMore={reelsQuery.hasNextPage}
        loadingMore={reelsQuery.isFetchingNextPage}
        onRetry={retryReels}
        onMore={() => void reelsQuery.fetchNextPage({ cancelRefetch: false })}
        onOpen={openMoment}
        onCreate={composeReel}
        footer={tabBar('moments')}
      />,
    )
  if (panel === 'me')
    return (
      <CommunityMePanel
        key="me"
        api={api}
        subject={subject}
        own={own || undefined}
        footer={tabBar('me')}
        profileState={
          profileQuery.isPending
            ? 'loading'
            : profileQuery.isError && !profile
              ? 'error'
              : !profile
                ? 'missing'
                : profile.status === 'DELETED'
                  ? 'deleted'
                  : 'ready'
        }
        profileStale={profileQuery.isError && Boolean(profile)}
        onReloadProfile={() => void profileQuery.refetch()}
        onEditProfile={() => setPanel('profile')}
        onHelp={() => setPanel('help')}
        onOpenPost={(id) => openPost(id, 'me')}
      />
    )
  const topicLabels = new Map<string, string>(
    topicQuery.data?.map((topic) => [topic.code, topic.label]),
  )
  const loading = query.isPending
  const showFeed = query.isSuccess || posts.length > 0
  const shownPosts = showFeed ? posts : NO_POSTS
  return withViewer(
    <Screen
      key="feed"
      layout="bleed"
      listRef={feedList}
      onRefresh={refresh}
      refreshing={reloading}
      backgroundColor={communityColors.background}
      header={
        <CommunityHeader
          padded
          size="large"
          title="Cộng đồng"
          backLabel="Về không gian của bạn"
          onBack={onBack}
        />
      }
      footer={tabBar('feed')}
      list={{
        data: shownPosts,
        keyExtractor: (post) => post.postId,
        renderItem: ({ item: post, index }) => (
          <CommunityFeedPost
            post={post}
            topicLabels={topicLabels}
            step={index}
            animate={!arrived}
            commands={commands}
            onEntered={markArrived}
            onMenu={() => setMenu({ postId: post.postId, open: true })}
            onOpen={() => openPost(post.postId)}
          />
        ),
        onViewableItemsChanged: onViewable,
        viewabilityConfig: FEED_VIEWABILITY,
        windowSize: 5,
        initialNumToRender: 3,
        maxToRenderPerBatch: 3,
        removeClippedSubviews: Platform.OS === 'android',
        listFooter: showFeed ? (
          <View style={local.pad}>
            {query.hasNextPage && !query.isError && (
              <CommunityButton
                label="Xem thêm chia sẻ"
                disabled={query.isFetching}
                onPress={() =>
                  void query.fetchNextPage({ cancelRefetch: false })
                }
              />
            )}
            <CommunityButton
              variant="quiet"
              label="Tải lại danh sách"
              disabled={query.isFetching}
              onPress={() => void query.refetch()}
            />
          </View>
        ) : null,
      }}
    >
      <OfflineBanner inset />
      <Reveal step={0}>
        <CommunityMomentsStrip
          moments={moments}
          onCreate={composeReel}
          onOpen={openMoment}
        />
      </Reveal>
      <Band />
      <Reveal step={1} style={local.compose}>
        <Avatar author={own || undefined} size={38} />
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Viết chia sẻ"
          hitSlop={{ top: 2, bottom: 2 }}
          scaleTo={0.98}
          onPress={compose}
          style={local.pill}
        >
          <Txt style={local.pillText}>Hôm nay bạn muốn chia sẻ điều gì?</Txt>
        </PressableScale>
        <IconButton
          icon="image-outline"
          label="Thêm ảnh hoặc video"
          onPress={compose}
        />
      </Reveal>
      <Reveal step={2}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={local.chips}
        >
          <Chip
            label="Tất cả"
            selected={topics.length === 0}
            onPress={() => setTopics([])}
          />
          {topicQuery.data?.map((topic) => {
            const selected = topics.includes(topic.code)
            return (
              <Chip
                key={topic.code}
                label={topic.label}
                selected={selected}
                disabled={!selected && topics.length >= 3}
                onPress={() =>
                  setTopics((values) =>
                    values.includes(topic.code)
                      ? values.filter((code) => code !== topic.code)
                      : [...values, topic.code],
                  )
                }
              />
            )
          })}
        </ScrollView>
        {topicQuery.isError && (
          <View style={local.pad}>
            <CommunityMessage>Chưa thể tải danh sách chủ đề.</CommunityMessage>
            <CommunityButton
              variant="quiet"
              label="Tải lại chủ đề"
              onPress={() => void topicQuery.refetch()}
            />
          </View>
        )}
      </Reveal>
      <Band />
      {(notice || commands.error) && (
        <View style={local.pad}>
          {notice && <CommunityMessage>{notice}</CommunityMessage>}
          {commands.error && (
            <CommunityMessage>{commands.error}</CommunityMessage>
          )}
        </View>
      )}
      {loading ? (
        <SkeletonGroup label="Đang tải các chia sẻ còn hiển thị…">
          <SkeletonPost />
          <SkeletonPost />
          <SkeletonPost />
        </SkeletonGroup>
      ) : null}
      {query.isError && (
        <StateCard
          tone="error"
          icon="alert-circle-outline"
          title={
            query.isFetchNextPageError
              ? 'Chưa tải được các chia sẻ cũ hơn.'
              : 'Bảng tin cộng đồng tạm thời chưa tải được.'
          }
          body={
            query.error instanceof ApiError &&
            [401, 403].includes(query.error.status ?? 0)
              ? communityMessage(query.error)
              : undefined
          }
          actionLabel="Thử lại"
          onAction={retryFeed}
        />
      )}
      {query.isSuccess && posts.length === 0 && (
        <StateCard
          icon="text-box-outline"
          title="Chưa có chia sẻ hiển thị cho chủ đề này."
          actionLabel={
            topics.length > 0 ? 'Xem tất cả chủ đề' : 'Viết chia sẻ đầu tiên'
          }
          onAction={topics.length > 0 ? () => setTopics([]) : compose}
        />
      )}
      <CommunityPostMenu
        api={api}
        subject={subject}
        postId={menu?.postId ?? ''}
        open={menu?.open ?? false}
        onClose={() => setMenu((value) => value && { ...value, open: false })}
        onEdit={(value) => {
          setEditing(value)
          setPanel('composer')
        }}
        onHelp={() => {
          setMenu(null)
          setPanel('help')
        }}
        onHidden={async () => {
          setMenu(null)
          setNotice(
            'Nội dung không còn hiển thị với bạn. Danh sách đã được tải lại theo quyền hiện tại.',
          )
          await refresh()
        }}
        onRefresh={refresh}
        onPeerChat={
          onPeerChat
            ? (id) => {
                setMenu(null)
                onPeerChat(id)
              }
            : undefined
        }
      />
    </Screen>,
  )
}

export function CommunityScreen(props: Props) {
  const { session, signOut } = useSession()
  if (!session || session.role !== 'USER')
    return (
      <Screen backgroundColor={communityColors.background}>
        <View style={styles.column}>
          <Txt accessibilityRole="header" style={styles.title}>
            Cộng đồng đồng hành
          </Txt>
          <StateCard
            icon="lock-outline"
            title="Bạn cần đăng nhập bằng tài khoản cá nhân để dùng cộng đồng."
            actionLabel="Đăng nhập lại"
            onAction={() => void signOut()}
          />
        </View>
      </Screen>
    )
  return (
    <AccountCommunityScreen
      key={`${session.subject}:${props.initialPostId ?? props.initialPanel ?? 'feed'}`}
      {...props}
      subject={session.subject}
    />
  )
}

const NO_POSTS: CommunitySummary[] = []
// A post counts as on screen once 60 % of it is: the first video there may play.
const FEED_VIEWABILITY = { itemVisiblePercentThreshold: 60 }

const local = StyleSheet.create({
  fill: { flex: 1 },
  compose: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  pill: {
    backgroundColor: communityColors.soft,
    borderRadius: 20,
    flex: 1,
    height: 40,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  pillText: { color: communityColors.inkSoft, fontSize: 14.5, lineHeight: 20 },
  chips: {
    gap: spacing.sm,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.md,
  },
  pad: { gap: spacing.sm, padding: spacing.md },
  helpTitle: {
    alignItems: 'center',
    backgroundColor: communityColors.soft,
    borderRadius: 14,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
  },
  helpText: { flex: 1 },
})
