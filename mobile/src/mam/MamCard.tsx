// Mầm's way into a card (web `MamCardButton`, long-press path): holding a card asks the dock to explain it, and she
// climbs to it. The card keeps its own taps; a screen reader reaches the same explanation through the dock's
// "Hỏi Mầm" sheet. The card's own pressables summon her on a long-press too (`MamCardSummon`).
import { useCallback, type ReactNode } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'

import { resolveMamTarget, type MamTargetDescriptor } from './core/mam-targets'
import { MAM_LONG_PRESS_MS, MamCardSummon } from './mam-card-summon'
import { Pressable } from './Pressable'
import { requestMamSummon } from './mam-summon-request'
import { useMamTarget, type MamResolver } from './use-mam-target'

/** `target` null (a safety state) leaves the card as a plain view with no summon. */
export function MamCard({
  target: descriptor,
  resolver,
  style,
  children,
  testID,
}: Readonly<{
  target: MamTargetDescriptor | null
  resolver?: MamResolver
  style?: StyleProp<ViewStyle>
  children: ReactNode
  testID?: string
}>) {
  const ref = useMamTarget(descriptor, resolver)
  const kind = descriptor?.kind ?? null
  const context = JSON.stringify(descriptor?.context ?? {})
  const summon = useCallback(() => {
    const target = kind
      ? resolveMamTarget({ kind, context: JSON.parse(context) })
      : null
    if (target) requestMamSummon({ target, ref, intent: 'EXPLAIN' })
  }, [kind, context, ref])
  const summonable = kind !== null && resolveMamTarget(descriptor) !== null
  return (
    <MamCardSummon.Provider value={summonable ? summon : null}>
      <Pressable
        ref={ref}
        accessible={false}
        collapsable={false}
        delayLongPress={MAM_LONG_PRESS_MS}
        onLongPress={summonable ? summon : undefined}
        style={style}
        testID={testID}
      >
        {children}
      </Pressable>
    </MamCardSummon.Provider>
  )
}
