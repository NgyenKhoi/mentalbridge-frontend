import { useEffect, useRef, useState } from 'react'
import { Animated, Modal, StyleSheet, View } from 'react-native'
import Svg, { Circle, Ellipse, Path } from 'react-native-svg'
import { Text } from '@/components/Text'
import { Pressable } from '@/mam/Pressable'
import { mamStoreReady, readMamStore, writeMamStore } from '@/mam/mam-store'
import { useReactiveReducedMotion } from '@/mam/use-reduced-motion'
import { colors, radii, spacing, typography } from '@/theme/tokens'

import type { AchievementCollection } from './reward-contract'

type Achievement = AchievementCollection['items'][number]

export const statusLabels: Record<Achievement['status'], string> = {
  EARNED: 'Đã ghi nhận',
  UNEARNED: 'Chưa ghi nhận',
  SOURCE_UNAVAILABLE: 'Nguồn chưa thể xác minh',
  GRANDFATHERED: 'Được giữ theo quy tắc trước',
  DEFERRED: 'Chưa mở trong phiên bản này',
}

function GardenPlant({
  item,
  onPress,
  animate,
}: Readonly<{ item: Achievement; onPress: () => void; animate: boolean }>) {
  const [scale] = useState(() => new Animated.Value(1))
  const hasAnimated = useRef(false)
  const earned = item.status === 'EARNED'
  const reducedMotion = useReactiveReducedMotion()

  useEffect(() => {
    if (!earned || !animate || hasAnimated.current) return
    hasAnimated.current = true
    if (reducedMotion) return
    Animated.sequence([
      Animated.timing(scale, {
        toValue: 0.82,
        duration: 120,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        friction: 5,
        tension: 90,
        useNativeDriver: true,
      }),
    ]).start()
  }, [animate, earned, reducedMotion, scale])

  useEffect(() => {
    if (reducedMotion) {
      scale.stopAnimation()
      scale.setValue(1)
    }
  }, [reducedMotion, scale])

  return (
    <Pressable
      accessibilityHint="Mở chi tiết dấu mốc"
      accessibilityLabel={`${item.title}, ${statusLabels[item.status]}${item.progress ? `, ${item.progress.current} trên ${item.progress.target}` : ''}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.plot, pressed && styles.pressed]}
    >
      <Animated.View
        style={[styles.plant, earned && { transform: [{ scale }] }]}
      >
        <Svg width={58} height={50} viewBox="0 0 58 50" aria-hidden>
          <Ellipse cx={29} cy={46} rx={23} ry={4} fill={colors.terracotta} />
          {earned && (
            <>
              <Path
                d="M29 44V24"
                stroke={colors.tealDeep}
                strokeWidth={4}
                strokeLinecap="round"
              />
              <Circle cx={29} cy={18} r={13} fill={colors.teal} />
              <Circle cx={20} cy={23} r={8} fill={colors.tealPale} />
              <Circle cx={38} cy={23} r={8} fill={colors.tealPale} />
            </>
          )}
        </Svg>
      </Animated.View>
      <Text style={styles.plotStatus}>{statusLabels[item.status]}</Text>
      <Text numberOfLines={2} style={styles.plotTitle}>
        {item.title}
      </Text>
      {!earned && item.progress && (
        <Text style={styles.plotStatus}>
          {item.progress.current}/{item.progress.target}
        </Text>
      )}
    </Pressable>
  )
}

export function AchievementGarden({
  items,
  accountId,
}: Readonly<{ items: AchievementCollection['items']; accountId: string }>) {
  const [selected, setSelected] = useState<Achievement | null>(null)
  const [newlyEarned, setNewlyEarned] = useState<ReadonlySet<string>>(new Set())
  const earnedIds = items
    .filter((item) => item.status === 'EARNED')
    .map((item) => item.definitionId)
  const earnedKey = earnedIds.join('|')

  useEffect(() => {
    let live = true
    void mamStoreReady().then(() => {
      if (!live) return
      const key = `mentalbridge_achievement_seen:${accountId}`
      const stored = readMamStore(key)
      let seen: string[] = []
      if (stored) {
        try {
          const parsed: unknown = JSON.parse(stored)
          if (Array.isArray(parsed))
            seen = parsed.filter((id): id is string => typeof id === 'string')
        } catch {
          // A damaged record is treated as a first visit, never as newly earned.
        }
      }
      const earned = earnedKey ? earnedKey.split('|') : []
      setNewlyEarned(
        stored ? new Set(earned.filter((id) => !seen.includes(id))) : new Set(),
      )
      writeMamStore(key, JSON.stringify([...new Set([...seen, ...earned])]))
    })
    return () => {
      live = false
    }
  }, [accountId, earnedKey])

  if (items.length === 0) return null

  return (
    <>
      <View accessibilityLabel="Khu vườn thành tích" style={styles.garden}>
        <Text style={styles.gardenIntro}>
          Mỗi dấu mốc là một mầm cây trong hành trình của bạn.
        </Text>
        <View style={styles.grid}>
          {items.map((item) => (
            <GardenPlant
              key={item.definitionId}
              item={item}
              animate={newlyEarned.has(item.definitionId)}
              onPress={() => setSelected(item)}
            />
          ))}
        </View>
      </View>
      <Modal
        animationType="slide"
        onRequestClose={() => setSelected(null)}
        transparent
        visible={selected !== null}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            accessibilityLabel="Đóng chi tiết"
            accessibilityRole="button"
            onPress={() => setSelected(null)}
            style={styles.backdropTap}
          />
          {selected ? (
            <View accessibilityViewIsModal style={styles.detail}>
              <Text accessibilityRole="header" style={styles.detailTitle}>
                {selected.title}
              </Text>
              <Text style={styles.detailDescription}>
                {selected.description}
              </Text>
              <Text style={styles.detailStatus}>
                {statusLabels[selected.status]}
                {selected.progress
                  ? ` · ${selected.progress.current}/${selected.progress.target}`
                  : ''}
              </Text>
              <Text style={styles.detailMeta}>
                Quy tắc {selected.ruleVersion}
              </Text>
              <Pressable
                accessibilityLabel="Đóng chi tiết"
                accessibilityRole="button"
                onPress={() => setSelected(null)}
                style={styles.close}
              >
                <Text style={styles.closeText}>Đóng</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>
    </>
  )
}

const styles = StyleSheet.create({
  garden: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.panel,
    gap: spacing.md,
    padding: spacing.md,
  },
  gardenIntro: { color: colors.inkSoft, fontSize: 14, lineHeight: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  plot: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.control,
    borderWidth: 1,
    flexBasis: '31%',
    flexGrow: 1,
    gap: spacing.xs,
    minHeight: 126,
    padding: spacing.sm,
  },
  plant: { alignItems: 'center', height: 50, justifyContent: 'flex-end' },
  plotTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    textAlign: 'center',
  },
  plotStatus: { color: colors.inkFaint, fontSize: 12 },
  pressed: { opacity: 0.7 },
  modalBackdrop: {
    backgroundColor: 'rgba(27,42,34,0.45)',
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdropTap: { bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 },
  detail: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.panel,
    borderTopRightRadius: radii.panel,
    gap: spacing.md,
    padding: spacing.xl,
  },
  detailTitle: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 29,
  },
  detailDescription: {
    color: colors.inkSoft,
    fontSize: typography.body,
    lineHeight: typography.bodyLineHeight,
  },
  detailStatus: { color: colors.tealDeep, fontSize: 15, fontWeight: '700' },
  detailMeta: { color: colors.inkFaint, fontSize: 14 },
  close: {
    alignItems: 'center',
    backgroundColor: colors.tealDeep,
    borderRadius: radii.control,
    minHeight: 48,
    justifyContent: 'center',
  },
  closeText: { color: colors.white, fontSize: 16, fontWeight: '700' },
})
