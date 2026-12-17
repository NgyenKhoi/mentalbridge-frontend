import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'

import { ApiError } from '@/api/api-error'
import { PressableScale } from '@/components/PressableScale'
import { PrimaryButton } from '@/components/PrimaryButton'
import { Screen } from '@/components/Screen'
import { Text } from '@/components/Text'
import { useSession } from '@/auth/session-context'
import { MamCharacter } from '@/mam/MamCharacter'
import { mamToday } from '@/mam/core/mam-time'
import { useOwnerClient } from '@/parity/use-owner-client'
import { colors, radii, spacing } from '@/theme/tokens'

import {
  createStressSession,
  finishStressSession,
  loadStressState,
  startStressChapter,
  type StressState,
} from './stress-api'

const DAYS = 7
const levels = Array.from({ length: 11 }, (_, level) => level)

function messageFor(error: unknown) {
  if (error instanceof ApiError && error.status === 401)
    return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục.'
  return 'Chưa thể tải chặng lúc này. Dữ liệu đã lưu không bị thay đổi.'
}

function dayNumber(startedOn: string, localDate: string) {
  const start = Date.parse(`${startedOn}T00:00:00Z`)
  const current = Date.parse(`${localDate}T00:00:00Z`)
  return Math.max(
    1,
    Math.min(DAYS, Math.floor((current - start) / 86_400_000) + 1),
  )
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(`${value}T00:00:00Z`))
}

function LevelPicker({
  label,
  value,
  onChange,
}: Readonly<{
  label: string
  value: number | null
  onChange: (value: number) => void
}>) {
  return (
    <View style={styles.picker} accessibilityLabel={label}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.levels}>
        {levels.map((level) => (
          <PressableScale
            key={level}
            accessibilityRole="button"
            accessibilityState={{ selected: value === level }}
            onPress={() => onChange(level)}
            scaleTo={0.94}
            style={[styles.level, value === level && styles.levelOn]}
          >
            <Text
              style={[styles.levelText, value === level && styles.levelTextOn]}
            >
              {level}
            </Text>
          </PressableScale>
        ))}
      </View>
      <View style={styles.scaleLegend}>
        <Text style={styles.muted}>Nhẹ</Text>
        <Text style={styles.muted}>Rất căng</Text>
      </View>
    </View>
  )
}

export default function StressChapterScreen() {
  const { session } = useSession()
  const client = useOwnerClient()
  const [data, setData] = useState<StressState | null>(null)
  const [loading, setLoading] = useState(true)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [before, setBefore] = useState<number | null>(null)
  const [activeSession, setActiveSession] = useState<string | null>(null)
  const [after, setAfter] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await loadStressState(client))
    } catch (cause) {
      setError(messageFor(cause))
    } finally {
      setLoading(false)
    }
  }, [client])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (session?.subject) void load()
      else setLoading(false)
    }, 0)
    return () => clearTimeout(timer)
  }, [load, session?.subject])

  const today = mamToday()
  const finished = useMemo(
    () =>
      data?.sessions.filter((item) => item.after !== null).slice(-DAYS) ?? [],
    [data?.sessions],
  )
  const chapter = data?.chapter
  const currentDay = chapter ? dayNumber(chapter.startedOn, today) : 0
  const complete =
    finished.length >= DAYS ||
    Boolean(chapter && currentDay >= DAYS && finished.length >= DAYS)
  const submitStart = async () => {
    if (before === null || working) return
    setWorking(true)
    setError(null)
    try {
      const created = await createStressSession(client, {
        localDate: today,
        before,
        factors: [],
        tool: 'BREATHE',
      })
      setActiveSession(created.id)
    } catch (cause) {
      setError(messageFor(cause))
    } finally {
      setWorking(false)
    }
  }
  const submitFinish = async () => {
    if (!activeSession || after === null || working) return
    setWorking(true)
    setError(null)
    try {
      await finishStressSession(client, activeSession, { after })
      setActiveSession(null)
      setBefore(null)
      setAfter(null)
      await load()
    } catch (cause) {
      setError(messageFor(cause))
    } finally {
      setWorking(false)
    }
  }

  if (!session?.subject)
    return (
      <Screen>
        <Text style={styles.title}>Gỡ stress 7 ngày</Text>
        <Text style={styles.body}>Bạn cần đăng nhập để bắt đầu chặng.</Text>
      </Screen>
    )
  if (loading)
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator color={colors.tealDeep} />
          <Text style={styles.body}>Đang tải chặng của bạn…</Text>
        </View>
      </Screen>
    )
  if (error && !data)
    return (
      <Screen>
        <Text style={styles.title}>Gỡ stress 7 ngày</Text>
        <Text style={styles.error}>{error}</Text>
        <PrimaryButton label="Thử lại" onPress={() => void load()} />
      </Screen>
    )
  if (!data) return null

  if (!chapter)
    return (
      <Screen>
        <View style={styles.hero}>
          <MamCharacter size={112} behavior="gentle" />
          <Text accessibilityRole="header" style={styles.title}>
            Đi cùng Mầm 7 ngày?
          </Text>
          <Text style={styles.body}>
            Mỗi ngày gỡ một lần. Hết 7 ngày, bạn có một phiếu cho thấy mình đã
            khác đi ra sao.
          </Text>
          <PrimaryButton
            label="Bắt đầu chặng"
            onPress={async () => {
              setWorking(true)
              setError(null)
              try {
                setData(await startStressChapter(client, today))
              } catch (cause) {
                setError(messageFor(cause))
              } finally {
                setWorking(false)
              }
            }}
            disabled={working}
          />
          {error && <Text style={styles.error}>{error}</Text>}
        </View>
      </Screen>
    )

  return (
    <Screen>
      <Text style={styles.eyebrow}>CHẶNG GỠ STRESS</Text>
      <Text accessibilityRole="header" style={styles.title}>
        {complete ? 'Bạn đã đi hết 7 ngày' : `Ngày ${currentDay}/7`}
      </Text>
      <Text style={styles.body}>
        {complete
          ? 'Đây là phiếu nhìn lại những lần bạn đã tự làm nhẹ nhịp căng thẳng.'
          : 'Mỗi ngày một lần dừng lại, nhận biết và thử một cách dịu hơn.'}
      </Text>
      <View
        accessibilityLabel="Tiến trình chặng 7 ngày"
        style={styles.timeline}
      >
        {Array.from({ length: DAYS }, (_, index) => {
          const done = finished[index]
          const current = !complete && index + 1 === currentDay
          return (
            <View key={index} style={styles.dayRow}>
              <View
                style={[
                  styles.dot,
                  done && styles.dotDone,
                  current && styles.dotCurrent,
                ]}
              />
              <View style={styles.dayCopy}>
                <Text style={styles.dayTitle}>
                  Ngày {index + 1}
                  {done ? ' · Đã hoàn thành' : current ? ' · Hôm nay' : ''}
                </Text>
                <Text style={styles.muted}>
                  {done
                    ? `${dateLabel(done.localDate)} · ${done.before} → ${done.after}`
                    : current
                      ? 'Một lần ghi nhận ngắn cùng Mầm'
                      : 'Sắp tới'}
                </Text>
              </View>
            </View>
          )
        })}
      </View>
      {!complete && !activeSession && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            Hôm nay bạn đang căng đến mức nào?
          </Text>
          <LevelPicker
            label="Mức căng thẳng trước khi bắt đầu"
            value={before}
            onChange={setBefore}
          />
          <PrimaryButton
            label="Bắt đầu 2 phút"
            disabled={before === null || working}
            onPress={() => void submitStart()}
          />
        </View>
      )}
      {!complete && activeSession && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Sau khi dừng lại một chút</Text>
          <Text style={styles.body}>
            Không cần đạt điểm nào cả. Chỉ cần ghi nhận điều đang có.
          </Text>
          <LevelPicker
            label="Mức căng thẳng lúc này"
            value={after}
            onChange={setAfter}
          />
          <PrimaryButton
            label="Lưu ngày hôm nay"
            disabled={after === null || working}
            onPress={() => void submitFinish()}
          />
        </View>
      )}
      {complete && (
        <View style={styles.report}>
          <Text style={styles.cardTitle}>Phiếu chặng</Text>
          <Text style={styles.reportScore}>
            {finished[0]?.before ?? '–'} → {finished.at(-1)?.after ?? '–'}
          </Text>
          <Text style={styles.body}>
            Mầm ghi nhận bạn đã dành ra 7 khoảng dừng cho mình. Những ngày nhẹ
            hơn cũng đáng được nhớ.
          </Text>
        </View>
      )}
      {error && <Text style={styles.error}>{error}</Text>}
    </Screen>
  )
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xxxl,
  },
  hero: {
    alignItems: 'center',
    backgroundColor: '#EAF5ED',
    borderRadius: radii.panel,
    gap: spacing.md,
    padding: spacing.xl,
  },
  eyebrow: {
    color: colors.tealDeep,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: { color: colors.ink, fontSize: 28, fontWeight: '800', lineHeight: 35 },
  body: { color: colors.inkSoft, fontSize: 16, lineHeight: 24 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  timeline: {
    borderLeftColor: '#B6D6CB',
    borderLeftWidth: 3,
    gap: spacing.lg,
    marginVertical: spacing.xl,
    paddingLeft: spacing.lg,
  },
  dayRow: { flexDirection: 'row', gap: spacing.md, minHeight: 42 },
  dot: {
    backgroundColor: '#E4EAE5',
    borderColor: '#B7CFC6',
    borderRadius: 12,
    borderWidth: 2,
    height: 22,
    marginLeft: -28,
    width: 22,
  },
  dotDone: { backgroundColor: colors.teal, borderColor: colors.teal },
  dotCurrent: { backgroundColor: '#FFF2D9', borderColor: '#D89E38' },
  dayCopy: { flex: 1, gap: spacing.xs },
  dayTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  muted: { color: colors.inkSoft, fontSize: 13 },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.panel,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg,
  },
  report: {
    backgroundColor: '#FFF8E8',
    borderColor: '#F0D99B',
    borderRadius: radii.panel,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg,
  },
  cardTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  reportScore: { color: colors.tealDeep, fontSize: 32, fontWeight: '800' },
  picker: { gap: spacing.sm },
  label: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  levels: { flexDirection: 'row', gap: 4, justifyContent: 'space-between' },
  level: {
    alignItems: 'center',
    backgroundColor: '#F0F4EF',
    borderColor: '#D4DED5',
    borderRadius: 18,
    borderWidth: 1,
    height: 34,
    justifyContent: 'center',
    width: 27,
  },
  levelOn: { backgroundColor: colors.teal, borderColor: colors.teal },
  levelText: { color: colors.inkSoft, fontSize: 12, fontWeight: '800' },
  levelTextOn: { color: colors.white },
  scaleLegend: { flexDirection: 'row', justifyContent: 'space-between' },
})
