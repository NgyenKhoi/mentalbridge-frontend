// Ported from mentalbridge/features/mam/MamGuideBubble.tsx; keep in sync.
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import type { AxiosInstance } from 'axios'
import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import { AccessibilityInfo, StyleSheet, View } from 'react-native'
import { Text } from '@/components/Text'

import { PressableScale } from '@/components/PressableScale'
import { colors, radii } from '@/theme/tokens'

import {
  guideHoldMs,
  guideHref,
  type MamBubbleSpec,
  type MamGuideAction,
} from './core/mam-guide'
import type { AiConsent } from './mam-consent'
import { MamBubble, type MamBubbleAction } from './MamBubble'
import { MamGuideConsent } from './MamGuideConsent'
import { openMamHref } from './mam-href'

/** A screen reader reads at its own pace: a story then waits for "Tiếp" instead of moving on by itself. */
function useScreenReader() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    let live = true
    void AccessibilityInfo.isScreenReaderEnabled().then((value) => {
      if (live) setOn(value)
    })
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn)
    return () => {
      live = false
      sub.remove()
    }
  }, [])
  return on
}

/**
 * One bubble of the Mầm guide, on the dock. A story holds 4–9 s by its length and moves on by itself, or on "Tiếp";
 * an ask waits for the user. The close button counts as "Để sau đi". No key or back gesture closes the guide: only
 * the close button does (owner 2026-11-26). `children` is the assist body of an assist offer.
 */
export function MamGuideBubble({
  spec,
  step,
  context,
  progress,
  client,
  onNext,
  onAct,
  onConsented,
  onClose,
  bubbleRef,
  bottom,
  left,
  width,
  testID = 'mam-guide',
  assist,
}: Readonly<{
  spec: MamBubbleSpec
  /** Changes with every bubble, so the text swaps in place. */
  step: number
  context: boolean
  progress: Readonly<{ at: number; total: number }>
  client: AxiosInstance
  onNext: () => void
  onAct: (action: MamGuideAction) => void
  onConsented: (result: AiConsent | 'later') => void
  onClose: () => void
  bubbleRef?: RefObject<View | null> | undefined
  bottom: number
  left: number
  width: number
  testID?: string
  /** What sits under an assist question. */
  assist?: ReactNode
}>) {
  const reader = useScreenReader()
  const story = spec.kind === 'story'
  const text = story
    ? context && spec.withContext
      ? spec.withContext
      : spec.text
    : spec.kind === 'ask' || spec.kind === 'assist'
      ? spec.text
      : ''
  const actions: MamBubbleAction[] =
    spec.kind === 'ask'
      ? spec.actions.map((action) => ({
          label: action.label,
          primary: action.tone === 'primary',
          onPress: () => {
            // Navigating actions open their page; the answer is recorded either way.
            onAct(action)
            const href = action.href ?? guideHref(action.go)
            if (href) openMamHref(href)
          },
        }))
      : []

  return (
    <MamBubble
      key={spec.kind}
      testID={testID}
      text={text}
      actions={actions}
      closeLabel="Đóng, để sau"
      holdMs={story && !reader ? guideHoldMs(text) : null}
      closeOnAction={false}
      onClose={story ? onNext : onClose}
      onCloseButton={onClose}
      bubbleRef={bubbleRef}
      bottom={bottom}
      left={left}
      width={width}
    >
      {spec.kind === 'consent' ? (
        <MamGuideConsent client={client} onDone={onConsented} />
      ) : null}
      {spec.kind === 'assist' ? assist : null}
      {story && progress.total > 1 ? (
        <View key={step} style={styles.foot}>
          <View style={styles.dots} accessibilityElementsHidden>
            {Array.from({ length: progress.total }, (_, at) => (
              <View
                key={at}
                style={[styles.dot, at <= progress.at && styles.dotOn]}
              />
            ))}
          </View>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Tiếp, câu ${progress.at + 1} trên ${progress.total}`}
            onPress={onNext}
            style={styles.next}
            testID={`${testID}-next`}
          >
            <Text style={styles.nextText}>Tiếp</Text>
            <MaterialCommunityIcons
              name="chevron-right"
              size={18}
              color={colors.tealDeep}
            />
          </PressableScale>
        </View>
      ) : null}
    </MamBubble>
  )
}

const styles = StyleSheet.create({
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dots: { flexDirection: 'row', gap: 6 },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.tealPale,
  },
  dotOn: { backgroundColor: colors.tealDeep },
  next: {
    minHeight: 44,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
  },
  nextText: { color: colors.tealDeep, fontWeight: '700', fontSize: 14 },
})
