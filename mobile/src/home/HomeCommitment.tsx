// Ported from mentalbridge/features/home/HomeCommitment.tsx; keep in sync.
import { useState } from 'react'
import { View } from 'react-native'
import { Text } from '@/components/Text'

import { PressableScale } from '@/components/PressableScale'
import type {
  CompanionCommitment,
  CompanionCommitmentKind,
} from '@/mam/core/companion-contract'
import {
  COMMITMENT_FAILED_LINE,
  COMMITMENT_LIMIT_LINE,
  COMMITMENT_PHRASE,
  commitmentSavedLine,
  dueCommitment,
  localToday,
  shiftLocalDate,
} from '@/mam/core/companion-copy'
import { dispatchMamEvent } from '@/mam/core/mam-events'
import { choice } from '@/mam/mam-choice-styles'
import { CommitmentPicker } from '@/mam/CommitmentPicker'
import { useCompanionState } from '@/mam/use-companion-state'

// What the card says after the user answered; the answered lời hẹn leaves the state, so it is kept here.
type Follow =
  | { step: 'done' }
  | { step: 'not-yet'; kind: CompanionCommitmentKind }
  | { step: 'swap' }
  | { step: 'saved'; kind: CompanionCommitmentKind; tomorrow: boolean }
  | { step: 'closed' }

const SWAP_LINE = 'Ok, mình chọn việc nhẹ hơn nhé.'

function Answer({
  label,
  disabled,
  onPress,
  testID,
}: Readonly<{
  label: string
  disabled: boolean
  onPress: () => void
  testID: string
}>) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[choice.secondary, disabled && choice.off]}
      testID={testID}
    >
      <Text style={choice.secondaryText}>{label}</Text>
    </PressableScale>
  )
}

/**
 * "Hôm qua bạn hẹn Mầm: … Xong chưa?" on the Home card, from the newest open lời hẹn due yesterday or today.
 * Three quiet answers; none is a primary. Done, not yet and swap each end in one line from Mầm.
 */
export function HomeCommitment({ accountId }: Readonly<{ accountId: string }>) {
  const { state, resolveCommitment, createCommitment } =
    useCompanionState(accountId)
  const [follow, setFollow] = useState<Follow | null>(null)
  const [busy, setBusy] = useState(false)
  // The lời hẹn being answered: it leaves the state at once, but the block must not flicker out first.
  const [held, setHeld] = useState<CompanionCommitment | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const today = localToday()
  const due = dueCommitment(state, today) ?? held

  const answer = async (
    commitment: CompanionCommitment,
    status: 'DONE' | 'NOT_YET' | 'SWAPPED',
  ) => {
    if (busy) return
    setBusy(true)
    setHeld(commitment)
    setProblem(null)
    const result = await resolveCommitment(commitment.id, status)
    setBusy(false)
    if (!result) {
      setHeld(null)
      return setProblem(COMMITMENT_FAILED_LINE)
    }
    // The answer as the server holds it: another device may have answered first, differently.
    if (result.status === 'DONE') {
      dispatchMamEvent({ type: 'commitment-done' })
      setFollow({ step: 'done' })
    } else if (result.status === 'NOT_YET')
      setFollow({ step: 'not-yet', kind: commitment.kind })
    else if (result.status === 'SWAPPED') setFollow({ step: 'swap' })
    else {
      setHeld(null)
      setProblem(COMMITMENT_FAILED_LINE)
    }
  }
  const rebook = async (kind: CompanionCommitmentKind) => {
    if (busy) return
    setBusy(true)
    setProblem(null)
    const result = await createCommitment({
      kind,
      minutes: 5,
      dueOn: shiftLocalDate(today, 1),
      source: 'HOME',
    })
    setBusy(false)
    if (result === 'COMMITMENT_LIMIT') return setProblem(COMMITMENT_LIMIT_LINE)
    if (!result) return setProblem(COMMITMENT_FAILED_LINE)
    setFollow({ step: 'saved', kind, tomorrow: true })
  }
  const visible = follow ? follow.step !== 'closed' : due !== null
  if (!visible) return null
  return (
    <View
      accessibilityLabel="Lời hẹn với Mầm"
      style={choice.ask}
      testID="home-commitment"
    >
      {!follow && due ? (
        <>
          <Text style={choice.line}>
            {due.dueOn === today ? 'Hôm nay' : 'Hôm qua'} bạn hẹn Mầm:{' '}
            {COMMITMENT_PHRASE[due.kind]}
            {due.minutes ? ` (${due.minutes} phút)` : ''}. Xong chưa?
          </Text>
          <View style={choice.actions}>
            <Answer
              label="Xong rồi"
              disabled={busy}
              onPress={() => void answer(due, 'DONE')}
              testID="home-commitment-done"
            />
            <Answer
              label="Chưa"
              disabled={busy}
              onPress={() => void answer(due, 'NOT_YET')}
              testID="home-commitment-not-yet"
            />
            <Answer
              label="Đổi việc nhẹ hơn"
              disabled={busy}
              onPress={() => void answer(due, 'SWAPPED')}
              testID="home-commitment-swap"
            />
          </View>
        </>
      ) : null}
      {follow?.step === 'done' ? (
        <Text accessibilityLiveRegion="polite" style={choice.line}>
          Giỏi lắm nè, Mầm ghi lại rồi.
        </Text>
      ) : null}
      {follow?.step === 'not-yet' ? (
        <>
          <Text accessibilityLiveRegion="polite" style={choice.line}>
            Không sao hết. Mai 5 phút thôi cũng được.
          </Text>
          <View style={choice.actions}>
            <Answer
              label="Hẹn lại mai 5 phút"
              disabled={busy}
              onPress={() => void rebook(follow.kind)}
              testID="home-commitment-rebook"
            />
          </View>
        </>
      ) : null}
      {follow?.step === 'swap' ? (
        <>
          <Text accessibilityLiveRegion="polite" style={choice.line}>
            {SWAP_LINE}
          </Text>
          <CommitmentPicker
            accountId={accountId}
            source="HOME"
            defaultMinutes={5}
            defaultWhen="today"
            onCreated={(created, when) =>
              setFollow({
                step: 'saved',
                kind: created.kind,
                tomorrow: when === 'tomorrow',
              })
            }
            onCancel={() => setFollow({ step: 'closed' })}
          />
        </>
      ) : null}
      {follow?.step === 'saved' ? (
        <Text accessibilityLiveRegion="polite" style={choice.line}>
          {commitmentSavedLine(
            follow.kind,
            follow.tomorrow ? 'tomorrow' : 'today',
          )}
        </Text>
      ) : null}
      {problem ? (
        <Text accessibilityRole="alert" style={choice.warn}>
          {problem}
        </Text>
      ) : null}
    </View>
  )
}
