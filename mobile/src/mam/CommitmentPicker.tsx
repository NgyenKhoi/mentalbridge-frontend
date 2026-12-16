// Ported from mentalbridge/features/mam/CommitmentPicker.tsx; keep in sync.
import { useState } from 'react'
import { View } from 'react-native'
import { Text } from '@/components/Text'

import { PressableScale } from '@/components/PressableScale'

import { ChipRadioGroup } from './ChipRadioGroup'
import type {
  CompanionCommitment,
  CompanionCommitmentKind,
  CompanionCommitmentMinutes,
  CompanionCommitmentSource,
} from './core/companion-contract'
import {
  COMMITMENT_CHIP,
  COMMITMENT_CHIP_KINDS,
  COMMITMENT_FAILED_LINE,
  COMMITMENT_LIMIT_LINE,
  COMMITMENT_MINUTES,
  COMMITMENT_WHEN_LABEL,
  localToday,
  shiftLocalDate,
  type CommitmentWhen,
} from './core/companion-copy'
import { choice } from './mam-choice-styles'
import { useCompanionState } from './use-companion-state'

const KIND_OPTIONS = COMMITMENT_CHIP_KINDS.map((kind) => ({
  value: kind,
  label: COMMITMENT_CHIP[kind] ?? kind,
}))
const MINUTE_OPTIONS = COMMITMENT_MINUTES.map((minutes) => ({
  value: minutes as number,
  label: `${minutes} phút`,
}))
const WHEN_OPTIONS = (['today', 'tomorrow'] as const).map((when) => ({
  value: when,
  label: COMMITMENT_WHEN_LABEL[when],
}))

/**
 * Makes a lời hẹn: what, how long, when. Used by the chat chip and the Home card (after "Đổi việc nhẹ hơn").
 * The caller shows the confirmation.
 */
export function CommitmentPicker({
  accountId,
  source,
  defaultMinutes = 5,
  defaultWhen = 'tomorrow',
  onCreated,
  onCancel,
}: Readonly<{
  accountId: string
  source: CompanionCommitmentSource
  defaultMinutes?: CompanionCommitmentMinutes
  defaultWhen?: CommitmentWhen
  onCreated: (commitment: CompanionCommitment, when: CommitmentWhen) => void
  onCancel: () => void
}>) {
  const { createCommitment } = useCompanionState(accountId)
  const [kind, setKind] = useState<CompanionCommitmentKind | null>(null)
  const [minutes, setMinutes] = useState<number>(defaultMinutes ?? 5)
  const [when, setWhen] = useState<CommitmentWhen>(defaultWhen)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<'limit' | 'failed' | null>(null)
  const save = async () => {
    if (!kind || saving) return
    setSaving(true)
    setProblem(null)
    const today = localToday()
    const result = await createCommitment({
      kind,
      minutes: minutes as CompanionCommitmentMinutes,
      dueOn: when === 'today' ? today : shiftLocalDate(today, 1),
      source,
    })
    setSaving(false)
    if (result === 'COMMITMENT_LIMIT') return setProblem('limit')
    if (!result) return setProblem('failed')
    onCreated(result, when)
  }
  return (
    <View
      accessibilityLabel="Hẹn Mầm một việc nhỏ"
      style={choice.block}
      testID="mam-commitment-picker"
    >
      <View style={choice.group}>
        <Text style={choice.groupLabel}>Việc nhỏ nào?</Text>
        <ChipRadioGroup
          label="Việc nhỏ nào?"
          options={KIND_OPTIONS}
          value={kind}
          onChange={setKind}
          disabled={saving}
        />
      </View>
      <View style={choice.group}>
        <Text style={choice.groupLabel}>Trong bao lâu?</Text>
        <ChipRadioGroup
          label="Trong bao lâu?"
          options={MINUTE_OPTIONS}
          value={minutes}
          onChange={setMinutes}
          disabled={saving}
        />
      </View>
      <View style={choice.group}>
        <Text style={choice.groupLabel}>Khi nào?</Text>
        <ChipRadioGroup
          label="Khi nào?"
          options={WHEN_OPTIONS}
          value={when}
          onChange={setWhen}
          disabled={saving}
        />
      </View>
      {problem ? (
        <Text accessibilityRole="alert" style={choice.warn}>
          {problem === 'limit' ? COMMITMENT_LIMIT_LINE : COMMITMENT_FAILED_LINE}
        </Text>
      ) : null}
      <View style={choice.actions}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Hẹn Mầm"
          accessibilityState={{ disabled: !kind || saving, busy: saving }}
          disabled={!kind || saving}
          onPress={() => void save()}
          style={[choice.primary, (!kind || saving) && choice.off]}
          testID="mam-commitment-save"
        >
          <Text style={choice.primaryText}>
            {saving ? 'Đang lưu…' : 'Hẹn Mầm'}
          </Text>
        </PressableScale>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Thôi"
          disabled={saving}
          onPress={onCancel}
          style={choice.quiet}
        >
          <Text style={choice.quietText}>Thôi</Text>
        </PressableScale>
      </View>
    </View>
  )
}
