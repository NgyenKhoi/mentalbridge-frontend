// Ported from the view half of mentalbridge/features/mam/MamGuideConsent.tsx; keep in sync.
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import type { AxiosInstance } from 'axios'
import { randomUUID } from 'expo-crypto'
import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/Text'

import { PressableScale } from '@/components/PressableScale'
import { colors, radii } from '@/theme/tokens'

import {
  AI_L1,
  AI_L2,
  decideAiLevel,
  readAiConsent,
  readAiNotice,
  type AiConsent,
  type AiNotice,
} from './mam-consent'

function useNotice(client: AxiosInstance, level: 'l1' | 'l2', wanted: boolean) {
  const [notice, setNotice] = useState<AiNotice | null>(null)
  useEffect(() => {
    if (!wanted) return
    let live = true
    void readAiNotice(client, level).then((value) => {
      if (live) setNotice(value)
    })
    return () => {
      live = false
    }
  }, [client, level, wanted])
  return notice
}

function Tick({
  label,
  note,
  notice,
  noticeTitle,
  missing,
  checked,
  disabled,
  onChange,
  testID,
}: Readonly<{
  label: string
  note: string
  notice: AiNotice | null
  noticeTitle: string
  missing: string
  checked: boolean
  disabled: boolean
  onChange: () => void
  testID: string
}>) {
  const [open, setOpen] = useState(false)
  return (
    <View style={styles.tick}>
      <PressableScale
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{ checked, disabled }}
        disabled={disabled}
        onPress={onChange}
        style={styles.tickRow}
        testID={testID}
      >
        <View style={[styles.box, checked && styles.boxOn]}>
          {checked ? (
            <MaterialCommunityIcons name="check" size={16} color="#fff" />
          ) : null}
        </View>
        <Text style={styles.label}>{label}</Text>
      </PressableScale>
      <Text style={styles.note}>{note}</Text>
      {notice ? (
        <View>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={noticeTitle}
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen((value) => !value)}
            style={styles.noticeButton}
          >
            <Text style={styles.noticeLink}>{noticeTitle}</Text>
          </PressableScale>
          {open ? (
            <Text style={styles.noticeText}>{notice.content}</Text>
          ) : null}
        </View>
      ) : (
        <Text style={styles.note}>{missing}</Text>
      )}
    </View>
  )
}

/**
 * The guide's consent bubble (design §11): one bubble, two independent ticks, one button. L1 is needed to use AI at
 * all; L2 lets Mầm read the journal. Only ticked levels are recorded; an unticked L2 writes nothing.
 */
function ConsentForm({
  client,
  l1Granted,
  onDone,
}: Readonly<{
  client: AxiosInstance
  l1Granted: boolean
  onDone: (result: AiConsent | 'later') => void
}>) {
  const [tickL1, setTickL1] = useState(false)
  const [tickL2, setTickL2] = useState(false)
  const [savedL1, setSavedL1] = useState(l1Granted)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const keys = useRef({ l1: randomUUID(), l2: randomUUID() })
  const l1Notice = useNotice(client, 'l1', !l1Granted)
  const l2Notice = useNotice(client, 'l2', true)
  const ready = (savedL1 || (tickL1 && !!l1Notice)) && (!tickL2 || !!l2Notice)

  const agree = async () => {
    if (!ready || saving) return
    setSaving(true)
    setError('')
    let l1 = savedL1
    try {
      if (!l1) {
        await decideAiLevel(client, AI_L1, true, keys.current.l1)
        l1 = true
        setSavedL1(true)
      }
      if (tickL2) await decideAiLevel(client, AI_L2, true, keys.current.l2)
      onDone({ l1, l2: tickL2 })
    } catch {
      setError(
        l1
          ? 'Mầm chưa lưu được ô thứ hai. Bạn thử lại nhé, ô đầu đã được lưu.'
          : 'Mầm chưa lưu được lựa chọn. Bạn thử lại nhé.',
      )
      setSaving(false)
    }
  }

  return (
    <View style={styles.form} testID="mam-consent">
      <Text style={styles.lead}>
        Để Mầm dẫn bạn đi đúng hơn, Mầm cần bạn đồng ý{' '}
        {savedL1 ? 'việc này' : '2 việc này'} nhé.
      </Text>
      {savedL1 ? null : (
        <Tick
          testID="mam-consent-l1"
          label="Cho AI xử lý nội dung bạn vừa viết để trả lời"
          note="Không có cái này thì Mầm không dùng AI được."
          notice={l1Notice}
          noticeTitle="Đọc thông tin xử lý AI"
          missing="Chưa tải được thông tin xử lý AI. Bạn thử lại sau nhé."
          checked={tickL1}
          disabled={saving}
          onChange={() => setTickL1((value) => !value)}
        />
      )}
      <Tick
        testID="mam-consent-l2"
        label="Cho Mầm đọc nhật ký của bạn để dẫn bạn đi đúng hơn"
        note="Nếu bạn không tick, Mầm vẫn dẫn bạn đi, nhưng chỉ nói chung chung, không nhắc lại chuyện trong nhật ký."
        notice={l2Notice}
        noticeTitle="Đọc thông tin AI dùng bối cảnh"
        missing="Chưa tải được thông tin AI dùng bối cảnh. Bạn thử lại sau nhé."
        checked={tickL2}
        disabled={saving}
        onChange={() => setTickL2((value) => !value)}
      />
      {savedL1 || tickL1 ? null : (
        <Text style={styles.hint}>Bạn cần tick ô đầu tiên để dùng AI nhé.</Text>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Đồng ý"
        accessibilityState={{ disabled: !ready || saving, busy: saving }}
        disabled={!ready || saving}
        onPress={() => void agree()}
        style={[styles.agree, (!ready || saving) && styles.agreeOff]}
        testID="mam-consent-agree"
      >
        <Text style={styles.agreeText}>{saving ? 'Đang lưu…' : 'Đồng ý'}</Text>
      </PressableScale>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Để sau đi"
        disabled={saving}
        onPress={() => onDone('later')}
        style={styles.later}
        testID="mam-consent-later"
      >
        <Text style={styles.laterText}>Để sau đi</Text>
      </PressableScale>
      <Text style={styles.note}>
        Mầm chỉ dùng đúng cái bạn tick thôi, không dùng thêm gì đâu.
      </Text>
    </View>
  )
}

/** Reads what is already on first: both levels given means no question, Mầm goes straight on. */
export function MamGuideConsent({
  client,
  onDone,
}: Readonly<{
  client: AxiosInstance
  onDone: (result: AiConsent | 'later') => void
}>) {
  const [l1, setL1] = useState<boolean | null>(null)
  // The host passes a new callback on every render; read it once, when the answer arrives.
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })
  useEffect(() => {
    let live = true
    readAiConsent(client)
      .then((current) => {
        if (!live) return
        if (current.l1 && current.l2) done.current(current)
        else setL1(current.l1)
      })
      .catch(() => live && setL1(false))
    return () => {
      live = false
    }
  }, [client])
  if (l1 === null)
    return (
      <Text accessibilityLiveRegion="polite" style={styles.note}>
        Mầm đang chuẩn bị…
      </Text>
    )
  return (
    <ConsentForm
      client={client}
      l1Granted={l1}
      onDone={(r) => done.current(r)}
    />
  )
}

const styles = StyleSheet.create({
  form: { gap: 10 },
  lead: { color: colors.ink, fontSize: 14, lineHeight: 21 },
  tick: { gap: 4 },
  tickRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.tealDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.tealDeep },
  label: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: '600' },
  note: { color: colors.inkSoft, fontSize: 12, lineHeight: 18 },
  noticeButton: { minHeight: 44, justifyContent: 'center' },
  noticeLink: {
    color: colors.tealDeep,
    fontSize: 13,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  noticeText: { color: colors.ink, fontSize: 12, lineHeight: 18 },
  hint: { color: colors.inkSoft, fontSize: 12 },
  error: { color: colors.danger, fontSize: 13 },
  agree: {
    minHeight: 44,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.tealDeep,
  },
  agreeOff: { opacity: 0.45 },
  agreeText: { color: colors.white, fontWeight: '700', fontSize: 14 },
  later: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  laterText: { color: colors.inkSoft, fontWeight: '600', fontSize: 14 },
})
