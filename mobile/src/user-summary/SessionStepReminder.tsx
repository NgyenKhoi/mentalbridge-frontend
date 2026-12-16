// Ported from mentalbridge/features/appointments/components/SessionStepReminder.tsx; keep in sync.
import { useState } from 'react'
import { View } from 'react-native'
import { Text } from '@/components/Text'

import { PressableScale } from '@/components/PressableScale'
import {
  COMMITMENT_FAILED_LINE,
  COMMITMENT_LIMIT_LINE,
  localToday,
  shiftLocalDate,
} from '@/mam/core/companion-copy'
import { currentMamAccountId } from '@/mam/mam-account'
import { choice } from '@/mam/mam-choice-styles'
import { useCompanionState } from '@/mam/use-companion-state'

/**
 * Under the agreed next steps of a session summary: "Hẹn Mầm nhắc mình làm 1 bước" makes one lời hẹn for
 * tomorrow, which Mầm asks about on Home. Without Mầm's account (not signed in as a USER) it renders nothing.
 */
export function SessionStepReminder() {
  const accountId = currentMamAccountId()
  const { createCommitment } = useCompanionState(accountId)
  const [outcome, setOutcome] = useState<'saved' | 'limit' | 'failed' | null>(
    null,
  )
  const [busy, setBusy] = useState(false)
  if (!accountId) return null

  const remind = async () => {
    if (busy) return
    setBusy(true)
    const result = await createCommitment({
      kind: 'SPECIALIST_STEP',
      minutes: null,
      dueOn: shiftLocalDate(localToday(), 1),
      source: 'SESSION',
    })
    setBusy(false)
    setOutcome(
      result === 'COMMITMENT_LIMIT' ? 'limit' : result ? 'saved' : 'failed',
    )
  }

  if (outcome === 'saved')
    return (
      <Text
        accessibilityLiveRegion="polite"
        style={choice.line}
        testID="session-step-reminder-saved"
      >
        Mai Mầm hỏi lại nhé.
      </Text>
    )
  return (
    <View style={choice.goalLine}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Hẹn Mầm nhắc mình làm 1 bước"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={() => void remind()}
        style={[choice.secondary, busy && choice.off]}
        testID="session-step-reminder"
      >
        <Text style={choice.secondaryText}>Hẹn Mầm nhắc mình làm 1 bước</Text>
      </PressableScale>
      {outcome ? (
        <Text accessibilityRole="alert" style={choice.warn}>
          {outcome === 'limit' ? COMMITMENT_LIMIT_LINE : COMMITMENT_FAILED_LINE}
        </Text>
      ) : null}
    </View>
  )
}
