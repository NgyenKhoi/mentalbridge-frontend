import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'

/** The system reduce-motion setting, live (the house `useReducedMotion` only reads it once). */
export function useReactiveReducedMotion() {
  const [system, setSystem] = useState(false)
  const initial = useReducedMotion()
  useEffect(() => {
    let active = true
    const apply = (value: boolean) => {
      if (active) setSystem(value)
    }
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      apply,
    )
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(apply)
      .catch(() => undefined)
    return () => {
      active = false
      subscription.remove()
    }
  }, [])
  return initial || system
}
