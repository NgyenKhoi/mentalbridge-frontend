import { useCallback, useContext, useRef, type Ref } from 'react'
import {
  Pressable,
  type PressableProps,
  type StyleProp,
  type View,
  type ViewStyle,
} from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import { MAM_LONG_PRESS_MS, MamCardSummon } from '@/mam/mam-card-summon'
import { useMamPageAction } from '@/mam/mam-yield'

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

export function PressableScale({
  ref: forwarded,
  scaleTo = 0.96,
  style,
  onPressIn,
  onPressOut,
  ...props
}: Readonly<
  Omit<PressableProps, 'style'> & {
    scaleTo?: number
    style?: StyleProp<ViewStyle>
    /** For a caller that moves screen-reader focus to this control. */
    ref?: Ref<View> | undefined
  }
>) {
  const reduceMotion = useReducedMotion()
  // Mầm yields to the house button when she is over it.
  const ref = useRef<View>(null)
  useMamPageAction(ref)
  const setRef = useCallback(
    (node: View | null) => {
      ref.current = node
      if (typeof forwarded === 'function') return forwarded(node)
      if (forwarded) forwarded.current = node
      return undefined
    },
    [forwarded],
  )
  // Inside a Mầm card, a tap control with no long-press of its own summons her on a long-press.
  const cardSummon = useContext(MamCardSummon)
  const summons =
    cardSummon !== null && !props.onLongPress && Boolean(props.onPress)
  const scale = useSharedValue(1)
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }))
  const to = (value: number) => {
    if (!reduceMotion) scale.set(withTiming(value, { duration: 120 }))
  }
  return (
    <AnimatedPressable
      {...props}
      {...(summons
        ? { onLongPress: cardSummon, delayLongPress: MAM_LONG_PRESS_MS }
        : {})}
      ref={setRef}
      style={[style, animated]}
      onPressIn={(event) => {
        to(scaleTo)
        onPressIn?.(event)
      }}
      onPressOut={(event) => {
        to(1)
        onPressOut?.(event)
      }}
    />
  )
}
