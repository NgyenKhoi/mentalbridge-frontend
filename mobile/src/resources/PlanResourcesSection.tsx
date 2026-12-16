import { router } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'

import { ApiError } from '@/api/api-error'
import { useMotionProps, revealEntering } from '@/components/motion'
import { PrimaryButton } from '@/components/PrimaryButton'
import { Text } from '@/components/Text'
import { spacing } from '@/theme/tokens'

import type {
  PlanResourceAction,
  PlanResourceActions,
} from './resource-hub-api'
import { planResourceSchedule, planResourceStatus } from './resource-model'

const INK = '#16302A'
const MUTED = '#546B60'
const LINE = '#E4EBE7'

function PlanCard({
  action,
  paused,
  onOpen,
}: Readonly<{
  action: PlanResourceAction
  paused: boolean
  onOpen: () => void
}>) {
  const motion = useMotionProps({ entering: revealEntering })
  const done = action.today?.displayState === 'COMPLETED'
  return (
    <Animated.View
      {...motion}
      style={[styles.card, paused && styles.muted]}
      testID={`plan-resource-${action.actionId}`}
    >
      <Text style={styles.cardTitle}>{action.title}</Text>
      <Text style={styles.schedule}>{planResourceSchedule(action)}</Text>
      <Text style={[styles.status, done && styles.done]}>
        {planResourceStatus(action)}
      </Text>
      <View style={styles.actions}>
        <PrimaryButton
          label="Mở tài nguyên"
          size="secondary"
          accessibilityLabel={`Mở tài nguyên ${action.title}`}
          onPress={onOpen}
        />
        <PrimaryButton
          label="Xem trong kế hoạch"
          tone="outline"
          size="secondary"
          accessibilityLabel={`Xem ${action.title} trong kế hoạch`}
          onPress={() => router.push('/(user)/support-plan')}
        />
      </View>
    </Animated.View>
  )
}

/** Web `PlanResourcesSection` ("Trong kế hoạch của tôi"): the plan's resource actions, then the Bingo banner (children). */
export function PlanResourcesSection({
  plan,
  loading,
  error,
  onRetry,
  onOpen,
  children,
}: Readonly<{
  plan: PlanResourceActions | undefined
  loading: boolean
  error: unknown
  onRetry: () => void
  onOpen: (action: PlanResourceAction) => void
  children?: ReactNode
}>) {
  const [expanded, setExpanded] = useState(false)
  const actions = plan?.actions ?? []
  const paused = plan?.planState === 'PAUSED'
  let message = ''
  let linkLabel = ''
  let retry = false
  if (error) {
    if (error instanceof ApiError && error.status === 403) {
      message = 'Kế hoạch hỗ trợ chưa được mở với tài khoản của bạn.'
      linkLabel = 'Tìm hiểu'
    } else {
      message =
        'Chưa tải được kế hoạch của bạn. Danh mục bên dưới vẫn dùng được.'
      retry = true
    }
  } else if (plan?.planState === 'NONE') {
    message = 'Bạn chưa có kế hoạch hỗ trợ.'
    linkLabel = 'Tạo kế hoạch'
  } else if (plan && actions.length === 0) {
    message = 'Kế hoạch hiện tại chưa có tài nguyên nào.'
    linkLabel = 'Xem trong kế hoạch'
  }
  const card = (action: PlanResourceAction) => (
    <PlanCard
      key={action.actionId}
      action={action}
      paused={paused}
      onOpen={() => onOpen(action)}
    />
  )
  return (
    <View style={styles.section}>
      <View>
        <Text accessibilityRole="header" style={styles.title}>
          Trong kế hoạch của tôi
        </Text>
        <Text style={styles.sub}>
          Tài nguyên kế hoạch hỗ trợ của bạn đã chọn.
        </Text>
      </View>
      {loading ? (
        <View
          accessibilityLabel="Đang tải tài nguyên kế hoạch"
          accessibilityLiveRegion="polite"
          style={styles.skeletons}
        >
          {[0, 1].map((index) => (
            <View key={index} style={[styles.card, styles.skeleton]} />
          ))}
        </View>
      ) : message ? (
        <View
          accessibilityLiveRegion={retry ? 'assertive' : 'polite'}
          style={styles.notice}
        >
          <Text style={styles.noticeText}>{message}</Text>
          {linkLabel ? (
            <PrimaryButton
              label={`${linkLabel} →`}
              tone="outline"
              size="compact"
              onPress={() => router.push('/(user)/support-plan')}
            />
          ) : null}
          {retry ? (
            <PrimaryButton
              label="Thử lại"
              tone="outline"
              size="compact"
              onPress={onRetry}
            />
          ) : null}
        </View>
      ) : plan ? (
        <>
          {paused ? (
            <Text accessibilityLiveRegion="polite" style={styles.notice}>
              Kế hoạch đang tạm dừng. Bạn vẫn mở được tài nguyên; tiến độ tiếp
              tục khi kế hoạch hoạt động lại.
            </Text>
          ) : null}
          {actions.slice(0, 3).map(card)}
          {expanded ? actions.slice(3).map(card) : null}
          {actions.length > 3 ? (
            <View style={styles.center}>
              <PrimaryButton
                label={
                  expanded ? 'Thu gọn ↑' : `Xem tất cả (${actions.length}) ↓`
                }
                tone="outline"
                size="secondary"
                onPress={() => setExpanded((value) => !value)}
              />
            </View>
          ) : null}
          {children}
        </>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  title: { color: INK, fontSize: 20, lineHeight: 26 },
  sub: { color: MUTED, fontSize: 14, lineHeight: 20, marginTop: 2 },
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: LINE,
    backgroundColor: '#FFFFFF',
  },
  muted: { opacity: 0.75 },
  cardTitle: {
    color: INK,
    fontFamily: 'Lora',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 23,
  },
  schedule: { color: MUTED, fontSize: 14, lineHeight: 20 },
  status: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#F2F8F4',
    color: MUTED,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  done: { backgroundColor: '#E3F6EE', color: '#127A58' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  skeletons: { gap: spacing.md },
  skeleton: { height: 120, backgroundColor: '#EEF3F0' },
  notice: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: LINE,
    backgroundColor: '#F7FAF8',
    color: MUTED,
    fontSize: 14,
    lineHeight: 20,
  },
  noticeText: { color: MUTED, fontSize: 14, lineHeight: 20 },
  center: { alignItems: 'center' },
})
