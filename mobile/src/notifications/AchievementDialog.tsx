import { Modal, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'

import { AppIcon } from '@/components/AppIcon'
import { dialogEntering, useMotionProps } from '@/components/motion'
import { PrimaryButton } from '@/components/PrimaryButton'
import { Text } from '@/components/Text'
import { colors, radii, spacing } from '@/theme/tokens'

/** "You earned an achievement": shown over any screen when the realtime pointer brings a new ACHIEVEMENT_EARNED. */
export function AchievementDialog({
  title,
  body,
  onOpen,
  onLater,
}: Readonly<{
  title: string
  body: string
  onOpen: () => void
  onLater: () => void
}>) {
  const motion = useMotionProps({ entering: dialogEntering })
  return (
    <Modal
      transparent
      statusBarTranslucent
      animationType="fade"
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={onLater}
    >
      <View style={styles.backdrop}>
        <Animated.View
          {...motion}
          accessibilityViewIsModal
          testID="achievement-dialog"
          style={styles.card}
        >
          <View style={styles.badge}>
            <AppIcon name="award" size={32} color={colors.tealDeep} />
          </View>
          <Text
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            style={styles.title}
          >
            {title}
          </Text>
          <Text style={styles.body}>{body}</Text>
          <View style={styles.actions}>
            <PrimaryButton
              size="primary"
              fullWidth
              label="Xem thành tựu"
              onPress={onOpen}
            />
            <PrimaryButton
              size="secondary"
              fullWidth
              tone="outline"
              label="Để sau"
              onPress={onLater}
            />
          </View>
        </Animated.View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: 'rgba(12, 35, 29, 0.42)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.xl,
    borderRadius: radii.panel,
    backgroundColor: colors.surface,
  },
  badge: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceSoft,
  },
  title: {
    color: colors.ink,
    fontFamily: 'serif',
    fontSize: 22,
    lineHeight: 29,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    color: colors.inkSoft,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
  actions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.sm },
})
