import { useContext, useRef } from 'react'
import {
  Pressable,
  StyleSheet,
  type StyleProp,
  type TextStyle,
  type View,
} from 'react-native'
import { Text } from '@/components/Text'

import { MAM_LONG_PRESS_MS, MamCardSummon } from '@/mam/mam-card-summon'
import { useMamPageAction } from '@/mam/mam-yield'
import { colors, radii, spacing, typography } from '@/theme/tokens'

// Sizing standard (UI-WORKFLOW): primary 48, secondary 40, compact 36 with hitSlop up to 48.
// Without `size` the button keeps its legacy look (tone-driven stretch, 16/700 label).
export type PrimaryButtonSize = 'primary' | 'secondary' | 'compact'

const COMPACT_HIT_SLOP = { top: 6, bottom: 6, left: 4, right: 4 } as const

export function PrimaryButton({
  disabled = false,
  label,
  onPress,
  testID,
  tone = 'default',
  size,
  fullWidth = false,
  labelStyle,
  leadingIcon,
  accessibilityLabel,
}: Readonly<{
  disabled?: boolean
  label: string
  onPress: () => void
  testID?: string
  tone?: 'default' | 'light' | 'darkPill' | 'dashboard' | 'outline'
  size?: PrimaryButtonSize
  // Stretch to the row; only for the single full-width action of a sheet or form.
  fullWidth?: boolean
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
      hitSlop={size === 'compact' ? COMPACT_HIT_SLOP : undefined}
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
        tone === 'outline' && styles.outlineButton,
        size && styles[size],
        (size || fullWidth) && {
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.label,
          (tone === 'light' || tone === 'outline') && styles.lightLabel,
          size && styles[`${size}Label`],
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
  outlineButton: {
    backgroundColor: colors.surface,
    borderColor: colors.teal,
    borderWidth: 1,
  },
  primary: {
    minHeight: 48,
    paddingHorizontal: 20,
    paddingVertical: spacing.sm,
  },
  secondary: {
    minHeight: 40,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  compact: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  primaryLabel: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    textAlign: 'center',
  },
  secondaryLabel: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    textAlign: 'center',
  },
  compactLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    textAlign: 'center',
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
