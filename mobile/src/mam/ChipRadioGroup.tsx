// Ported from mentalbridge/features/mam/ChipRadioGroup.tsx; keep in sync.
import { View } from 'react-native'
import { Text } from '@/components/Text'

import { PressableScale } from '@/components/PressableScale'

import { choice } from './mam-choice-styles'

/** Single choice as pill chips with radio semantics (one chosen at a time). */
export function ChipRadioGroup<T extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: Readonly<{
  label: string
  options: readonly Readonly<{ value: T; label: string }>[]
  value: T | null
  onChange: (value: T) => void
  disabled?: boolean
}>) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={choice.chips}
    >
      {options.map((option) => {
        const on = option.value === value
        return (
          <PressableScale
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: on, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={[choice.chip, on && choice.chipOn]}
          >
            <Text style={[choice.chipText, on && choice.chipTextOn]}>
              {option.label}
            </Text>
          </PressableScale>
        )
      })}
    </View>
  )
}
