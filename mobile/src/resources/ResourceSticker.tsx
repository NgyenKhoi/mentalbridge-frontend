import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'

import { Text } from '@/components/Text'
import { PrimaryButton } from '@/components/PrimaryButton'
import { colors, spacing } from '@/theme/tokens'

// Port of web `AnimatedResourceSticker` for the two page-state variants (80x80 art, same paths and palette).
const variants = {
  garden: { main: '#4D9985', accent: '#F0AD55', soft: '#DCEFE5' },
  rest: { main: '#7669A5', accent: '#E1A651', soft: '#E9E3F4' },
} as const
export type ResourceStickerVariant = keyof typeof variants
const PAPER = '#FFFAF2'

function Artwork({ variant }: Readonly<{ variant: ResourceStickerVariant }>) {
  const { main, accent } = variants[variant]
  if (variant === 'rest')
    return (
      <>
        <Path
          fill={main}
          d="M57 13c-20 2-30 25-18 41 8 10 23 12 34 5-7 12-20 18-34 15C20 70 9 52 13 34 17 17 36 7 57 13Z"
        />
        <Path
          fill={accent}
          d="m61 21 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1 3-7Z"
        />
      </>
    )
  return (
    <>
      <Path fill={main} d="M38 69c-3-17 0-33 10-48 5 17 2 34-10 48Z" />
      <Path
        fill={main}
        d="M38 68C25 60 18 49 17 34c14 4 23 14 27 29M42 56c8-9 17-13 28-12-3 14-13 23-30 27"
      />
      <Path
        fill="none"
        stroke={PAPER}
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M39 70v7"
      />
    </>
  )
}

export function ResourceSticker({
  variant,
  size = 126,
}: Readonly<{ variant: ResourceStickerVariant; size?: number }>) {
  const reduceMotion = useReducedMotion()
  const lift = useSharedValue(0)
  useEffect(() => {
    if (reduceMotion) return
    lift.set(
      withRepeat(
        withSequence(
          withTiming(-4, { duration: 1700 }),
          withTiming(0, { duration: 1700 }),
        ),
        -1,
      ),
    )
  }, [reduceMotion, lift])
  const float = useAnimatedStyle(() => ({
    transform: [{ translateY: lift.value }],
  }))
  const { soft, main } = variants[variant]
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.halo,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: soft,
          borderColor: `${main}40`,
        },
      ]}
    >
      <Animated.View style={float}>
        <Svg width={size * 0.65} height={size * 0.65} viewBox="0 0 80 80">
          <Artwork variant={variant} />
        </Svg>
      </Animated.View>
    </View>
  )
}

/** Web page state (loading, empty, error): sticker, serif title, one sentence, optional retry. */
export function ResourceStatePanel({
  variant,
  title,
  body,
  tone,
  onRetry,
}: Readonly<{
  variant: ResourceStickerVariant
  title: string
  body: string
  tone: 'status' | 'alert'
  onRetry?: () => void
}>) {
  return (
    <View
      accessibilityRole={tone === 'alert' ? 'alert' : undefined}
      accessibilityLiveRegion={tone === 'alert' ? 'assertive' : 'polite'}
      style={styles.panel}
    >
      <ResourceSticker variant={variant} />
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text style={styles.body}>{body}</Text>
      {onRetry ? (
        <PrimaryButton label="Thử tải lại" size="primary" onPress={onRetry} />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  halo: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  panel: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.xl,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  title: {
    color: '#16302A',
    fontSize: 22,
    lineHeight: 29,
    textAlign: 'center',
  },
  body: {
    color: '#546B60',
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
})
