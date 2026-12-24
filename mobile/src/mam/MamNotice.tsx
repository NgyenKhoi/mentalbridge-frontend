import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/Text'
import Animated, { FadeOut } from 'react-native-reanimated'

import { PressableScale } from '@/components/PressableScale'
import { revealEntering, useMotionProps } from '@/components/motion'
import { colors, radii } from '@/theme/tokens'

/**
 * The one-time tip and the dizzy message (web `MamNoticeBubble`): a short bubble above the dock with one confirm, and
 * "Ẩn Mầm" next to it on the dizzy one. The text is a polite live region: it is spoken once, after it has mounted.
 */
export function MamNotice({
  text,
  confirmLabel,
  onClose,
  onHide,
  bottom,
  left,
}: Readonly<{
  text: string
  confirmLabel: string
  onClose: () => void
  /** Offers "Ẩn Mầm" next to the confirm button. */
  onHide?: (() => void) | undefined
  bottom: number
  left: number
}>) {
  // A live region announces only text that changes after it is mounted.
  const [spoken, setSpoken] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setSpoken(text), 60)
    return () => clearTimeout(timer)
  }, [text])
  const motion = useMotionProps({
    entering: revealEntering,
    exiting: FadeOut.duration(140),
  })
  return (
    <Animated.View
      {...motion}
      testID="mam-notice"
      style={[styles.bubble, { bottom, left }]}
    >
      <Text accessibilityLiveRegion="polite" style={styles.text}>
        {spoken || text}
      </Text>
      <View style={styles.actions}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={confirmLabel}
          onPress={onClose}
          style={styles.confirm}
        >
          <Text style={styles.confirmText}>{confirmLabel}</Text>
        </PressableScale>
        {onHide ? (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Ẩn Mầm"
            onPress={onHide}
            style={styles.hide}
          >
            <Text style={styles.hideText}>Ẩn Mầm</Text>
          </PressableScale>
        ) : null}
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  bubble: {
    position: 'absolute',
    width: 300,
    maxWidth: '86%',
    gap: 12,
    padding: 14,
    borderRadius: radii.panel,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    shadowColor: '#1B2A22',
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  text: { color: colors.ink, fontSize: 14, lineHeight: 21 },
  actions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  confirm: {
    minHeight: 44,
    minWidth: 96,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.tealDeep,
  },
  confirmText: { color: colors.white, fontWeight: '700', fontSize: 14 },
  hide: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  hideText: { color: colors.inkSoft, fontWeight: '600', fontSize: 14 },
})
