// Ported from mentalbridge/features/mam/assist/AssistBody.tsx; keep in sync.
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useEffect, useRef } from 'react'
import {
  AccessibilityInfo,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { Text } from '@/components/Text'
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'

import { PressableScale } from '@/components/PressableScale'
import { revealEntering, useMotionProps } from '@/components/motion'
import { colors, radii } from '@/theme/tokens'

import { useReactiveReducedMotion } from '../use-reduced-motion'
import { openMamHref } from '../mam-href'
import type { AssistButton, MamAssistBody } from '../mam-assist'

type Focusable = View | Text

const DAY_NAMES = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const

/** Every day from `min` to `max` (both `YYYY-MM-DD`), as a value and a short label. */
function daysBetween(min: string, max: string) {
  const out: { value: string; label: string }[] = []
  const [year, month, day] = min.split('-').map(Number) as [
    number,
    number,
    number,
  ]
  for (let at = 0; at < 60; at += 1) {
    const date = new Date(Date.UTC(year, month - 1, day + at))
    const value = date.toISOString().slice(0, 10)
    if (value > max) break
    out.push({
      value,
      label: `${DAY_NAMES[date.getUTCDay()]} ${value.slice(8, 10)}/${value.slice(5, 7)}`,
    })
  }
  return out
}

function Action({
  button,
  focusRef,
}: Readonly<{
  button: AssistButton
  focusRef?: ((node: Focusable | null) => void) | undefined
}>) {
  const tone = button.tone
  const href = button.href
  // Busy or not yet allowed: stays focusable (focus must not fall to the page), does nothing.
  const off = button.disabled === true
  return (
    <PressableScale
      ref={focusRef}
      accessibilityRole={href ? 'link' : 'button'}
      accessibilityLabel={button.label}
      accessibilityState={{ disabled: off }}
      onPress={() => {
        if (off) return
        if (href) openMamHref(href)
        else button.onClick?.()
      }}
      style={[
        styles.action,
        tone === 'primary' && styles.main,
        tone === 'secondary' && styles.outline,
        off && styles.off,
      ]}
    >
      <Text
        style={[
          styles.actionText,
          tone === 'primary' && styles.mainText,
          tone === 'later' && styles.laterText,
        ]}
      >
        {button.label}
      </Text>
    </PressableScale>
  )
}

function Actions({
  buttons,
  focusFirst,
  firstRef,
}: Readonly<{
  buttons: readonly AssistButton[]
  focusFirst: boolean
  firstRef: (node: Focusable | null) => void
}>) {
  return (
    <View style={styles.actions}>
      {buttons.map((button, index) => (
        <Action
          key={button.label}
          button={button}
          focusRef={focusFirst && index === 0 ? firstRef : undefined}
        />
      ))}
    </View>
  )
}

function Stars({
  label,
  value,
  busy,
  onChange,
  firstRef,
}: Readonly<{
  label: string
  value: number
  busy: boolean
  onChange: (value: number) => void
  firstRef: (node: Focusable | null) => void
}>) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={styles.stars}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <PressableScale
          key={star}
          ref={star === (value || 1) ? firstRef : undefined}
          accessibilityRole="radio"
          accessibilityLabel={`${star} sao`}
          accessibilityState={{ checked: value === star, disabled: busy }}
          onPress={() => !busy && onChange(star)}
          style={[styles.star, busy && styles.off]}
        >
          <MaterialCommunityIcons
            name={star <= value ? 'star' : 'star-outline'}
            size={26}
            color={star <= value ? colors.tealDeep : colors.inkSoft}
          />
        </PressableScale>
      ))}
    </View>
  )
}

function Skeleton() {
  const opacity = useSharedValue(0.45)
  useEffect(() => {
    opacity.set(withRepeat(withTiming(1, { duration: 1100 }), -1, true))
    return () => cancelAnimation(opacity)
  }, [opacity])
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }))
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.skeleton}
      testID="assist-skeleton"
    >
      {[0, 1, 2].map((bar) => (
        <Animated.View key={bar} style={[styles.bar, pulse]} />
      ))}
    </View>
  )
}

/**
 * Typed body of a Mầm assist bubble (mam-assist.ts): chips, up to three slot rows, a confirm card, a star
 * radiogroup, a suggested item. After the first step (`takeFocus`) the screen reader moves to its first control, so
 * the user stays inside the bubble. Under reduced motion the loading skeleton is text only.
 */
export function AssistBody({
  body,
  reduced = false,
  takeFocus = false,
}: Readonly<{
  body: MamAssistBody
  /** The user's own "Chuyển động" switch is off (the system setting is read here). */
  reduced?: boolean
  /** A step after the first: the control that moved on is gone, so focus goes to this step's first control. */
  takeFocus?: boolean
}>) {
  const system = useReactiveReducedMotion()
  const still = reduced || system
  const motion = useMotionProps(still ? {} : { entering: revealEntering })
  const first = useRef<Focusable | null>(null)
  const firstRef = (node: Focusable | null) => {
    first.current = node
  }
  useEffect(() => {
    if (takeFocus && first.current)
      AccessibilityInfo.sendAccessibilityEvent?.(first.current, 'focus')
  }, [takeFocus])

  const status =
    body.kind === 'loading' || body.kind === 'slots' || body.kind === 'note'
      ? body.status
      : body.kind === 'confirm'
        ? (body.error ?? body.warning ?? '')
        : body.kind === 'stars'
          ? (body.error ?? '')
          : ''
  // Heard on arrival (TalkBack reads the live region; VoiceOver needs the announcement).
  useEffect(() => {
    if (status && Platform.OS === 'ios')
      AccessibilityInfo.announceForAccessibility(status)
  }, [status])

  return (
    <Animated.View
      key={body.kind}
      {...motion}
      accessibilityState={{ busy: body.kind === 'loading' }}
      style={styles.body}
      testID="assist-body"
    >
      <Text
        ref={body.kind === 'loading' ? firstRef : undefined}
        accessibilityLiveRegion="polite"
        style={styles.status}
      >
        {status}
      </Text>
      {body.kind === 'choices' ? (
        <>
          {body.chips.length > 0 ? (
            <View style={styles.chips}>
              {body.chips.map((chip, index) => (
                <PressableScale
                  key={chip.label}
                  ref={index === 0 ? firstRef : undefined}
                  accessibilityRole="button"
                  accessibilityLabel={chip.label}
                  onPress={chip.onClick}
                  style={styles.chip}
                >
                  <Text style={styles.chipText}>{chip.label}</Text>
                </PressableScale>
              ))}
            </View>
          ) : null}
          {body.date ? (
            <View style={styles.dateField}>
              <Text style={styles.dateLabel}>{body.date.label}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.days}
              >
                {daysBetween(body.date.min, body.date.max).map((day) => (
                  <PressableScale
                    key={day.value}
                    accessibilityRole="button"
                    accessibilityLabel={`${body.date?.label} ${day.label}`}
                    onPress={() => body.date?.onPick(day.value)}
                    style={styles.chip}
                  >
                    <Text style={styles.chipText}>{day.label}</Text>
                  </PressableScale>
                ))}
              </ScrollView>
            </View>
          ) : null}
          <Actions
            buttons={body.buttons}
            focusFirst={body.chips.length === 0}
            firstRef={firstRef}
          />
        </>
      ) : body.kind === 'loading' ? (
        still ? null : (
          <Skeleton />
        )
      ) : body.kind === 'slots' ? (
        <>
          <View style={styles.slots}>
            {body.rows.slice(0, 3).map((row, index) => (
              <PressableScale
                key={row.id}
                ref={index === 0 ? firstRef : undefined}
                accessibilityRole="button"
                accessibilityLabel={`${row.title}, ${row.time}, ${row.modality === 'IN_APP_VIDEO' ? 'Video' : 'Chat'}`}
                onPress={row.onPick}
                scaleTo={0.98}
                style={styles.slot}
              >
                <View style={styles.slotText}>
                  <Text style={styles.slotName}>{row.title}</Text>
                  <Text style={styles.slotTime}>{row.time}</Text>
                </View>
                <MaterialCommunityIcons
                  name={
                    row.modality === 'IN_APP_VIDEO'
                      ? 'video-outline'
                      : 'message-text-outline'
                  }
                  size={20}
                  color={colors.tealDeep}
                />
              </PressableScale>
            ))}
          </View>
          <Actions
            buttons={body.buttons}
            focusFirst={false}
            firstRef={firstRef}
          />
        </>
      ) : body.kind === 'confirm' ? (
        <>
          {body.rows.length > 0 ? (
            <View style={styles.card}>
              {body.rows.map((row) => (
                <View
                  key={row.term}
                  accessible
                  accessibilityLabel={`${row.term}: ${row.detail}`}
                  style={styles.cardRow}
                >
                  <Text style={styles.term}>{row.term}</Text>
                  <Text style={styles.detail}>{row.detail}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {body.warning ? (
            <Text style={styles.warn}>{body.warning}</Text>
          ) : null}
          {body.error ? (
            <Text accessibilityLiveRegion="polite" style={styles.fail}>
              {body.error}
            </Text>
          ) : null}
          <Actions buttons={body.buttons} focusFirst firstRef={firstRef} />
        </>
      ) : body.kind === 'stars' ? (
        <>
          <Stars
            label={body.label}
            value={body.value}
            busy={Boolean(body.busy)}
            onChange={body.onChange}
            firstRef={firstRef}
          />
          {body.error ? (
            <Text accessibilityLiveRegion="polite" style={styles.fail}>
              {body.error}
            </Text>
          ) : null}
          <Actions
            buttons={body.buttons}
            focusFirst={false}
            firstRef={firstRef}
          />
        </>
      ) : (
        <>
          {body.title ? (
            <View style={styles.suggest}>
              <Text style={styles.suggestTitle}>{body.title}</Text>
              {body.detail ? (
                <Text style={styles.suggestDetail}>{body.detail}</Text>
              ) : null}
            </View>
          ) : null}
          <Actions buttons={body.buttons} focusFirst firstRef={firstRef} />
        </>
      )}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  body: { gap: 10 },
  // Read out when it appears; the line above the body is what the eye reads.
  status: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipText: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  dateField: { gap: 6 },
  dateLabel: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  days: { gap: 8, paddingRight: 8 },
  slots: { gap: 8 },
  slot: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  slotText: { flex: 1, gap: 2 },
  slotName: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  slotTime: { color: colors.inkSoft, fontSize: 14 },
  card: {
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceSoft,
  },
  cardRow: { flexDirection: 'row', gap: 8 },
  term: { width: '36%', minWidth: 84, color: colors.inkSoft, fontSize: 14 },
  detail: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: '600' },
  suggest: {
    gap: 2,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceSoft,
  },
  suggestTitle: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  suggestDetail: { color: colors.inkSoft, fontSize: 14 },
  warn: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  fail: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  stars: { flexDirection: 'row', gap: 4 },
  star: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skeleton: { gap: 8 },
  bar: {
    height: 44,
    borderRadius: radii.control,
    backgroundColor: colors.surfaceSoft,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  main: { backgroundColor: colors.tealDeep },
  outline: { borderWidth: 1, borderColor: colors.tealDeep },
  actionText: { color: colors.tealDeep, fontWeight: '600', fontSize: 14 },
  mainText: { color: colors.white, fontWeight: '700' },
  laterText: { color: colors.inkSoft },
  // Busy or not yet allowed: still focusable and read out, but flat.
  off: { opacity: 0.6 },
})
