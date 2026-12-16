import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/Text'
import Animated, { FadeOut } from 'react-native-reanimated'

import { PressableScale } from '@/components/PressableScale'
import { revealEntering, useMotionProps } from '@/components/motion'
import { colors, radii } from '@/theme/tokens'

/** The 8 s an automatic line stays (web `CELEBRATION_MS`). */
export const MAM_BUBBLE_HOLD_MS = 8000

export type MamBubbleAction = Readonly<{
  label: string
  primary: boolean
  onPress: () => void
}>

/**
 * What Mầm says on her own (web `MamCelebrationBubble` and the moment bubble): a trajectory or event line, an
 * award's "happy" line, a booking or plan moment. It is automatic, so it is not a dialog and never takes focus;
 * the close button, an action, or `holdMs` without a touch end it (`holdMs: null` waits for the user, as a moment
 * does). The line is a polite live region: it is spoken once, after it has mounted, and again when it changes.
 */
export function MamBubble({
  text,
  actions = [],
  closeLabel = 'Đóng',
  holdMs = MAM_BUBBLE_HOLD_MS,
  closeOnAction = true,
  onClose,
  onCloseButton = onClose,
  bubbleRef,
  bottom,
  top,
  left,
  width,
  onHeight,
  testID = 'mam-bubble',
  children,
}: Readonly<{
  text: string
  actions?: readonly MamBubbleAction[]
  closeLabel?: string | undefined
  holdMs?: number | null | undefined
  /** An action also closes the bubble (a moment closes itself in its own action). */
  closeOnAction?: boolean
  onClose: () => void
  /** The close button itself, when it means more than closing (D4: Mầm then says one line). */
  onCloseButton?: (() => void) | undefined
  bubbleRef?: RefObject<View | null> | undefined
  /** Above the dock (`bottom`), or beside a perched Mầm (`top`, window coordinates). */
  bottom?: number | undefined
  top?: number | undefined
  left: number
  width: number
  /** The bubble's laid-out height, for a placement beside a perch. */
  onHeight?: ((height: number) => void) | undefined
  testID?: string
  /** Under the line: a guide's dots, a consent form, an assist body. */
  children?: ReactNode
}>) {
  const [spoken, setSpoken] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setSpoken(text), 60)
    return () => clearTimeout(timer)
  }, [text])
  // The hold restarts with every new line and every new `onClose`.
  useEffect(() => {
    if (holdMs === null) return
    const timer = setTimeout(onClose, holdMs)
    return () => clearTimeout(timer)
  }, [holdMs, onClose, text])
  const motion = useMotionProps({
    entering: revealEntering,
    exiting: FadeOut.duration(140),
  })
  return (
    <Animated.View
      {...motion}
      testID={testID}
      onLayout={
        onHeight
          ? (event) => onHeight(event.nativeEvent.layout.height)
          : undefined
      }
      style={[
        styles.bubble,
        top === undefined ? { bottom, left, width } : { top, left, width },
      ]}
    >
      <View ref={bubbleRef} collapsable={false} style={styles.inner}>
        <View style={styles.head}>
          <MaterialCommunityIcons name="leaf" size={18} color={colors.teal} />
          <Text style={styles.title}>Mầm</Text>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={closeLabel}
            onPress={onCloseButton}
            style={styles.close}
            testID={`${testID}-close`}
          >
            <MaterialCommunityIcons name="close" size={20} color={colors.ink} />
          </PressableScale>
        </View>
        {text ? (
          <Text accessibilityLiveRegion="polite" style={styles.text}>
            {spoken || text}
          </Text>
        ) : null}
        {children}
        {actions.length ? (
          <View style={styles.actions}>
            {actions.map((action) => (
              <PressableScale
                key={action.label}
                accessibilityRole="button"
                accessibilityLabel={action.label}
                onPress={() => {
                  action.onPress()
                  if (closeOnAction) onClose()
                }}
                style={action.primary ? styles.primary : styles.secondary}
              >
                <Text
                  style={
                    action.primary ? styles.primaryText : styles.secondaryText
                  }
                >
                  {action.label}
                </Text>
              </PressableScale>
            ))}
          </View>
        ) : null}
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  inner: { gap: 8 },
  bubble: {
    position: 'absolute',
    maxWidth: 320,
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
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flex: 1, color: colors.tealDeep, fontWeight: '700', fontSize: 14 },
  close: {
    minWidth: 44,
    minHeight: 44,
    marginRight: -10,
    marginTop: -10,
    marginBottom: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { color: colors.ink, fontSize: 14, lineHeight: 21 },
  actions: { gap: 8, marginTop: 4 },
  primary: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.tealDeep,
  },
  primaryText: { color: colors.white, fontWeight: '700', fontSize: 14 },
  secondary: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryText: { color: colors.inkSoft, fontWeight: '600', fontSize: 14 },
})
