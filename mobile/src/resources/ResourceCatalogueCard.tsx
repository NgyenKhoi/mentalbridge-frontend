import { Image, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'

import { PressableScale } from '@/components/PressableScale'
import { Text } from '@/components/Text'
import { useRevealProps } from '@/components/motion'
import { MamCard } from '@/mam/MamCard'
import { spacing } from '@/theme/tokens'

import { resourceArtwork } from './resource-artwork'
import type { ResourceSummary } from './resource-contract'
import {
  difficultyPills,
  resourceDifficulty,
  resourceTypeBadge,
} from './resource-model'

export type ResourceCardKind = 'feature' | 'audio' | 'plain'

const MOSS = '#1C4A3C'
const INK = '#16302A'
const MUTED = '#546B60'
const artBase = {
  ARTICLE: '#AABCA8',
  BREATHING: '#76A08B',
  MEDITATION: '#799E91',
  COMMUNITY: '#739479',
  VIDEO: '#4F6F63',
  JOURNALING: '#9CAA8B',
} as const
// Web `.wave i`: a 3-bar rhythm, every 4th bar medium.
const waveHeights = Array.from({ length: 9 }, (_, index) => {
  const n = index + 1
  return n % 4 === 0 ? 0.6 : n % 3 === 2 ? 0.82 : 0.35
})

const cta = { feature: 'Thực hành ngay', audio: 'Bật xem', plain: 'Khám phá' }

export function ResourceCard({
  resource,
  kind,
  status,
  reveal,
  onOpen,
}: Readonly<{
  resource: ResourceSummary
  kind: ResourceCardKind
  status: 'COMPLETED' | 'IN_PROGRESS' | undefined
  reveal: boolean
  onOpen: () => void
}>) {
  const motion = useRevealProps()
  const artwork = resourceArtwork(resource)
  const difficulty = difficultyPills[resourceDifficulty(resource)]
  const dark = kind === 'audio'
  const pill =
    status === 'COMPLETED'
      ? { ...difficulty, label: 'Đã hoàn thành' }
      : status === 'IN_PROGRESS'
        ? { ...difficulty, label: 'Đang làm' }
        : difficulty
  return (
    <Animated.View {...(reveal ? motion : {})}>
      <MamCard
        target={{
          kind: 'resources.card',
          context: { resourceId: resource.id },
        }}
      >
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`Khám phá ${resource.title}`}
          testID={`resource-card-${resource.id}`}
          onPress={onOpen}
          scaleTo={0.98}
          style={[styles.card, dark && styles.audioCard]}
        >
          <View
            style={[
              styles.art,
              kind === 'feature' && styles.featureArt,
              kind === 'audio' && styles.audioArt,
              { backgroundColor: artBase[resource.category] },
            ]}
          >
            <Image
              source={artwork.src}
              accessible={false}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
            />
            <View style={styles.badges}>
              <Text style={styles.badge}>{resourceTypeBadge(resource)}</Text>
              <Text style={[styles.badge, styles.minutes]}>
                {resource.expectedDurationMinutes} phút
              </Text>
            </View>
          </View>
          <View style={styles.body}>
            <View style={styles.metaRow}>
              <Text style={[styles.meta, dark && styles.audioMuted]}>
                {kind === 'feature' ? '◷ ' : ''}
                {resource.expectedDurationMinutes} phút ·{' '}
                {kind !== 'feature' && resource.resourceKind === 'PRACTICE'
                  ? 'Thực hành'
                  : 'Khám phá'}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.source, dark && styles.audioSource]}
              >
                {resource.sourceOrganization ?? 'Nguồn chưa cập nhật'}
              </Text>
            </View>
            <Text
              style={[
                styles.title,
                kind === 'feature' && styles.featureTitle,
                dark && styles.audioTitle,
              ]}
            >
              {resource.title}
            </Text>
            <Text
              numberOfLines={2}
              style={[styles.summary, dark && styles.audioMuted]}
            >
              {resource.summary}
            </Text>
            {dark ? (
              <View accessible={false} style={styles.wave}>
                {waveHeights.map((height, index) => (
                  <View
                    key={index}
                    style={[styles.bar, { height: `${height * 100}%` }]}
                  />
                ))}
              </View>
            ) : null}
            <View style={[styles.footer, dark && styles.audioFooter]}>
              <Text
                style={[
                  styles.pill,
                  { backgroundColor: pill.background, color: pill.ink },
                ]}
              >
                {pill.label}
              </Text>
              <Text
                style={[
                  styles.cta,
                  kind === 'feature' && styles.featureCta,
                  dark && styles.audioCta,
                ]}
              >
                {cta[kind]} →
              </Text>
            </View>
          </View>
        </PressableScale>
      </MamCard>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E4EBE7',
    backgroundColor: '#FFFFFF',
  },
  audioCard: { backgroundColor: '#1F4C3C', borderColor: '#1F4C3C' },
  art: { height: 150, overflow: 'hidden' },
  featureArt: { height: 200 },
  audioArt: { height: 132 },
  badges: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    overflow: 'hidden',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    color: '#FFFFFF',
    backgroundColor: 'rgba(20, 45, 39, 0.7)',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
  },
  minutes: { backgroundColor: '#267D69' },
  body: { padding: spacing.lg, gap: spacing.sm },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  meta: { color: MUTED, fontSize: 12, lineHeight: 18, flexShrink: 0 },
  source: {
    flex: 1,
    color: '#126E52',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
    textAlign: 'right',
  },
  audioMuted: { color: '#C9E5D5' },
  audioSource: { color: '#7BE0B5' },
  title: {
    color: INK,
    fontFamily: 'Lora',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 23,
  },
  featureTitle: { fontSize: 20, lineHeight: 26 },
  audioTitle: { color: '#FFFFFF' },
  summary: { color: MUTED, fontSize: 14, lineHeight: 20 },
  wave: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    height: 38,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(5, 37, 29, 0.48)',
  },
  bar: { width: 3, borderRadius: 3, backgroundColor: '#6CE2B1' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: 48,
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#E4EBE7',
  },
  audioFooter: { borderTopColor: 'rgba(255, 255, 255, 0.2)' },
  pill: {
    overflow: 'hidden',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  cta: { color: MOSS, fontSize: 14, lineHeight: 20, fontWeight: '800' },
  featureCta: {
    overflow: 'hidden',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: '#FFFFFF',
    backgroundColor: MOSS,
  },
  audioCta: {
    overflow: 'hidden',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: '#123C30',
    backgroundColor: '#FFFFFF',
  },
})
