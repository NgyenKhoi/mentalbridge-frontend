// Ported from mentalbridge/features/home/HomeFocus.tsx; keep in sync.
import { useState } from 'react'
import { View } from 'react-native'
import { Text } from '@/components/Text'

import { PressableScale } from '@/components/PressableScale'
import { GOAL_LABEL } from '@/mam/core/companion-copy'
import { choice } from '@/mam/mam-choice-styles'
import { MamFocusPicker } from '@/mam/MamFocusPicker'
import { useCompanionState } from '@/mam/use-companion-state'

/**
 * The 14-day focus goal on the Home card: the goal as a quiet chip with "Đổi", or, once a screening exists and
 * no goal is chosen yet, the quiet link "Chọn điều bạn muốn nhẹ đi". Both open the picker inline.
 */
export function HomeFocus({
  accountId,
  hasScreening,
}: Readonly<{ accountId: string; hasScreening: boolean }>) {
  const { state } = useCompanionState(accountId)
  const [open, setOpen] = useState(false)
  const focus = state?.focus ?? null
  if (!state || (!focus && !hasScreening)) return null
  return (
    <View testID="home-focus">
      <View style={choice.goalLine}>
        {focus ? (
          <View style={choice.goalChip}>
            <Text style={choice.goalChipText}>
              Mục tiêu 14 ngày: {GOAL_LABEL[focus.goal]}
            </Text>
          </View>
        ) : null}
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={
            focus ? 'Đổi mục tiêu 14 ngày' : 'Chọn điều bạn muốn nhẹ đi'
          }
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((value) => !value)}
          style={choice.quiet}
          testID="home-focus-toggle"
        >
          <Text style={choice.quietText}>
            {focus ? 'Đổi' : 'Chọn điều bạn muốn nhẹ đi'}
          </Text>
        </PressableScale>
      </View>
      {open ? (
        <MamFocusPicker
          accountId={accountId}
          initial={focus?.goal ?? null}
          onSkip={() => setOpen(false)}
        />
      ) : null}
    </View>
  )
}
