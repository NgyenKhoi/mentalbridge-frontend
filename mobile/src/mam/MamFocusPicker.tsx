// Ported from mentalbridge/features/mam/MamFocusPicker.tsx; keep in sync.
import { useState } from 'react'
import { View } from 'react-native'
import { Text } from '@/components/Text'

import { PressableScale } from '@/components/PressableScale'

import { ChipRadioGroup } from './ChipRadioGroup'
import {
  COMPANION_GOALS,
  GOAL_LABEL,
  focusSavedLine,
  localToday,
} from './core/companion-copy'
import type { CompanionFocusGoal } from './core/companion-contract'
import { choice } from './mam-choice-styles'
import { useCompanionState } from './use-companion-state'

const OPTIONS = COMPANION_GOALS.map((goal) => ({
  value: goal,
  label: GOAL_LABEL[goal],
}))

/**
 * Mầm asks what the user wants lighter over the next 14 days and saves the answer as the focus goal.
 * "Để sau" leaves nothing saved. After saving, the block is replaced by Mầm's one line.
 */
export function MamFocusPicker({
  accountId,
  initial = null,
  onSaved,
  onSkip,
}: Readonly<{
  accountId: string
  /** The goal already chosen, when the user is changing it. */
  initial?: CompanionFocusGoal | null
  onSaved?: (goal: CompanionFocusGoal) => void
  onSkip: () => void
}>) {
  const { patch } = useCompanionState(accountId)
  const [goal, setGoal] = useState<CompanionFocusGoal | null>(initial)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [saved, setSaved] = useState<CompanionFocusGoal | null>(null)
  const save = async () => {
    if (!goal || saving) return
    setSaving(true)
    setFailed(false)
    const next = await patch({ focus: { goal, chosenOn: localToday() } })
    setSaving(false)
    if (!next) return setFailed(true)
    setSaved(goal)
    onSaved?.(goal)
  }
  if (saved)
    return (
      <View style={choice.block}>
        <Text accessibilityLiveRegion="polite" style={choice.line}>
          {focusSavedLine(saved)}
        </Text>
      </View>
    )
  const label = '14 ngày tới, bạn muốn điều gì nhẹ đi?'
  return (
    <View style={choice.block}>
      <Text accessibilityRole="header" style={choice.title}>
        {label}
      </Text>
      <ChipRadioGroup
        label={label}
        options={OPTIONS}
        value={goal}
        onChange={setGoal}
        disabled={saving}
      />
      {failed ? (
        <Text accessibilityRole="alert" style={choice.warn}>
          Chưa lưu được lựa chọn. Bạn thử lại nhé.
        </Text>
      ) : null}
      <View style={choice.actions}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Chọn điều này"
          accessibilityState={{ disabled: !goal || saving, busy: saving }}
          disabled={!goal || saving}
          onPress={() => void save()}
          style={[choice.primary, (!goal || saving) && choice.off]}
          testID="mam-focus-save"
        >
          <Text style={choice.primaryText}>
            {saving ? 'Đang lưu…' : 'Chọn điều này'}
          </Text>
        </PressableScale>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Để sau"
          disabled={saving}
          onPress={onSkip}
          style={choice.quiet}
          testID="mam-focus-skip"
        >
          <Text style={choice.quietText}>Để sau</Text>
        </PressableScale>
      </View>
    </View>
  )
}
