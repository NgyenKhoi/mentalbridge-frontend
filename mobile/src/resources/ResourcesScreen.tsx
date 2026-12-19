import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import {
  skipToken,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  ImageBackground,
  Linking,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { Text, TextInput } from '@/components/Text'

import { ApiError, isAccessLost } from '@/api/api-error'
import {
  runWithAccessLossClear,
  withAccessLossClear,
} from '@/query/access-loss'
import { useSession } from '@/auth/session-context'
import { AppIcon } from '@/components/AppIcon'
import { PressableScale } from '@/components/PressableScale'
import { PrimaryButton } from '@/components/PrimaryButton'
import { Screen } from '@/components/Screen'
import { CRISIS_SUPPORT_CONTENT } from '@/crisis-support/crisis-support-content'
import type { EmotionApi } from '@/emotion/emotion-api'
import { useResourceAssist } from '@/mam/assist/use-resource-assist'
import { publishMamResources } from '@/mam/core/mam-resources'
import { useMamPageTarget } from '@/mam/use-mam-target'
import type { RewardApi } from '@/rewards/reward-api'
import type { SupportPlanActionApi } from '@/support-plan/support-plan-action-api'
import { colors, radii, spacing } from '@/theme/tokens'

import { PlanResourcesSection } from './PlanResourcesSection'
import { ResourceBingoCard } from './ResourceBingoCard'
import { ResourceCard, type ResourceCardKind } from './ResourceCatalogueCard'
import {
  EnergyCard,
  Reveal,
  type TodayEmotionState,
} from './ResourceHubWidgets'
import { ResourceStatePanel } from './ResourceSticker'
import type { ResourceApi } from './resource-api'
import { resourceArtwork } from './resource-artwork'
import type { ResourceCategory } from './resource-contract'
import type { ResourceHubApi } from './resource-hub-api'
import {
  curateResources,
  difficultyFilters,
  heroDateLabel,
  heroTitle,
  localDateInTimeZone,
  matchesDifficultyFilter,
  pickFeature,
  progressFor,
  recentLocalDates,
  shiftLocalDate,
  type DifficultyFilter,
} from './resource-model'

type SelectedCategory = ResourceCategory | 'ALL'
const emergency = CRISIS_SUPPORT_CONTENT.contacts[0]
const MOSS = '#1C4A3C'
const INK = '#16302A'
const MUTED = '#546B60'
const LINE = '#E4EBE7'
const FIRST_FOLD = 5

function apiMessage(error: unknown, action: string) {
  if (error instanceof ApiError && error.status === 401)
    return 'Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.'
  if (error instanceof ApiError && error.status === 403)
    return 'Tài khoản này không có quyền xem tài nguyên dành cho người dùng.'
  return `Chưa thể ${action} lúc này. Hãy thử lại sau.`
}
function StateMessage({
  children,
  tone = 'neutral',
}: Readonly<{
  children: string
  tone?: 'neutral' | 'error'
}>) {
  return (
    <Text
      accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'polite'}
      style={[styles.copy, tone === 'error' && styles.error]}
    >
      {children}
    </Text>
  )
}
function callEmergency() {
  void Linking.openURL(`tel:${emergency.phone}`).catch(() =>
    Alert.alert('Chưa thể mở ứng dụng gọi điện', emergency.phone),
  )
}

export function ResourcesScreen({
  api,
  hubApi,
  emotionApi,
  rewardApi,
  planApi,
  now = () => new Date(),
  timezone: timezoneOverride,
  initialDate,
  initialCategory = 'ALL',
  onBack,
  onHome,
  onOpenResource,
}: Readonly<{
  api: ResourceApi
  hubApi?: ResourceHubApi
  emotionApi?: EmotionApi
  rewardApi?: RewardApi
  planApi?: SupportPlanActionApi
  now?: () => Date
  timezone?: string
  initialDate?: string
  // Only handed back to the detail route (its back link); the hub no longer filters by category.
  initialCategory?: SelectedCategory
  onBack: () => void
  onHome?: () => void
  onOpenResource: (
    resourceId: string,
    localDate: string,
    category: SelectedCategory,
  ) => void
}>) {
  const { session, signOut } = useSession()
  const subject = session?.subject
  const isUser = session?.role === 'USER'
  const client = useQueryClient()
  useResourceAssist()
  useMamPageTarget({ kind: 'resources.page' })
  const timezone =
    timezoneOverride ??
    Intl.DateTimeFormat().resolvedOptions().timeZone ??
    'Asia/Ho_Chi_Minh'
  const today = localDateInTimeZone(now(), timezone)
  const dates = useMemo(() => recentLocalDates(today), [today])
  const date = initialDate && dates.includes(initialDate) ? initialDate : today
  // The difficulty filter outlives the screen for the session: the query cache is the in-memory store.
  const filterKey = ['resources-difficulty-filter', subject] as const
  const [filter, setFilterState] = useState<DifficultyFilter>(
    () => client.getQueryData<DifficultyFilter>(filterKey) ?? 'all',
  )
  const [expanded, setExpanded] = useState(false)
  const [search, setSearch] = useState('')
  const [savedOnly, setSavedOnly] = useState(false)
  const catalogueRef = useRef<View>(null)
  const planRef = useRef<View>(null)
  const columnRef = useRef<View>(null)
  const scrollRef = useRef<ScrollView>(null)
  const searchRef = useRef<TextInput>(null)
  const bookmarkSaving = useRef(false)
  const enabled = Boolean(subject && isUser)
  const setFilter = (next: DifficultyFilter) => {
    client.setQueryData(filterKey, next)
    setFilterState(next)
    setExpanded(false)
  }

  const catalogueQuery = useInfiniteQuery({
    queryKey: ['resources', subject, 'vi-VN'] as const,
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: (context) =>
      runWithAccessLossClear(context, () =>
        api.listResources({
          locale: 'vi-VN',
          limit: 100,
          ...(context.pageParam ? { cursor: context.pageParam } : {}),
        }),
      ),
    getNextPageParam: (page) => page.nextCursor,
  })
  // The hub shows the whole catalogue, so later pages load by themselves.
  const { hasNextPage, isFetching, isError, fetchNextPage } = catalogueQuery
  useEffect(() => {
    if (hasNextPage && !isFetching && !isError)
      void fetchNextPage({ cancelRefetch: false })
  }, [hasNextPage, isFetching, isError, fetchNextPage])
  const progressFrom = shiftLocalDate(today, -14)
  const progressQuery = useQuery({
    queryKey: ['resource-progress', subject, progressFrom, today] as const,
    enabled,
    queryFn: withAccessLossClear(() => api.listProgress(progressFrom, today)),
  })
  const emotionQuery = useQuery({
    queryKey: ['emotion-check-in', subject, 'history', 30],
    enabled: enabled && Boolean(emotionApi),
    queryFn: emotionApi
      ? withAccessLossClear(() => emotionApi.listCheckIns(30))
      : skipToken,
    retry: false,
  })
  const planQuery = useQuery({
    queryKey: ['resources-plan-actions', subject, today] as const,
    enabled: enabled && Boolean(hubApi),
    queryFn: hubApi
      ? withAccessLossClear(() => hubApi.getPlanActions(today))
      : skipToken,
    retry: false,
  })
  const planProjection = isAccessLost(planQuery.error)
    ? undefined
    : planQuery.data
  const planActive = planProjection?.planState === 'ACTIVE'
  // The journey answers 409 without an ACTIVE plan, so it is only asked for one. Past days that fail are skipped.
  const journeysQuery = useQuery({
    queryKey: [
      'resource-journeys',
      subject,
      today,
      timezone,
      planProjection?.supportPlanId,
      planProjection?.supportPlanVersion,
    ] as const,
    enabled: enabled && planActive,
    queryFn:
      hubApi && planActive
        ? withAccessLossClear(() =>
            Promise.all(
              dates.map(async (day) => {
                try {
                  return {
                    date: day,
                    journey: await hubApi.getJourney(
                      day,
                      timezone,
                      day === today ? planProjection : undefined,
                    ),
                    status: null,
                  }
                } catch (error) {
                  return {
                    date: day,
                    journey: null,
                    status: error instanceof ApiError ? error.status : 0,
                  }
                }
              }),
            ),
          )
        : skipToken,
    retry: false,
  })
  const bookmarkKey = ['resource-bookmarks', subject] as const
  const bookmarks = useQuery({
    queryKey: bookmarkKey,
    enabled: enabled && Boolean(rewardApi),
    queryFn: rewardApi
      ? withAccessLossClear(() => rewardApi.getBookmarks())
      : skipToken,
    retry: false,
  })
  const bookmarkMutation = useMutation({
    mutationFn: async ({ id, saved }: { id: string; saved: boolean }) => {
      if (!rewardApi) throw new Error('Bookmarks unavailable')
      if (saved) await rewardApi.deleteBookmark(id)
      else await rewardApi.saveBookmark(id)
    },
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: bookmarkKey })
      bookmarkSaving.current = false
    },
  })
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return
      for (const queryKey of [
        ['resource-progress', subject],
        ['resource-bookmarks', subject],
        ['emotion-check-in', subject, 'history'],
        ['resources-plan-actions', subject],
        ['resource-journeys', subject],
        ['resources-bingo-plan', subject],
      ])
        void client.invalidateQueries({ queryKey })
    }, [client, enabled, subject]),
  )

  // Mầm answers a held card from the published catalogue item only (title, kind, minutes, source).
  const cataloguePages = isAccessLost(catalogueQuery.error)
    ? undefined
    : catalogueQuery.data?.pages
  useEffect(
    () =>
      publishMamResources(
        (cataloguePages ?? []).flatMap((page) => page.data),
        (resource) => `/resources/${resource.id}`,
      ),
    [cataloguePages],
  )

  if (!enabled)
    return (
      <Screen>
        <Text accessibilityRole="header" style={styles.pageTitle}>
          Tài nguyên hỗ trợ
        </Text>
        <StateMessage tone="error">
          {!subject
            ? 'Bạn cần đăng nhập bằng tài khoản cá nhân để xem tài nguyên.'
            : 'Tài khoản này không có quyền xem tài nguyên dành cho người dùng.'}
        </StateMessage>
        <PrimaryButton
          label={!subject ? 'Đăng nhập lại' : 'Quay lại'}
          size="primary"
          onPress={() => {
            if (!subject) void signOut()
            else onBack()
          }}
        />
      </Screen>
    )
  const pages = cataloguePages ?? []
  const resources = pages
    .flatMap((page) => page.data)
    .filter(
      (item, index, all) =>
        all.findIndex((entry) => entry.id === item.id) === index,
    )
  const unavailable = pages.some((page) => page.fallback === 'unavailable')
  const progress = isAccessLost(progressQuery.error)
    ? []
    : (progressQuery.data ?? [])
  const feature = pickFeature(resources)
  const media = resources.find((resource) => resource.category === 'VIDEO')
  const savedIds = new Set(
    isAccessLost(bookmarks.error)
      ? []
      : bookmarks.data?.map((item) => item.resourceId),
  )
  const keyword = search.trim().toLocaleLowerCase('vi-VN')
  const filtered = resources.filter(
    (resource) =>
      matchesDifficultyFilter(resource, filter) &&
      (!savedOnly || savedIds.has(resource.id)) &&
      (!keyword ||
        `${resource.title} ${resource.summary}`
          .toLocaleLowerCase('vi-VN')
          .includes(keyword)),
  )
  const curated = curateResources(filtered)
  const visible = expanded ? curated : curated.slice(0, FIRST_FOLD)
  const open = (resourceId: string, day = date) =>
    onOpenResource(resourceId, day, initialCategory)

  const checkIn = emotionQuery.data?.items.find(
    (entry) => entry.localDate === today,
  )
  const emotion: TodayEmotionState = checkIn
    ? { phase: 'ready', checkIn }
    : emotionQuery.isError
      ? { phase: 'error' }
      : emotionQuery.isPending && emotionApi
        ? { phase: 'loading' }
        : { phase: 'empty' }
  const journeys = journeysQuery.data ?? []
  const todayJourney = planActive
    ? journeys.find((item) => item.date === today)?.journey
    : undefined
  const streak = todayJourney?.progress.practiceStreakDays
  const todayActions =
    planProjection?.actions.filter(
      (action) => action.today && action.today.displayState !== 'SKIPPED',
    ) ?? []
  const completedActions = todayActions.filter(
    (action) => action.today?.displayState === 'COMPLETED',
  ).length
  const partialHistory = journeys.some(
    (item) =>
      item.date !== today && item.status !== null && item.status !== 404,
  )
  const planWidget =
    planProjection && planProjection.planState !== 'NONE'
      ? {
          completed: completedActions,
          total: todayActions.length,
          jumpLabel:
            planActive && todayActions.length === 0
              ? 'Xem lịch hoạt động trong kế hoạch'
              : 'Hoạt động trong kế hoạch hôm nay',
        }
      : null

  const scrollTo = (target: View | null) => {
    if (!target || !columnRef.current) return
    target.measureLayout(columnRef.current, (_x, y) =>
      scrollRef.current?.scrollTo({ y, animated: true }),
    )
  }
  const bookmarkReady = Boolean(rewardApi) && bookmarks.isSuccess
  const featureSaved = feature ? savedIds.has(feature.id) : false
  const todayLabel = `${heroDateLabel(today)} · Nuôi dưỡng tâm trí`

  const pageState = catalogueQuery.isPending
    ? {
        variant: 'garden' as const,
        title: 'Đang chuẩn bị góc tài nguyên…',
        body: 'Một chút nữa, bạn có thể chọn hoạt động phù hợp với mình.',
        tone: 'status' as const,
      }
    : catalogueQuery.isError && !resources.length
      ? {
          variant: 'rest' as const,
          title: 'Góc tài nguyên đang nghỉ một chút',
          body:
            catalogueQuery.error instanceof ApiError &&
            [401, 403].includes(catalogueQuery.error.status ?? 0)
              ? apiMessage(catalogueQuery.error, 'tải danh sách tài nguyên')
              : 'Tiến độ đã lưu của bạn vẫn an toàn. Hãy thử tải lại sau ít phút.',
          tone: 'alert' as const,
        }
      : unavailable
        ? {
            variant: 'rest' as const,
            title: 'Góc tài nguyên đang nghỉ một chút',
            body: 'Tiến độ đã lưu của bạn vẫn an toàn. Hãy thử tải lại sau ít phút.',
            tone: 'alert' as const,
          }
        : !resources.length
          ? {
              variant: 'garden' as const,
              title: 'Chưa có tài nguyên',
              body: 'Khi tài nguyên mới sẵn sàng, chúng sẽ xuất hiện ở đây.',
              tone: 'status' as const,
            }
          : null

  return (
    <Screen
      layout="dashboard"
      backgroundColor="#f5faf7"
      scrollRef={scrollRef}
      contentRef={columnRef}
    >
      <View style={styles.stack}>
        <Reveal step={0} style={styles.masthead}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Về trang chủ"
            accessibilityHint="Mở trang chủ MentalBridge"
            hitSlop={4}
            onPress={onHome ?? (() => router.replace('/(user)/user'))}
            style={[styles.iconButton, styles.primaryBackground]}
          >
            <AppIcon name="home" size={22} color={colors.white} />
          </PressableScale>
          <View style={styles.flex}>
            <Text style={styles.brand}>Tài nguyên</Text>
            <Text style={styles.brandCaption}>MENTALBRIDGE</Text>
          </View>
          <PressableScale
            hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel="Cần hỗ trợ ngay"
            accessibilityHint={`Gọi ${emergency.name}`}
            onPress={callEmergency}
            style={styles.sos}
          >
            <MaterialCommunityIcons
              accessibilityElementsHidden
              color="#733116"
              importantForAccessibility="no-hide-descendants"
              name="lifebuoy"
              size={16}
            />
            <Text style={styles.sosText}>SOS</Text>
          </PressableScale>
          <PressableScale
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Tìm tài nguyên"
            onPress={() => {
              scrollTo(catalogueRef.current)
              searchRef.current?.focus()
            }}
            style={styles.iconButton}
          >
            <MaterialCommunityIcons
              accessible={false}
              name="magnify"
              size={24}
              color={colors.tealDeep}
            />
          </PressableScale>
          <PressableScale
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Mở hồ sơ cá nhân"
            onPress={() => router.push('/(user)/profile')}
            style={[styles.iconButton, styles.softBackground]}
          >
            <MaterialCommunityIcons
              accessible={false}
              name="account-outline"
              size={24}
              color={colors.tealDeep}
            />
          </PressableScale>
        </Reveal>

        {pageState ? (
          <Reveal step={1}>
            <ResourceStatePanel
              {...pageState}
              {...(pageState.tone === 'alert'
                ? { onRetry: () => void catalogueQuery.refetch() }
                : {})}
            />
          </Reveal>
        ) : (
          <>
            {feature ? (
              <Reveal step={1}>
                <ImageBackground
                  source={resourceArtwork(feature).src}
                  imageStyle={styles.heroImage}
                  style={styles.hero}
                >
                  <View style={styles.heroShade}>
                    <View style={styles.heroTop}>
                      <Text style={styles.heroBadge}>
                        ● Hoạt động gợi ý hôm nay
                      </Text>
                      {bookmarkReady ? (
                        <PressableScale
                          hitSlop={4}
                          accessibilityRole="button"
                          accessibilityLabel={
                            featureSaved
                              ? 'Bỏ lưu hoạt động nổi bật'
                              : 'Lưu hoạt động nổi bật'
                          }
                          accessibilityState={{
                            selected: featureSaved,
                            disabled: bookmarkMutation.isPending,
                          }}
                          disabled={bookmarkMutation.isPending}
                          onPress={() => {
                            if (bookmarkSaving.current) return
                            bookmarkSaving.current = true
                            bookmarkMutation.mutate({
                              id: feature.id,
                              saved: featureSaved,
                            })
                          }}
                          style={styles.bookmark}
                        >
                          <MaterialCommunityIcons
                            accessible={false}
                            name={
                              featureSaved ? 'bookmark' : 'bookmark-outline'
                            }
                            size={22}
                            color={colors.white}
                          />
                        </PressableScale>
                      ) : null}
                      {rewardApi && bookmarks.isError ? (
                        <PressableScale
                          hitSlop={4}
                          accessibilityRole="button"
                          accessibilityLabel="Chưa tải được mục đã lưu. Thử lại"
                          onPress={() => void bookmarks.refetch()}
                          style={styles.bookmark}
                        >
                          <MaterialCommunityIcons
                            accessible={false}
                            name="refresh"
                            size={22}
                            color={colors.white}
                          />
                        </PressableScale>
                      ) : null}
                    </View>
                    <View style={styles.heroContent}>
                      <Text style={styles.heroDate}>
                        {todayLabel.toLocaleUpperCase('vi-VN')}
                      </Text>
                      <Text accessibilityRole="header" style={styles.heroTitle}>
                        {heroTitle(feature)}
                      </Text>
                      <Text numberOfLines={2} style={styles.heroCopy}>
                        {feature.summary}
                      </Text>
                      <View style={styles.heroActions}>
                        <PrimaryButton
                          label={`Bắt đầu bài tập hôm nay · ${feature.expectedDurationMinutes} phút`}
                          tone="light"
                          size="primary"
                          labelStyle={styles.heroCtaLabel}
                          onPress={() => open(feature.id)}
                        />
                        {media ? (
                          <PressableScale
                            accessibilityRole="button"
                            hitSlop={{ top: 4, bottom: 4 }}
                            onPress={() => open(media.id)}
                            style={styles.glassButton}
                          >
                            <MaterialCommunityIcons
                              accessible={false}
                              name="music-note"
                              size={18}
                              color={colors.white}
                            />
                            <Text style={styles.glassLabel}>
                              Xem nội dung nghe nhìn
                            </Text>
                          </PressableScale>
                        ) : null}
                      </View>
                    </View>
                  </View>
                </ImageBackground>
              </Reveal>
            ) : null}

            {hubApi ? (
              <Reveal step={2}>
                <View ref={planRef} collapsable={false}>
                  <PlanResourcesSection
                    plan={planProjection}
                    loading={planQuery.isPending}
                    error={planQuery.error}
                    onRetry={() => void planQuery.refetch()}
                    onOpen={(action) => open(action.resource.resourceId, today)}
                  >
                    {rewardApi &&
                    planApi &&
                    planProjection?.planState !== 'NONE' ? (
                      <ResourceBingoCard
                        api={rewardApi}
                        planApi={planApi}
                        subject={subject!}
                        today={today}
                        timezone={timezone}
                      />
                    ) : null}
                  </PlanResourcesSection>
                </View>
              </Reveal>
            ) : null}

            <Reveal step={3}>
              <EnergyCard
                streakLabel={
                  todayJourney
                    ? streak
                      ? `${streak} ngày đã lưu`
                      : 'Chưa có chuỗi thực hành'
                    : null
                }
                emotion={emotion}
                partialHistory={partialHistory}
                plan={planWidget}
                days={
                  planActive
                    ? dates.map((day) => ({
                        date: day,
                        done: Boolean(
                          journeys.find((item) => item.date === day)?.journey
                            ?.progress.dailyCompleted,
                        ),
                      }))
                    : []
                }
                today={today}
                onOpenEmotion={() => router.push('/(user)/emotion')}
                onRetryEmotion={() => void emotionQuery.refetch()}
                onJumpToPlan={() => scrollTo(planRef.current)}
              />
            </Reveal>

            <Reveal step={4}>
              <View
                ref={catalogueRef}
                collapsable={false}
                style={styles.catalogue}
              >
                <View style={styles.catalogueHead}>
                  <Text style={styles.eyebrow}>KHO TÀI NGUYÊN</Text>
                  <Text accessibilityRole="header" style={styles.sectionTitle}>
                    Hộp Quà Nuôi Dưỡng Tâm Trí
                  </Text>
                  <Text style={styles.copy}>
                    Chọn một hoạt động để nạp lại nguồn năng lượng tích cực cho
                    cơ thể và tinh thần.
                  </Text>
                </View>
                <View style={styles.searchRow}>
                  <MaterialCommunityIcons
                    accessible={false}
                    name="magnify"
                    size={22}
                    color={colors.tealDeep}
                  />
                  <TextInput
                    ref={searchRef}
                    accessibilityLabel="Tìm tài nguyên"
                    value={search}
                    onChangeText={(value) => {
                      setSearch(value)
                      setExpanded(false)
                    }}
                    placeholder="Tìm kỹ thuật, âm thanh, bài tập…"
                    placeholderTextColor={colors.inkFaint}
                    style={styles.searchInput}
                    returnKeyType="search"
                    onSubmitEditing={() => scrollTo(catalogueRef.current)}
                  />
                  {rewardApi ? (
                    <PressableScale
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel={
                        savedOnly
                          ? 'Xem tất cả tài nguyên'
                          : 'Xem tài nguyên đã lưu'
                      }
                      accessibilityState={{ selected: savedOnly }}
                      onPress={() => {
                        setSavedOnly((value) => !value)
                        setExpanded(false)
                      }}
                      style={[
                        styles.iconButton,
                        savedOnly && styles.primaryBackground,
                      ]}
                    >
                      <MaterialCommunityIcons
                        accessible={false}
                        name={savedOnly ? 'bookmark' : 'bookmark-outline'}
                        size={22}
                        color={savedOnly ? colors.white : colors.tealDeep}
                      />
                    </PressableScale>
                  ) : null}
                </View>
                <ScrollView
                  horizontal
                  accessibilityRole="radiogroup"
                  accessibilityLabel="Lọc hoạt động"
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chips}
                >
                  {difficultyFilters.map((option) => (
                    <PressableScale
                      key={option.value}
                      hitSlop={{ top: 6, bottom: 6 }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: filter === option.value }}
                      onPress={() => setFilter(option.value)}
                      style={[
                        styles.chip,
                        filter === option.value && styles.chipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipLabel,
                          filter === option.value && styles.chipLabelActive,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </PressableScale>
                  ))}
                </ScrollView>
                {catalogueQuery.isError ? (
                  <View style={styles.panel}>
                    <StateMessage tone="error">
                      {apiMessage(
                        catalogueQuery.error,
                        'tải danh sách tài nguyên',
                      )}
                    </StateMessage>
                    <PrimaryButton
                      label="Thử tải lại"
                      tone="outline"
                      size="secondary"
                      disabled={catalogueQuery.isFetching}
                      onPress={() => {
                        if (
                          catalogueQuery.isFetchNextPageError &&
                          !isAccessLost(catalogueQuery.error)
                        )
                          void catalogueQuery.fetchNextPage({
                            cancelRefetch: false,
                          })
                        else
                          void catalogueQuery.refetch({ cancelRefetch: false })
                      }}
                    />
                  </View>
                ) : null}
                {savedOnly && bookmarks.isError ? (
                  <View style={styles.panel}>
                    <StateMessage tone="error">
                      Chưa tải được danh sách tài nguyên đã lưu.
                    </StateMessage>
                    <PrimaryButton
                      label="Tải lại tài nguyên đã lưu"
                      tone="outline"
                      size="secondary"
                      onPress={() => void bookmarks.refetch()}
                    />
                  </View>
                ) : null}
                {savedOnly && bookmarks.isPending ? (
                  <StateMessage>Đang tải tài nguyên đã lưu…</StateMessage>
                ) : null}
                {!curated.length &&
                !(savedOnly && (bookmarks.isPending || bookmarks.isError)) ? (
                  <View
                    accessibilityLiveRegion="polite"
                    style={styles.noResults}
                  >
                    <Text style={styles.copy}>
                      {savedOnly
                        ? 'Chưa có tài nguyên đã lưu trong danh sách này.'
                        : keyword
                          ? 'Chưa tìm thấy nội dung phù hợp. Hãy thử từ khóa khác.'
                          : 'Nhóm này chưa có hoạt động. Hãy thử bộ lọc khác nhé.'}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.bento}>
                  {visible.map((resource, index) => {
                    const kind: ResourceCardKind =
                      filter === 'all' && index === 0
                        ? 'feature'
                        : filter === 'all' && index === 4
                          ? 'audio'
                          : 'plain'
                    const entry = progressQuery.isSuccess
                      ? progressFor(progress, resource.id, today)
                      : undefined
                    return (
                      <ResourceCard
                        key={resource.id}
                        resource={resource}
                        kind={kind}
                        status={entry?.status}
                        reveal={index >= FIRST_FOLD}
                        onOpen={() => open(resource.id)}
                      />
                    )
                  })}
                </View>
                {bookmarkMutation.isError ? (
                  <StateMessage tone="error">
                    Chưa thể lưu lựa chọn. Hãy thử lại khi danh sách đã được làm
                    mới.
                  </StateMessage>
                ) : null}
                {curated.length > FIRST_FOLD ? (
                  <View style={styles.center}>
                    <PrimaryButton
                      label={
                        expanded
                          ? 'Thu gọn kho tài nguyên ↑'
                          : `Xem tất cả ${curated.length} tài nguyên →`
                      }
                      tone="outline"
                      size="secondary"
                      accessibilityLabel={
                        expanded
                          ? 'Thu gọn kho tài nguyên, đang mở rộng'
                          : `Xem tất cả ${curated.length} tài nguyên, đang thu gọn`
                      }
                      onPress={() => setExpanded((value) => !value)}
                    />
                  </View>
                ) : null}
              </View>
            </Reveal>

            <Reveal step={5} style={styles.panel}>
              <View style={styles.recentHead}>
                <Text accessibilityRole="header" style={styles.recentTitle}>
                  Hoạt động đã lưu gần đây
                </Text>
                <Text style={styles.recentChip}>14 ngày</Text>
              </View>
              {progressQuery.isPending ? (
                <StateMessage>Đang tải hoạt động đã hoàn thành…</StateMessage>
              ) : progressQuery.isError ? (
                <View style={styles.errorBox}>
                  <StateMessage tone="error">
                    Chưa tải được lịch sử hoạt động.
                  </StateMessage>
                  <PrimaryButton
                    label="Thử lại"
                    tone="outline"
                    size="compact"
                    disabled={progressQuery.isFetching}
                    onPress={() =>
                      void progressQuery.refetch({ cancelRefetch: false })
                    }
                  />
                </View>
              ) : (
                (() => {
                  const recent = progress
                    .filter((entry) => entry.status === 'COMPLETED')
                    .sort((a, b) =>
                      (b.completedAt ?? '').localeCompare(a.completedAt ?? ''),
                    )
                    .flatMap((entry) => {
                      const resource = resources.find(
                        (candidate) => candidate.id === entry.resourceId,
                      )
                      return resource ? [{ entry, resource }] : []
                    })
                    .slice(0, 2)
                  return recent.length ? (
                    <View style={styles.recentList}>
                      {recent.map(({ entry, resource }) => (
                        <PressableScale
                          key={`${entry.localDate}:${resource.id}`}
                          accessibilityRole="button"
                          accessibilityLabel={`${resource.title}, đã lưu bản ${entry.contentVersion}`}
                          onPress={() => open(resource.id, entry.localDate)}
                          style={styles.recentRow}
                        >
                          <View accessible={false} style={styles.recentCheck}>
                            <MaterialCommunityIcons
                              color="#087753"
                              name="check"
                              size={18}
                            />
                          </View>
                          <View style={styles.flex}>
                            <Text numberOfLines={1} style={styles.recentName}>
                              {resource.title}
                            </Text>
                            <Text style={styles.recentDate}>
                              {entry.completedAt
                                ? new Intl.DateTimeFormat('vi-VN', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    day: '2-digit',
                                    month: '2-digit',
                                    timeZone: timezone,
                                  }).format(new Date(entry.completedAt))
                                : entry.localDate}
                            </Text>
                          </View>
                          <Text style={styles.recentReward}>
                            Đã lưu · bản {entry.contentVersion}
                          </Text>
                        </PressableScale>
                      ))}
                    </View>
                  ) : (
                    <StateMessage>
                      Chưa có hoạt động hoàn thành nào được lưu trong 14 ngày
                      gần đây.
                    </StateMessage>
                  )
                })()
              )}
            </Reveal>
          </>
        )}

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`Gọi ${emergency.name}`}
          onPress={callEmergency}
          style={styles.emergency}
        >
          <View style={[styles.iconButton, styles.emergencyIcon]}>
            <Text accessible={false} style={styles.white}>
              ✆
            </Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.label}>Cần hỗ trợ tức thì?</Text>
            <Text style={styles.small}>{emergency.name}</Text>
          </View>
          <Text style={styles.call}>Gọi {emergency.phone}</Text>
        </PressableScale>
        <Text style={styles.disclaimer}>
          Tiến độ chỉ ghi nhận hoạt động bạn đã thực hiện. Đây không phải mức độ
          tuân thủ kế hoạch hay đánh giá cải thiện sức khỏe.
        </Text>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  stack: { gap: spacing.xl, paddingBottom: 18 },
  flex: { flex: 1 },
  center: { alignItems: 'center' },
  masthead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBackground: { backgroundColor: colors.tealDeep },
  softBackground: { backgroundColor: '#E3EEE7' },
  brand: {
    color: colors.ink,
    fontFamily: 'Lora',
    fontWeight: '600',
    fontSize: 20,
    lineHeight: 26,
  },
  brandCaption: { color: colors.inkSoft, fontSize: 12, lineHeight: 16 },
  sos: {
    backgroundColor: '#ffded0',
    paddingHorizontal: spacing.md,
    minHeight: 36,
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    justifyContent: 'center',
    borderRadius: radii.pill,
  },
  sosText: {
    color: '#733116',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  pageTitle: { color: colors.ink, fontSize: 26, lineHeight: 31 },
  white: { color: colors.white, fontSize: 14, fontWeight: '600' },
  label: { color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: '700' },
  small: { color: colors.inkSoft, fontSize: 12, lineHeight: 18 },
  copy: { color: MUTED, fontSize: 14, lineHeight: 20 },
  error: { color: '#B3402F' },
  hero: {
    minHeight: 380,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#315C4E',
  },
  heroImage: { borderRadius: 16 },
  heroShade: {
    flex: 1,
    minHeight: 380,
    justifyContent: 'space-between',
    gap: spacing.xl,
    padding: 20,
    backgroundColor: 'rgba(10, 30, 22, 0.62)',
  },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  heroBadge: {
    flexShrink: 1,
    overflow: 'hidden',
    borderRadius: radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
    backgroundColor: '#FFFFFF',
    color: MOSS,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
  },
  bookmark: {
    marginLeft: 'auto',
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.52)',
    backgroundColor: 'rgba(255, 255, 255, 0.17)',
  },
  heroContent: { gap: spacing.sm },
  heroDate: {
    color: '#B9EAD5',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  heroTitle: { color: colors.white, fontSize: 26, lineHeight: 31 },
  heroCopy: { color: '#E5EEE9', fontSize: 14, lineHeight: 20 },
  heroActions: { gap: spacing.md, marginTop: spacing.sm },
  heroCtaLabel: { fontSize: 15, lineHeight: 21 },
  glassButton: {
    alignSelf: 'flex-start',
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  glassLabel: {
    color: colors.white,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  catalogue: { gap: spacing.lg },
  catalogueHead: { gap: spacing.sm },
  eyebrow: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
    backgroundColor: MOSS,
    color: colors.white,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
    letterSpacing: 1,
  },
  sectionTitle: { color: INK, fontSize: 22, lineHeight: 29 },
  searchRow: {
    minHeight: 48,
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: LINE,
  },
  searchInput: { flex: 1, minHeight: 48, color: colors.ink, fontSize: 15 },
  chips: { flexDirection: 'row', gap: spacing.sm },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: '#CFDCD5',
    backgroundColor: colors.surface,
  },
  chipActive: { borderColor: MOSS, backgroundColor: MOSS },
  chipLabel: { color: INK, fontSize: 14, lineHeight: 20 },
  chipLabelActive: { color: colors.white, fontWeight: '600' },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.lg,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: LINE,
  },
  noResults: {
    padding: spacing.xl,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: LINE,
    alignItems: 'center',
  },
  bento: { gap: spacing.lg },
  recentHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  recentTitle: { flexShrink: 1, color: INK, fontSize: 20, lineHeight: 26 },
  recentChip: {
    overflow: 'hidden',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#E3F6EE',
    color: '#126E52',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  errorBox: { gap: spacing.sm },
  recentList: { gap: spacing.sm },
  recentRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#F2F8F4',
  },
  recentCheck: {
    width: 32,
    height: 32,
    overflow: 'hidden',
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#C8F5E0',
    justifyContent: 'center',
  },
  recentName: { color: INK, fontSize: 14, lineHeight: 20, fontWeight: '700' },
  recentDate: { color: MUTED, fontSize: 12, lineHeight: 18 },
  recentReward: {
    color: '#127A58',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  emergency: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#ffded0',
    borderRadius: 16,
    padding: spacing.lg,
  },
  emergencyIcon: { backgroundColor: '#733116' },
  call: {
    color: colors.white,
    backgroundColor: '#733116',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    overflow: 'hidden',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  disclaimer: { color: colors.inkSoft, fontSize: 12, lineHeight: 18 },
})
