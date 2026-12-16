// Ported from mentalbridge/features/ai-companion/components/ChatCommitmentOffer.tsx; keep in sync.
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Text } from '@/components/Text'

import { PressableScale } from '@/components/PressableScale'
import type { CompanionCommitmentKind } from '@/mam/core/companion-contract'
import {
  commitmentSavedLine,
  localToday,
  type CommitmentWhen,
} from '@/mam/core/companion-copy'
import { mamDailyKey, readMamDaily, writeMamDaily } from '@/mam/core/mam-daily'
import { CommitmentPicker } from '@/mam/CommitmentPicker'
import { choice } from '@/mam/mam-choice-styles'

type Phase =
  | { step: 'chip' }
  | { step: 'picker' }
  | { step: 'done'; kind: CompanionCommitmentKind; when: CommitmentWhen }
  | { step: 'gone' }

/**
 * Under Mầm's latest reply, once the conversation has some depth: a quiet way to turn the talk into one small
 * promise (lời hẹn). Offered once per conversation per day; never while a reply is on its way (the parent decides).
 */
export function ChatCommitmentOffer({
  accountId,
  conversationId,
  onCompose,
}: Readonly<{
  accountId: string
  conversationId: string
  /** CONNECT_PERSON: the composer gets Mầm's draft starter. */
  onCompose: () => void
}>) {
  const key = mamDailyKey(
    'chat-commit',
    accountId,
    `${conversationId}:${localToday()}`,
  )
  const [phase, setPhase] = useState<Phase>(() =>
    readMamDaily(key) === null ? { step: 'chip' } : { step: 'gone' },
  )
  // Shown once: remembered the moment it first appears, not when it is used.
  useEffect(() => {
    if (readMamDaily(key) === null) writeMamDaily(key, '1')
  }, [key])

  if (phase.step === 'gone') return null
  return (
    <View style={choice.block} testID="chat-commitment-offer">
      {phase.step === 'chip' ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Hẹn Mầm 1 việc nhỏ"
          onPress={() => setPhase({ step: 'picker' })}
          style={choice.secondary}
          testID="chat-commitment-chip"
        >
          <Text style={choice.secondaryText}>Hẹn Mầm 1 việc nhỏ</Text>
        </PressableScale>
      ) : null}
      {phase.step === 'picker' ? (
        <CommitmentPicker
          accountId={accountId}
          source="CHAT"
          onCreated={(created, when) =>
            setPhase({ step: 'done', kind: created.kind, when })
          }
          onCancel={() => setPhase({ step: 'gone' })}
        />
      ) : null}
      {phase.step === 'done' ? (
        <View style={choice.goalLine}>
          <Text accessibilityLiveRegion="polite" style={choice.line}>
            {commitmentSavedLine(phase.kind, phase.when)}
          </Text>
          {phase.kind === 'CONNECT_PERSON' ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Soạn tin cùng Mầm"
              onPress={() => {
                setPhase({ step: 'gone' })
                onCompose()
              }}
              style={choice.secondary}
              testID="chat-commitment-compose"
            >
              <Text style={choice.secondaryText}>Soạn tin cùng Mầm</Text>
            </PressableScale>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}
