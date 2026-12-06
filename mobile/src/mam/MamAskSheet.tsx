import { router, type Href } from 'expo-router'
import { useEffect, useState } from 'react'
import {
  BackHandler,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import Animated, { FadeOut } from 'react-native-reanimated'

import { PressableScale } from '@/components/PressableScale'
import { revealEntering, useMotionProps } from '@/components/motion'
import { colors, radii } from '@/theme/tokens'
import { useDashboardFonts } from '@/theme/useDashboardFonts'

const mam = require('../../assets/mam/mam-idle.png')

const questions = [
  {
    label: 'Mầm giải thích',
    answer:
      'Đây là trang chính của bạn. Bạn có thể ghi lại cảm xúc hôm nay, mở kế hoạch hỗ trợ, hoặc tìm bài đọc và bài tập trong kho tài nguyên.',
    action: 'Xem kho tài nguyên',
    href: '/(user)/resources',
  },
  {
    label: 'Nên bắt đầu từ đâu?',
    answer:
      'Nếu bạn đang theo một kế hoạch, hãy mở mục Hôm nay để xem hoạt động tiếp theo. Bạn có thể làm theo nhịp của mình.',
    action: 'Mở kế hoạch hỗ trợ',
    href: '/(user)/support-plan',
  },
] as const satisfies readonly {
  label: string
  answer: string
  action: string
  href: Href
}[]

type Question = (typeof questions)[number]

/**
 * The tap action of the dock for now (until the guide lands): the "Hỏi Mầm" panel, with the user's controls from the
 * web menu below it ("Mầm tự lên tiếng", "Chuyển động", "Ẩn Mầm"; same copy). Like the web menu it is a popover above
 * the dock, not a modal: the dock stays tappable under it (a second tap closes it, the poke sequence plays), and the
 * host's backdrop closes it on an outside touch.
 */
export function MamAskSheet({
  open,
  onClose,
  muted,
  motionOff,
  osReduced,
  onToggleMuted,
  onToggleMotion,
  onHide,
  note,
  onAskPage,
  bottom,
  left,
  width,
  maxHeight,
}: Readonly<{
  open: boolean
  onClose: () => void
  muted: boolean
  motionOff: boolean
  osReduced: boolean
  onToggleMuted: () => void
  onToggleMotion: () => void
  onHide: () => void
  /** A fresh achievement's sentence, while Mầm is muted or still (it plays nothing then). */
  note?: string | null | undefined
  /** The screen registered a page target: "Hỏi Mầm về trang này" (web menu). */
  onAskPage?: (() => void) | undefined
  bottom: number
  left: number
  width: number
  maxHeight: number
}>) {
  const [selected, setSelected] = useState<Question | null>(null)
  const motion = useMotionProps({
    entering: revealEntering,
    exiting: FadeOut.duration(140),
  })
  const fonts = useDashboardFonts()
  const titleFont = fonts ? styles.serif : null
  const close = () => {
    setSelected(null)
    onClose()
  }
  // The Android back button closes the panel, as it closed the old sheet.
  useEffect(() => {
    if (!open) return
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        setSelected(null)
        onClose()
        return true
      },
    )
    return () => subscription.remove()
  }, [open, onClose])

  if (!open) return null
  return (
    <Animated.View
      {...motion}
      testID="mam-menu"
      onAccessibilityEscape={close}
      style={[styles.sheet, { bottom, left, width, maxHeight }]}
    >
      <View style={styles.sheetBody}>
        <ScrollView
          contentContainerStyle={styles.sheetContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <View style={styles.avatar}>
              <Image source={mam} accessible={false} style={styles.image} />
            </View>
            <View style={styles.copy}>
              <Text
                accessibilityRole="header"
                style={[styles.title, titleFont]}
              >
                Hỏi Mầm
              </Text>
              <Text style={styles.description}>Trang chủ MentalBridge</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng Mầm"
              onPress={close}
              style={styles.close}
            >
              <Text style={styles.arrow} aria-hidden>
                ×
              </Text>
            </Pressable>
          </View>
          <Text style={styles.lead}>
            Nhấn giữ vào một thẻ để hỏi Mầm về thẻ đó.
          </Text>
          {onAskPage ? (
            <PressableScale
              accessibilityRole="button"
              onPress={() => {
                close()
                onAskPage()
              }}
              style={styles.askPage}
              testID="mam-ask-page"
            >
              <Text style={styles.askPageText}>Hỏi Mầm về trang này</Text>
            </PressableScale>
          ) : null}
          {questions.map((question) => (
            <PressableScale
              key={question.label}
              accessibilityRole="button"
              accessibilityState={{ selected: selected === question }}
              onPress={() => setSelected(question)}
              style={[styles.option, selected === question && styles.selected]}
            >
              <Text style={[styles.optionText, styles.copy]}>
                {question.label}
              </Text>
              <Text style={styles.optionText} aria-hidden>
                ›
              </Text>
            </PressableScale>
          ))}
          {selected && (
            <View style={styles.answer}>
              <Text accessibilityLiveRegion="polite" style={styles.answerText}>
                {selected.answer}
              </Text>
              <PressableScale
                accessibilityRole="link"
                onPress={() => {
                  close()
                  router.push(selected.href)
                }}
                style={styles.action}
              >
                <Text style={styles.actionText}>{selected.action} →</Text>
              </PressableScale>
            </View>
          )}

          {note ? (
            <Text accessibilityLiveRegion="polite" style={styles.note}>
              {note}
            </Text>
          ) : null}
          <MamSwitch
            label="Mầm tự lên tiếng"
            hint="Tắt thì Mầm chỉ đáp khi bạn gọi, đến khi bạn đóng ứng dụng."
            checked={!muted}
            onChange={onToggleMuted}
          />
          <MamSwitch
            label="Chuyển động"
            hint={
              osReduced
                ? 'Thiết bị của bạn đang bật giảm chuyển động.'
                : 'Tắt thì Mầm đứng yên.'
            }
            checked={!(motionOff || osReduced)}
            disabled={osReduced}
            onChange={onToggleMotion}
          />
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Ẩn Mầm"
            onPress={() => {
              close()
              onHide()
            }}
            style={styles.hide}
          >
            <Text style={styles.hideText}>Ẩn Mầm</Text>
          </PressableScale>
        </ScrollView>
      </View>
    </Animated.View>
  )
}

/** The whole row is the switch, so the target is full width. A locked switch stays focusable so its hint is read. */
function MamSwitch({
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: Readonly<{
  label: string
  hint: string
  checked: boolean
  disabled?: boolean
  onChange: () => void
}>) {
  return (
    <PressableScale
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked, disabled }}
      onPress={disabled ? undefined : onChange}
      scaleTo={0.985}
      style={styles.row}
    >
      <View style={styles.copy}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowHint}>{hint}</Text>
      </View>
      <View
        accessible={false}
        style={[
          styles.track,
          checked && styles.trackOn,
          disabled && styles.trackDisabled,
        ]}
      >
        <View style={[styles.thumb, checked && styles.thumbOn]} />
      </View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#D8EBDF',
  },
  image: { width: 44, height: 44, resizeMode: 'contain' },
  copy: { flex: 1, minWidth: 0 },
  title: { color: colors.ink, fontSize: 19, fontWeight: '700' },
  serif: { fontFamily: 'DashboardSerif' },
  description: { color: colors.inkSoft, fontSize: 13, lineHeight: 19 },
  arrow: { color: colors.tealDeep, fontSize: 24 },
  sheet: {
    position: 'absolute',
    backgroundColor: '#FAFCF8',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.line,
    shadowColor: '#1B2A22',
    shadowOpacity: 0.18,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  sheetBody: { flexShrink: 1, overflow: 'hidden', borderRadius: 26 },
  sheetContent: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 18,
    gap: 10,
  },
  note: { color: colors.tealDeep, fontSize: 14, lineHeight: 21 },
  lead: { color: colors.inkSoft, fontSize: 13, lineHeight: 19 },
  askPage: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.tealDeep,
  },
  askPageText: { color: colors.white, fontWeight: '700', fontSize: 14 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 6,
  },
  close: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    padding: 12,
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 14,
  },
  selected: { backgroundColor: '#E4F1E8', borderColor: colors.teal },
  optionText: { color: colors.tealDeep, fontWeight: '600', fontSize: 14 },
  answer: {
    gap: 12,
    padding: 13,
    borderRadius: 16,
    backgroundColor: '#EAF3EB',
  },
  answerText: { fontSize: 14, lineHeight: 22, color: colors.ink },
  action: {
    backgroundColor: colors.tealDeep,
    minHeight: 46,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 10,
    borderRadius: 22,
  },
  actionText: { color: colors.white, fontWeight: '700', textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  rowLabel: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  rowHint: { color: colors.inkSoft, fontSize: 13, lineHeight: 19 },
  track: {
    width: 45,
    height: 25,
    borderRadius: 999,
    backgroundColor: 'rgba(27,42,34,0.15)',
    justifyContent: 'center',
  },
  trackOn: { backgroundColor: colors.teal },
  trackDisabled: { opacity: 0.48 },
  thumb: {
    width: 17,
    height: 17,
    borderRadius: 9,
    marginLeft: 4,
    backgroundColor: '#fff',
  },
  thumbOn: { marginLeft: 24 },
  hide: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
    alignSelf: 'flex-start',
  },
  hideText: { color: colors.inkSoft, fontSize: 14, fontWeight: '600' },
})
