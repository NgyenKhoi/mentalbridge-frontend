import LottieView from 'lottie-react-native'
import { useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { FadeOut } from 'react-native-reanimated'

import { PARTY_CONFETTI } from './core/mam-party'

const confetti = require('../../assets/mam/mam-confetti.json')

/**
 * The confetti of Mầm's party (owner's Confetti.lottie, copied from the web `public/mam/mam-confetti.json`): one
 * full-screen player per `PARTY_CONFETTI` burst, started on the scene's clock (`startedAt`, a `performance.now()`),
 * alternately mirrored. The page stays bright under it. Decorative: no touches, hidden from assistive technology.
 */
export function MamConfetti({ startedAt }: Readonly<{ startedAt: number }>) {
  const players = useRef<(LottieView | null)[]>([])
  useEffect(() => {
    const timers = PARTY_CONFETTI.map((burst, index) =>
      setTimeout(
        () => players.current[index]?.play(),
        Math.max(0, burst.at - (performance.now() - startedAt)),
      ),
    )
    return () => timers.forEach(clearTimeout)
  }, [startedAt])

  return (
    <Animated.View
      exiting={FadeOut.duration(300)}
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
      testID="mam-confetti"
    >
      {PARTY_CONFETTI.map((burst, index) => (
        <View
          key={burst.at}
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, burst.flip && styles.flip]}
        >
          <LottieView
            ref={(player) => {
              players.current[index] = player
            }}
            source={confetti}
            autoPlay={false}
            loop={false}
            resizeMode="cover"
            style={StyleSheet.absoluteFill}
          />
        </View>
      ))}
    </Animated.View>
  )
}

const styles = StyleSheet.create({ flip: { transform: [{ scaleX: -1 }] } })
