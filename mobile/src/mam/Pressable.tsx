// The house `Pressable`: the react-native one, plus the page-action registration Mầm yields to (`mam-yield`). Every
// feature imports it instead of the react-native export, so a row, card or link under her is seen without each screen
// knowing about her. Only a pressable that does something registers (a handler, not disabled): a dead backdrop or a
// plain wrapper is not a control she must avoid.
import { useCallback, useContext, useRef, type Ref } from 'react'
import {
  Pressable as NativePressable,
  type PressableProps,
  type View,
} from 'react-native'

import { MAM_LONG_PRESS_MS, MamCardSummon } from './mam-card-summon'
import { useMamPageAction } from './mam-yield'

export function Pressable({
  ref,
  ...props
}: PressableProps & { ref?: Ref<View> | undefined }) {
  const own = useRef<View | null>(null)
  const acts =
    props.disabled !== true &&
    props.accessible !== false &&
    Boolean(props.onPress ?? props.onLongPress ?? props.onPressIn)
  useMamPageAction(own, acts)
  // One stable callback: a new one each render makes React detach and reattach the ref on every commit.
  const setRef = useCallback(
    (node: View | null) => {
      own.current = node
      if (typeof ref === 'function') return ref(node)
      if (ref) ref.current = node
      return undefined
    },
    [ref],
  )
  // Inside a Mầm card, a tap control with no long-press of its own summons her on a long-press.
  const cardSummon = useContext(MamCardSummon)
  const summons =
    cardSummon !== null && !props.onLongPress && Boolean(props.onPress)
  return (
    <NativePressable
      {...props}
      {...(summons
        ? { onLongPress: cardSummon, delayLongPress: MAM_LONG_PRESS_MS }
        : {})}
      ref={setRef}
    />
  )
}
