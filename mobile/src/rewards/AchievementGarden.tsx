import { useEffect, useRef, useState } from 'react'
import { Animated, Modal, StyleSheet, View } from 'react-native'
import { Text } from '@/components/Text'
import { Pressable } from '@/mam/Pressable'
import { colors, radii, spacing, typography } from '@/theme/tokens'

import type { AchievementCollection } from './reward-contract'

type Achievement = AchievementCollection['items'][number]

const statusLabels: Record<Achievement['status'], string> = {
  EARNED: 'Đã ghi nhận',
  UNEARNED: 'Chưa ghi nhận',
  SOURCE_UNAVAILABLE: 'Nguồn chưa thể xác minh',
  GRANDFATHERED: 'Được giữ theo quy tắc trước',
  DEFERRED: 'Chưa mở trong phiên bản này',
}

function GardenPlant({
  item,
  onPress,
}: Readonly<{ item: Achievement; onPress: () => void }>) {
  const [scale] = useState(() => new Animated.Value(1))
  const hasAnimated = useRef(false)
  const earned = item.status === 'EARNED'

  useEffect(() => {
    if (!earned || hasAnimated.current) return
    hasAnimated.current = true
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
  }, [earned, scale])

  return (
    <Pressable
      accessibilityHint="Mở chi tiết dấu mốc"
      accessibilityLabel={`${item.title}, ${earned ? 'Đã đạt' : 'Chưa đạt'}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.plot, pressed && styles.pressed]}
    >
      <Animated.View
        style={[styles.plant, earned && { transform: [{ scale }] }]}
      >
        <View
          style={[
            styles.crown,
            earned ? styles.crownEarned : styles.crownEmpty,
          ]}
        >
          <Text style={styles.crownGlyph}>{earned ? '✦' : '·'}</Text>
        </View>
        <View style={[styles.soil, earned && styles.soilEarned]} />
      </Animated.View>
      <Text style={styles.plotStatus}>
        {earned ? 'Đã ghi nhận' : 'Chưa ghi nhận'}
      </Text>
      <Text style={styles.plotStatus}>{statusLabels[item.status]}</Text>
      <Text numberOfLines={2} style={styles.plotTitle}>
        {item.title}
      </Text>
      <Text style={styles.plotStatus}>
        {earned ? 'Đã đạt' : 'Đang vun trồng'}
      </Text>
    </Pressable>
  )
}

export function AchievementGarden({
  items,
}: Readonly<{ items: AchievementCollection['items'] }>) {
  const [selected, setSelected] = useState<Achievement | null>(null)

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
              onPress={() => setSelected(item)}
            />
          ))}
        </View>
      </View>
      <Modal
        accessibilityViewIsModal
        animationType="slide"
        onRequestClose={() => setSelected(null)}
        transparent
        visible={selected !== null}
      >
        <View style={styles.modalBackdrop}>
          {selected ? (
            <View accessibilityViewIsModal style={styles.detail}>
              <Text accessibilityRole="header" style={styles.detailTitle}>
                {selected.title}
              </Text>
              <Text style={styles.detailDescription}>
                {selected.description}
              </Text>
              <Text style={styles.detailStatus}>
                {selected.status === 'EARNED' ? 'Đã đạt' : 'Chưa đạt'}
                {selected.progress
                  ? ` · ${selected.progress.current}/${selected.progress.target}`
                  : ''}
              </Text>
              <Text style={styles.detailMeta}>
                Quy tắc {selected.ruleVersion}
              </Text>
              <Pressable
                accessibilityLabel="Đóng chi tiết"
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
  plant: { alignItems: 'center', height: 48, justifyContent: 'flex-end' },
  crown: {
    alignItems: 'center',
    borderRadius: radii.pill,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  crownEarned: { backgroundColor: colors.tealPale },
  crownEmpty: { backgroundColor: colors.backgroundDeep },
  crownGlyph: { color: colors.tealDeep, fontSize: 22, fontWeight: '800' },
  soil: {
    backgroundColor: colors.terracotta,
    borderRadius: radii.pill,
    height: 8,
    marginTop: -2,
    width: 42,
  },
  soilEarned: { backgroundColor: colors.teal },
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
