import { useContext, useRef } from 'react'
import {
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type TextStyle,
  type View,
} from 'react-native'

import { MAM_LONG_PRESS_MS, MamCardSummon } from '@/mam/mam-card-summon'
import { useMamPageAction } from '@/mam/mam-yield'
import { colors, radii, spacing, typography } from '@/theme/tokens'

export function PrimaryButton({
  disabled = false,
  label,
  onPress,
  testID,
  tone = 'default',
  labelStyle,
  leadingIcon,
  accessibilityLabel,
}: Readonly<{
  disabled?: boolean
  label: string
  onPress: () => void
  testID?: string
  tone?: 'default' | 'light' | 'darkPill' | 'dashboard'
  leadingIcon?: string
  accessibilityLabel?: string
  labelStyle?: StyleProp<TextStyle>
}>) {
  const ref = useRef<View>(null)
  useMamPageAction(ref)
  // Inside a Mầm card a long-press on the button summons her instead of pressing it.
  const cardSummon = useContext(MamCardSummon)
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      {...(cardSummon
        ? { onLongPress: cardSummon, delayLongPress: MAM_LONG_PRESS_MS }
        : {})}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        tone === 'light' && styles.lightButton,
        tone === 'darkPill' && styles.darkPill,
        tone === 'dashboard' && styles.dashboard,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.label,
          tone === 'light' && styles.lightLabel,
          labelStyle,
          disabled && styles.disabledLabel,
        ]}
      >
        {leadingIcon ? leadingIcon + '  ' : null}
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.tealDeep,
    borderRadius: radii.control,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  dashboard: {
    alignSelf: 'stretch',
    borderRadius: radii.pill,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  darkPill: {
    alignSelf: 'stretch',
    borderRadius: radii.pill,
    backgroundColor: '#174A32',
  },
  lightButton: {
    alignSelf: 'stretch',
    borderRadius: radii.pill,
    backgroundColor: colors.tealPale,
  },
  lightLabel: { color: colors.tealDeep, textAlign: 'center' },
  pressed: {
    opacity: 0.82,
  },
  // Mirrors the web .saveBtn:disabled — a quiet neutral fill with readable
  // muted text instead of a washed-out primary colour.
  disabled: {
    backgroundColor: '#E6EAE7',
  },
  disabledLabel: {
    color: '#5B6470',
  },
  label: {
    color: colors.white,
    fontSize: typography.body,
    fontWeight: '700',
  },
})
