import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'

import { ApiError } from '@/api/api-error'
import { BottomSheet } from '@/community/CommunityBottomSheet'
import { PressableScale } from '@/components/PressableScale'
import { PrimaryButton } from '@/components/PrimaryButton'
import { Text } from '@/components/Text'
import type { RewardApi } from '@/rewards/reward-api'
import type { ResourceBingoBoard } from '@/rewards/reward-contract'
import type { SupportPlanActionApi } from '@/support-plan/support-plan-action-api'
import { colors, radii, spacing } from '@/theme/tokens'

import { shiftLocalDate } from './resource-model'

const winLines = [
  [1, 2, 3],
  [4, 5, 6],
  [7, 8, 9],
  [1, 4, 7],
  [2, 5, 8],
  [3, 6, 9],
  [1, 5, 9],
  [3, 5, 7],
]
const MOSS = '#1C4A3C'
const INK = '#16302A'
const MUTED = '#546B60'
const BINGO_TITLE = 'Bingo hoạt động trong kế hoạch'

/** Web plan Bingo: a banner on the page, the board in a sheet (web `ResourceBingoPanel` in a dialog). */
export function ResourceBingoCard({
  api,
  planApi,
  subject,
  today,
  timezone,
}: Readonly<{
  api: RewardApi
  planApi: SupportPlanActionApi
  subject: string
  today: string
  timezone: string
}>) {
  const client = useQueryClient()
  const saving = useRef(false)
  const [open, setOpen] = useState(false)
  const day = new Date(`${today}T00:00:00Z`).getUTCDay()
  const weekStart = shiftLocalDate(today, -((day + 6) % 7))
  const plan = useQuery({
    queryKey: ['resources-bingo-plan', subject],
    retry: false,
    queryFn: async () => {
      try {
        return await planApi.getCurrent()
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.status === 404 &&
          error.code === 'SUPPORT_PLAN_CURRENT_NOT_FOUND'
        )
          return null
        throw error
      }
    },
  })
  const key = [
    'resources-bingo-board',
    subject,
    weekStart,
    timezone,
    plan.data?.supportPlanId,
    plan.data?.version,
  ] as const
  const board = useQuery({
    queryKey: key,
    enabled: plan.isSuccess,
    retry: false,
    queryFn: async (): Promise<{
      board: ResourceBingoBoard
      etag: string
    } | null> => {
      let result: { board: ResourceBingoBoard; etag: string }
      if (plan.data?.status === 'ACTIVE' || plan.data?.status === 'PAUSED') {
        result = await api.syncBingo(weekStart, timezone)
      } else {
        try {
          result = await api.getBingo(weekStart)
        } catch (error) {
          if (error instanceof ApiError && error.status === 404) return null
          throw error
        }
      }
      if (result.board.weekStart !== weekStart)
        throw new Error('Bingo response does not match the requested week')
      return result
    },
  })
  const update = useMutation({
    mutationFn: async ({
      position,
      marked,
    }: {
      position: number
      marked: boolean
    }) => {
      if (!board.data || board.isFetching || plan.data?.status !== 'ACTIVE')
        throw new Error('Bingo is not ready')
      return api.setBingoSelfConfirmation(
        weekStart,
        position,
        marked,
        board.data.etag,
      )
    },
    onSuccess: (result) => client.setQueryData(key, result),
    onError: () => {
      void board.refetch()
    },
    onSettled: () => {
      saving.current = false
    },
  })
  const items = board.data?.board.items ?? []
  const isMarked = (item: (typeof items)[number]) =>
    item.evidence === 'CONTENT_VERIFIED' ||
    item.evidence === 'SELF_CONFIRMED' ||
    item.selfConfirmedAt !== null
  const marked = items.filter((item) => !item.retired && isMarked(item))
  const markedPositions = new Set(
    items.filter(isMarked).map((item) => item.position),
  )
  const won = winLines.some((line) =>
    line.every((position) => markedPositions.has(position)),
  )
  const failed = plan.isError || board.isError
  const loading = plan.isPending || (plan.isSuccess && board.isPending)
  const week = new Intl.DateTimeFormat('vi-VN', {
    day: 'numeric',
    month: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${weekStart}T00:00:00Z`))

  const failure = failed ? (
    <View accessibilityLiveRegion="assertive" style={styles.notice}>
      <Text accessibilityRole="alert" style={styles.small}>
        Chưa thể tải Bingo tuần này.
      </Text>
      <PrimaryButton
        label="Thử tải lại Bingo"
        tone="outline"
        size="compact"
        onPress={() => {
          void (plan.isError ? plan.refetch() : board.refetch())
        }}
      />
    </View>
  ) : null

  return (
    <View testID="resources-bingo" style={styles.wrap}>
      {loading ? (
        <ActivityIndicator
          accessibilityLabel="Đang tải Bingo"
          color={colors.tealDeep}
        />
      ) : null}
      {open ? null : failure}
      {items.length ? (
        <View style={styles.banner}>
          <View style={styles.bannerHead}>
            <View accessible={false} style={styles.icon}>
              <MaterialCommunityIcons
                accessible={false}
                name="bullseye-arrow"
                size={24}
                color={MOSS}
              />
            </View>
            <View style={styles.flex}>
              <Text accessibilityRole="header" style={styles.title}>
                {BINGO_TITLE}
              </Text>
              <View style={styles.badges}>
                <Text style={styles.badge}>Tuần {week}</Text>
                <Text style={[styles.badge, styles.progressBadge]}>
                  {marked.length}/9 ô hoàn thành
                </Text>
              </View>
            </View>
          </View>
          <Text style={styles.copy}>
            {marked.length === 0
              ? 'Tự đánh dấu các hoạt động bạn đã hoàn thành để theo dõi sự tiến bộ.'
              : `Bạn đã hoàn thành ${marked.length}/9 hoạt động tuần này. Nhấn để mở bảng chi tiết.`}
          </Text>
          <PrimaryButton
            label="Mở bảng Bingo"
            size="secondary"
            onPress={() => setOpen(true)}
          />
        </View>
      ) : null}
      <BottomSheet
        visible={open && items.length > 0}
        onClose={() => setOpen(false)}
        title={BINGO_TITLE}
      >
        <View style={styles.sheet}>
          <Text style={styles.small}>
            Tuần {week} · {marked.length}/9 ô đã hoàn thành
          </Text>
          {open ? failure : null}
          <Text style={styles.small}>
            Bạn có thể tự đánh dấu hoặc bỏ đánh dấu hoạt động đã làm.
          </Text>
          <View style={styles.grid}>
            {Array.from({ length: 9 }, (_, index) => {
              const position = index + 1
              const cellKey = `bingo-position-${position}`
              const item = items.find((entry) => entry.position === position)
              if (!item)
                return (
                  <View
                    key={cellKey}
                    style={[styles.tile, styles.empty]}
                    accessible
                    accessibilityLabel="Ô trống"
                  >
                    <Text style={styles.tileState}>Chưa có hoạt động</Text>
                  </View>
                )
              const confirmed =
                item.selfConfirmedAt !== null ||
                item.evidence === 'SELF_CONFIRMED'
              const checked = confirmed || item.evidence === 'CONTENT_VERIFIED'
              const disabled =
                failed ||
                update.isPending ||
                board.isFetching ||
                plan.data?.status !== 'ACTIVE' ||
                item.retired ||
                (item.evidence === 'CONTENT_VERIFIED' && !confirmed)
              return (
                <PressableScale
                  key={cellKey}
                  accessibilityRole="checkbox"
                  accessibilityLabel={item.label}
                  accessibilityHint={
                    item.retired
                      ? 'Hoạt động không còn trong kế hoạch'
                      : item.evidence === 'CONTENT_VERIFIED'
                        ? 'Đã được xác minh từ hoạt động'
                        : 'Tự đánh dấu hoạt động bạn đã làm'
                  }
                  accessibilityState={{ checked, disabled }}
                  disabled={disabled}
                  onPress={() => {
                    if (saving.current) return
                    saving.current = true
                    update.mutate({
                      position: item.position,
                      marked: !confirmed,
                    })
                  }}
                  style={[
                    styles.tile,
                    checked && styles.marked,
                    item.retired && styles.retired,
                  ]}
                >
                  <Text
                    accessible={false}
                    style={[styles.check, checked && styles.checked]}
                  >
                    {checked ? '✓' : '○'}
                  </Text>
                  <Text style={styles.tileLabel} numberOfLines={4}>
                    {item.label}
                  </Text>
                  <Text style={styles.tileState}>
                    {update.isPending &&
                    update.variables.position === item.position
                      ? 'Đang lưu…'
                      : item.retired
                        ? 'Không còn trong kế hoạch'
                        : item.evidence === 'CONTENT_VERIFIED'
                          ? 'Đã ghi nhận'
                          : confirmed
                            ? 'Bạn đã đánh dấu'
                            : ''}
                  </Text>
                </PressableScale>
              )
            })}
          </View>
          <Text accessibilityLiveRegion="polite" style={styles.note}>
            {won
              ? 'Bạn đã hoàn thành một đường Bingo!'
              : 'Chạm vào ô để đánh dấu hoạt động bạn đã thực hiện.'}
          </Text>
          {plan.data?.status !== 'ACTIVE' ? (
            <Text style={styles.small}>Bảng đang ở chế độ chỉ xem.</Text>
          ) : null}
          {update.isError ? (
            <Text accessibilityRole="alert" style={styles.small}>
              Chưa lưu được dấu vừa chọn. Bảng đã được tải lại để bạn thử tiếp.
            </Text>
          ) : null}
          <Text style={styles.small}>
            Đánh dấu của bạn sẽ tự động được lưu lại.
          </Text>
          <PrimaryButton
            label="Hoàn tất"
            size="primary"
            fullWidth
            onPress={() => setOpen(false)}
          />
        </View>
      </BottomSheet>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  banner: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D4E9DD',
    backgroundColor: '#F2F8F4',
  },
  bannerHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E3F6EE',
  },
  flex: { flex: 1, gap: 6 },
  title: { color: INK, fontSize: 17, lineHeight: 23 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: {
    overflow: 'hidden',
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: '#FFFFFF',
    color: MUTED,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  progressBadge: { backgroundColor: '#E3F6EE', color: '#126E52' },
  copy: { color: MUTED, fontSize: 14, lineHeight: 20 },
  notice: { gap: spacing.sm },
  small: { color: MUTED, fontSize: 14, lineHeight: 20 },
  sheet: { gap: spacing.md, paddingBottom: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    flexBasis: '30%',
    flexGrow: 1,
    minHeight: 104,
    padding: spacing.sm,
    borderRadius: 16,
    backgroundColor: '#EDF1EE',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  empty: { opacity: 0.6 },
  marked: { backgroundColor: '#D4E5DB' },
  retired: { opacity: 0.55 },
  check: {
    width: 24,
    lineHeight: 24,
    textAlign: 'center',
    borderRadius: radii.pill,
    overflow: 'hidden',
    color: colors.tealDeep,
  },
  checked: { color: colors.white, backgroundColor: colors.tealDeep },
  tileLabel: {
    color: INK,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  tileState: {
    color: MUTED,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  note: {
    backgroundColor: '#EAF2ED',
    borderRadius: 14,
    padding: spacing.md,
    color: colors.tealDeep,
    fontSize: 14,
    lineHeight: 20,
  },
})
