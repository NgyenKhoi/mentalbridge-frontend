// Ported from mentalbridge/app/(dashboard)/profile/AiConsentSection.tsx; keep copy and states in sync.
// The one place the two AI levels (ADR 0050) are switched on and off. Screens that need a level link here
// (AiConsentLink) instead of asking in place, and "Quay lại" takes the user back.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { AxiosInstance } from 'axios'
import { randomUUID } from 'expo-crypto'
import { router, type Href } from 'expo-router'
import { useEffect, useRef, useState, type Component } from 'react'
import {
  AccessibilityInfo,
  findNodeHandle,
  StyleSheet,
  Switch,
  View,
  type LayoutChangeEvent,
} from 'react-native'

import { AppIcon } from '@/components/AppIcon'
import { PressableScale } from '@/components/PressableScale'
import { PrimaryButton } from '@/components/PrimaryButton'
import { Text } from '@/components/Text'
import {
  AI_L1,
  AI_L2,
  decideAiLevel,
  readAiConsent,
  readAiNotice,
  type AiConsent,
} from '@/mam/mam-consent'
import { Pressable } from '@/mam/Pressable'
import { colors, radii, spacing } from '@/theme/tokens'

import { safeReturnTo } from './AiConsentLink'

type Level = 'l1' | 'l2'

export function AiConsentSection({
  client,
  subject,
  returnTo,
  anchored,
  onLayout,
}: Readonly<{
  client: AxiosInstance
  subject: string
  returnTo?: string | undefined
  /** Opened through AiConsentLink: screen-reader focus lands on the section once it has loaded. */
  anchored?: boolean | undefined
  onLayout?: ((event: LayoutChangeEvent) => void) | undefined
}>) {
  const queryClient = useQueryClient()
  const queryKey = ['profile-ai-consent', subject] as const
  const heading = useRef<Component | null>(null)
  const [saving, setSaving] = useState<Level | null>(null)
  const [saveError, setSaveError] = useState('')
  const way = safeReturnTo(returnTo)

  const state = useQuery({
    queryKey,
    retry: false,
    gcTime: 0,
    refetchOnMount: 'always',
    queryFn: async () => {
      const [consent, l1, l2] = await Promise.all([
        readAiConsent(client),
        readAiNotice(client, 'l1'),
        readAiNotice(client, 'l2'),
      ])
      return { consent, l1: l1?.content ?? '', l2: l2?.content ?? '' }
    },
  })
  const loaded = state.isSuccess
  useEffect(() => {
    if (!anchored || !loaded) return
    const node = findNodeHandle(heading.current)
    if (node) AccessibilityInfo.setAccessibilityFocus(node)
  }, [anchored, loaded])

  const decide = async (level: Level, granted: boolean) => {
    if (saving) return
    setSaving(level)
    setSaveError('')
    try {
      await decideAiLevel(
        client,
        level === 'l1' ? AI_L1 : AI_L2,
        granted,
        randomUUID(),
      )
      queryClient.setQueryData(
        queryKey,
        (current: typeof state.data) =>
          current && {
            ...current,
            consent: { ...current.consent, [level]: granted } as AiConsent,
          },
      )
    } catch {
      setSaveError('Chưa lưu được lựa chọn. Bạn thử lại nhé.')
    } finally {
      setSaving(null)
    }
  }

  const data = state.data
  const l1 = data?.consent.l1 === true
  const l2 = data?.consent.l2 === true
  // Switching a level on needs its current notice; switching off never waits for anything.
  const l1Reason =
    data && !l1 && !data.l1 ? 'Chưa tải được thông tin xử lý AI.' : ''
  const l2Reason =
    data && !l2 && !l1
      ? 'Bật “AI trò chuyện” trước, rồi mới bật được mục này.'
      : data && !l2 && !data.l2
        ? 'Chưa tải được thông tin AI dùng bối cảnh.'
        : ''

  return (
    <View onLayout={onLayout} style={styles.card} testID="profile-ai-consent">
      <View style={styles.cardHeading}>
        <View style={styles.cardIcon}>
          <AppIcon name="lock" size={20} />
        </View>
        <View style={styles.grow}>
          <Text style={styles.eyebrow}>Quyền dùng AI</Text>
          <Text
            accessibilityRole="header"
            ref={(node) => {
              heading.current = node
            }}
            style={styles.title}
          >
            Mầm được dùng AI đến đâu
          </Text>
        </View>
      </View>
      {way && (
        <PrimaryButton
          label="Quay lại chỗ đang làm"
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace(way as Href)
          }
          size="secondary"
          testID="ai-consent-back"
          tone="outline"
        />
      )}
      {state.isError ? (
        <View accessibilityRole="alert" style={styles.state}>
          <Text style={styles.stateTitle}>Chưa tải được quyền AI của bạn.</Text>
          <Text style={styles.note}>Chưa có lựa chọn nào bị thay đổi.</Text>
          <PrimaryButton
            label="Thử lại"
            onPress={() => void state.refetch()}
            size="secondary"
            tone="outline"
          />
        </View>
      ) : !data ? (
        <Text accessibilityLiveRegion="polite" style={styles.note}>
          Đang tải quyền AI…
        </Text>
      ) : (
        <>
          <ConsentRow
            id="l1"
            title="AI trò chuyện"
            status={
              l1
                ? 'Đang bật — Mầm trả lời bằng AI những gì bạn gửi trong cuộc trò chuyện.'
                : 'Đang tắt — Mầm chưa trả lời bằng AI. Tắt mục này cũng tạm dừng “AI dùng bối cảnh”.'
            }
            notice={data.l1}
            noticeLabel="Đọc thông tin xử lý AI"
            on={l1}
            saving={saving === 'l1'}
            reason={l1Reason}
            onToggle={() => void decide('l1', !l1)}
          />
          <ConsentRow
            id="l2"
            title="AI dùng bối cảnh"
            status={
              l2 && !l1
                ? 'Tạm dừng — bật lại “AI trò chuyện” để dùng tiếp.'
                : l2
                  ? 'Đang bật — Mầm đọc được những nguồn bạn chọn cho từng cuộc trò chuyện, như nhật ký hay kế hoạch.'
                  : 'Đang tắt — Mầm không đọc nhật ký, kế hoạch hay kết quả sàng lọc của bạn.'
            }
            notice={data.l2}
            noticeLabel="Đọc thông tin AI dùng bối cảnh"
            on={l2}
            saving={saving === 'l2'}
            reason={l2Reason}
            onToggle={() => void decide('l2', !l2)}
          />
          <Text accessibilityLiveRegion="polite" style={styles.note}>
            {saving
              ? 'Đang ghi nhận lựa chọn của bạn…'
              : 'Bạn đổi ý lúc nào cũng được. Tắt không xóa những gì đã lưu.'}
          </Text>
          {saveError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {saveError}
            </Text>
          ) : null}
        </>
      )}
    </View>
  )
}

function ConsentRow({
  id,
  title,
  status,
  notice,
  noticeLabel,
  on,
  saving,
  reason,
  onToggle,
}: Readonly<{
  id: Level
  title: string
  status: string
  notice: string
  noticeLabel: string
  on: boolean
  saving: boolean
  reason: string
  onToggle: () => void
}>) {
  const [open, setOpen] = useState(false)
  const blocked = reason !== ''
  // The whole row is the switch for assistive tech; the native Switch is only the picture of it.
  return (
    <View style={styles.rowGroup}>
      <PressableScale
        accessibilityHint={reason || undefined}
        accessibilityLabel={title}
        accessibilityRole="switch"
        accessibilityState={{ checked: on, disabled: blocked, busy: saving }}
        onPress={() => {
          if (!blocked && !saving) onToggle()
        }}
        scaleTo={0.99}
        style={[styles.row, (blocked || saving) && styles.rowOff]}
        testID={`ai-consent-${id}`}
      >
        <View style={styles.grow}>
          <Text style={styles.rowTitle}>{title}</Text>
          <Text style={styles.note}>{status}</Text>
          {blocked ? <Text style={styles.reason}>{reason}</Text> : null}
        </View>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
        >
          <Switch
            accessible={false}
            disabled={blocked || saving}
            trackColor={{ false: '#D9DEDA', true: '#4BB587' }}
            thumbColor={colors.white}
            value={on}
          />
        </View>
      </PressableScale>
      {notice ? (
        <View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => setOpen(!open)}
            style={styles.noticeToggle}
          >
            <Text style={styles.noticeLabel}>{noticeLabel}</Text>
            <View
              style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}
            >
              <AppIcon name="chevron" size={15} />
            </View>
          </Pressable>
          {open ? <Text style={styles.noticeBody}>{notice}</Text> : null}
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: '#e4ece6',
    backgroundColor: colors.surface,
    borderRadius: radii.shell,
    padding: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardIcon: {
    width: 38,
    height: 38,
    borderRadius: radii.control,
    backgroundColor: '#e4efe9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flex: 1, minWidth: 0, gap: 2 },
  eyebrow: { color: colors.teal, fontSize: 12, fontWeight: '700' },
  title: { color: colors.ink, fontSize: 18, lineHeight: 24, fontWeight: '700' },
  state: { gap: spacing.sm },
  stateTitle: {
    color: colors.ink,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
  },
  rowGroup: { gap: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 72,
    paddingVertical: spacing.sm,
  },
  rowOff: { opacity: 0.6 },
  rowTitle: {
    color: colors.ink,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
  },
  note: { color: colors.inkSoft, fontSize: 14, lineHeight: 20 },
  reason: { color: colors.terracotta, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  noticeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: spacing.md,
    backgroundColor: '#eff5f1',
    borderRadius: radii.control,
  },
  noticeLabel: { color: colors.tealDeep, fontSize: 14, fontWeight: '600' },
  noticeBody: {
    color: colors.ink,
    fontSize: 14,
    lineHeight: 21,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
})
