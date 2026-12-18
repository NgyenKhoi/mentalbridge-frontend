import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'

import { PrimaryButton } from '@/components/PrimaryButton'
import { Screen } from '@/components/Screen'
import { Text, TextInput } from '@/components/Text'
import { Pressable } from '@/mam/Pressable'
import { MamCharacter } from '@/mam/MamCharacter'
import { createCompanionCommitment } from '@/mam/companion-state'
import type {
  CompanionStressFactor,
  CompanionStressSession,
  CompanionStressTool,
} from '@/mam/core/companion-contract'
import { mamToday } from '@/mam/core/mam-time'
import { openMamHref } from '@/mam/mam-href'
import { useSession } from '@/auth/session-context'
import { colors, radii, spacing } from '@/theme/tokens'

import {
  createStressSession,
  finishStressChapter,
  finishStressSession,
  loadStressState,
  startStressChapter,
  type StressState,
} from './stress-api'
import {
  chapterDay,
  chapterSessions,
  MAX_STRESS_FACTORS,
  needsHelp,
  resultCopy,
  sessionDay,
  STRESS_DAYS,
  STRESS_FACTORS,
  todayOpenSession,
  WHO5_ITEMS,
  WHO5_OPTIONS,
  who5Score,
} from './stress-model'

type Step = 'measure' | 'vent' | 'calm' | 'task' | 'after' | 'result'
const LEVELS = Array.from({ length: 11 }, (_, level) => level)
const TASKS = [
  { kind: 'STUDY_WORK_STEP', minutes: 5, label: 'Làm 5 phút việc đang dở' },
  { kind: 'REST', minutes: 10, label: 'Nghỉ 10 phút thật sự' },
  { kind: 'MOVE', minutes: 10, label: 'Đi bộ một vòng' },
  { kind: 'CONNECT_PERSON', minutes: null, label: 'Nhắn cho một người' },
] as const

function Choice({
  label,
  selected,
  onPress,
}: {
  label: string
  selected: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.choice, selected && styles.choiceOn]}
    >
      <Text style={styles.choiceText}>{label}</Text>
    </Pressable>
  )
}

function LevelPicker({
  label,
  value,
  onChange,
}: {
  label: string
  value: number | null
  onChange: (level: number) => void
}) {
  return (
    <View accessibilityLabel={label} style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.levels}>
        {LEVELS.map((level) => (
          <Pressable
            key={level}
            accessibilityRole="radio"
            accessibilityLabel={`Mức ${level} trên 10`}
            accessibilityState={{ checked: value === level }}
            onPress={() => onChange(level)}
            style={[styles.level, value === level && styles.levelOn]}
          >
            <Text
              style={[styles.levelText, value === level && styles.levelTextOn]}
            >
              {level}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.muted}>0 là thả lỏng · 10 là căng hết mức</Text>
    </View>
  )
}

function Who5Picker({
  answers,
  onChange,
  closing = false,
}: {
  answers: (number | null)[]
  onChange: (items: (number | null)[]) => void
  closing?: boolean
}) {
  return (
    <View style={styles.group}>
      <Text style={styles.body}>
        {closing
          ? 'Hãy nghĩ về 7 ngày của chặng vừa qua để đối chiếu với mốc ban đầu.'
          : 'Trước khi bắt đầu, hãy nghĩ về 7 ngày vừa qua. Năm câu này giúp bạn so sánh ở cuối chặng.'}
      </Text>
      {WHO5_ITEMS.map((prompt, index) => (
        <View key={prompt} style={styles.group}>
          <Text style={styles.label}>
            Câu {index + 1}/5 · {prompt}
          </Text>
          <View accessibilityRole="radiogroup" style={styles.options}>
            {WHO5_OPTIONS.map(({ value, label }) => (
              <Choice
                key={value}
                label={label}
                selected={answers[index] === value}
                onPress={() =>
                  onChange(
                    answers.map((answer, at) =>
                      at === index ? value : answer,
                    ),
                  )
                }
              />
            ))}
          </View>
        </View>
      ))}
    </View>
  )
}

export default function StressChapterScreen() {
  const { session } = useSession()
  const accountId = session?.subject
  const today = mamToday()
  const [data, setData] = useState<StressState | null>(null)
  const [loading, setLoading] = useState(true)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [who5, setWho5] = useState<(number | null)[]>(
    WHO5_ITEMS.map(() => null),
  )
  const [who5End, setWho5End] = useState<(number | null)[]>(
    WHO5_ITEMS.map(() => null),
  )
  const [showNewChapter, setShowNewChapter] = useState(false)
  const [step, setStep] = useState<Step>('measure')
  const [before, setBefore] = useState<number | null>(null)
  const [after, setAfter] = useState<number | null>(null)
  const [factors, setFactors] = useState<CompanionStressFactor[]>([])
  const [activeSession, setActiveSession] =
    useState<CompanionStressSession | null>(null)
  const [vent, setVent] = useState('')
  const [tool, setTool] = useState<'BREATHE' | 'STRETCH'>('BREATHE')
  const [running, setRunning] = useState(false)
  const [remaining, setRemaining] = useState(60)
  const [task, setTask] = useState<number | null>(null)
  const [outcome, setOutcome] = useState<{
    before: number
    after: number
  } | null>(null)

  const load = useCallback(async () => {
    if (!accountId) return
    setLoading(true)
    setError(null)
    try {
      const loaded = await loadStressState(accountId, today)
      setData(loaded)
      const unfinished = todayOpenSession(
        loaded.sessions,
        today,
        loaded.chapter?.startedOn ?? null,
      )
      if (unfinished) {
        setActiveSession(unfinished)
        setBefore(unfinished.before)
        setFactors(unfinished.factors)
        setStep('vent')
      } else {
        const latest = chapterSessions(
          loaded.sessions,
          loaded.chapter?.startedOn ?? today,
        )
          .filter((item) => item.localDate === today)
          .at(-1)
        if (latest) {
          setOutcome({ before: latest.before, after: latest.after })
          setStep('result')
        } else setStep('measure')
      }
    } catch {
      setError('Chưa thể tải chặng lúc này. Hãy thử lại.')
    } finally {
      setLoading(false)
    }
  }, [accountId, today])

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0)
    return () => clearTimeout(timer)
  }, [load])

  useEffect(() => {
    if (!running || step !== 'calm') return
    const startedAt = Date.now()
    const timer = setInterval(() => {
      const left = Math.max(0, 60 - Math.floor((Date.now() - startedAt) / 1000))
      setRemaining(left)
      if (left === 0) {
        setRunning(false)
        setStep('task')
      }
    }, 250)
    return () => clearInterval(timer)
  }, [running, step])

  const chapter = data?.chapter ?? data?.reportChapter
  const day = chapter ? chapterDay(chapter.startedOn, today) : 0
  const finished = chapter
    ? chapterSessions(data?.sessions ?? [], chapter.startedOn)
    : []
  const complete = Boolean(
    chapter &&
    (chapter.who5End || finished.length >= STRESS_DAYS || day > STRESS_DAYS),
  )
  const todayFinished = finished.some((item) => item.localDate === today)

  const startChapter = async () => {
    if (!accountId || who5.some((answer) => answer === null) || working) return
    setWorking(true)
    setError(null)
    try {
      setData(await startStressChapter(accountId, today, who5 as number[]))
      setShowNewChapter(false)
      setStep('measure')
    } catch {
      setError('Chưa thể bắt đầu chặng. Hãy thử lại.')
    } finally {
      setWorking(false)
    }
  }

  const startSession = async () => {
    if (!accountId || before === null || working || activeSession) return
    setWorking(true)
    setError(null)
    try {
      const created = await createStressSession(accountId, {
        localDate: today,
        before,
        factors,
      })
      setActiveSession(created)
      setStep('vent')
    } catch {
      setError('Chưa thể lưu mức căng. Hãy thử lại; không tạo phiên thứ hai.')
    } finally {
      setWorking(false)
    }
  }

  const saveTask = async () => {
    if (!accountId || task === null || working) return
    setWorking(true)
    try {
      const chosen = TASKS[task]!
      const saved = await createCompanionCommitment(accountId, {
        kind: chosen.kind,
        minutes: chosen.minutes,
        source: 'SESSION',
        dueOn: today,
      })
      if (!saved || saved === 'COMMITMENT_LIMIT') {
        setError(
          saved === 'COMMITMENT_LIMIT'
            ? 'Bạn đã có 3 lời hẹn. Có thể để sau.'
            : 'Chưa lưu được việc nhỏ. Bạn vẫn có thể tiếp tục.',
        )
        return
      }
      setStep('after')
    } catch {
      setError('Chưa lưu được việc nhỏ. Bạn vẫn có thể tiếp tục.')
    } finally {
      setWorking(false)
    }
  }

  const finishSession = async () => {
    if (!accountId || !activeSession || after === null || working) return
    setWorking(true)
    setError(null)
    try {
      await finishStressSession(accountId, activeSession.id, {
        after,
        tool: tool as NonNullable<CompanionStressTool>,
      })
      setOutcome({ before: activeSession.before, after })
      setActiveSession(null)
      setStep('result')
      try {
        setData(await loadStressState(accountId, today))
      } catch {
        setError(
          'Đã lưu lần gỡ này, nhưng chưa cập nhật được phiếu chặng. Hãy mở lại sau.',
        )
      }
    } catch {
      setError('Chưa thể lưu kết quả. Phiên hôm nay vẫn ở đó để bạn thử lại.')
    } finally {
      setWorking(false)
    }
  }

  const closeChapter = async () => {
    if (
      !accountId ||
      !chapter ||
      who5End.some((answer) => answer === null) ||
      working
    )
      return
    setWorking(true)
    setError(null)
    try {
      setData(
        await finishStressChapter(
          accountId,
          chapter.startedOn,
          who5End as number[],
          today,
        ),
      )
    } catch {
      setError('Chưa lưu được phiếu cuối chặng. Hãy thử lại.')
    } finally {
      setWorking(false)
    }
  }

  if (!accountId)
    return (
      <Screen>
        <Text style={styles.body}>Bạn cần đăng nhập để bắt đầu chặng.</Text>
      </Screen>
    )
  if (loading)
    return (
      <Screen>
        <View style={styles.center}>
          <ActivityIndicator color={colors.tealDeep} />
          <Text>Đang tải chặng…</Text>
        </View>
      </Screen>
    )
  if (!data)
    return (
      <Screen>
        <Text style={styles.error}>{error}</Text>
        <PrimaryButton label="Thử lại" onPress={() => void load()} />
      </Screen>
    )

  if (!chapter || showNewChapter)
    return (
      <Screen>
        <View style={styles.hero}>
          <MamCharacter size={112} behavior="gentle" />
          <Text accessibilityRole="header" style={styles.title}>
            Đi cùng Mầm 7 ngày?
          </Text>
          <Text style={styles.body}>
            Mỗi ngày gỡ một lần. Trước khi bắt đầu, ghi mốc an lạc để cuối chặng
            nhìn lại.
          </Text>
        </View>
        <Who5Picker answers={who5} onChange={setWho5} />
        <PrimaryButton
          label="Bắt đầu chặng"
          disabled={working || who5.some((answer) => answer === null)}
          onPress={() => void startChapter()}
        />
        {error && <Text style={styles.error}>{error}</Text>}
      </Screen>
    )

  return (
    <Screen>
      <Text style={styles.eyebrow}>CHẶNG GỠ STRESS</Text>
      <Text accessibilityRole="header" style={styles.title}>
        {complete ? 'Phiếu nhìn lại chặng' : `Ngày ${day}/7`}
      </Text>
      <Text style={styles.body}>
        Một khoảng dừng nhỏ cùng Mầm, theo nhịp của bạn.
      </Text>
      <View
        accessibilityLabel="Tiến trình chặng 7 ngày"
        style={styles.timeline}
      >
        {Array.from({ length: STRESS_DAYS }, (_, index) => {
          const done = finished.find(
            (item) =>
              sessionDay(chapter.startedOn, item.localDate) === index + 1,
          )
          return (
            <Text key={index} style={styles.timelineDay}>
              Ngày {index + 1}:{' '}
              {done
                ? `${done.before} → ${done.after}`
                : index + 1 === day
                  ? 'Hôm nay'
                  : 'Chưa ghi nhận'}
            </Text>
          )
        })}
      </View>
      {!complete && !todayFinished && step === 'measure' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Giờ bạn đang căng cỡ nào?</Text>
          <LevelPicker
            label="Mức căng trước khi bắt đầu"
            value={before}
            onChange={setBefore}
          />
          <Text style={styles.label}>Vì chuyện gì? (tuỳ chọn, tối đa 3)</Text>
          <View style={styles.options}>
            {STRESS_FACTORS.map(({ value, label }) => (
              <Choice
                key={value}
                label={label}
                selected={factors.includes(value)}
                onPress={() =>
                  setFactors((current) =>
                    current.includes(value)
                      ? current.filter((item) => item !== value)
                      : current.length < MAX_STRESS_FACTORS
                        ? [...current, value]
                        : current,
                  )
                }
              />
            ))}
          </View>
          <PrimaryButton
            label="Tiếp"
            disabled={before === null || working}
            onPress={() => void startSession()}
          />
        </View>
      )}
      {!complete && step === 'vent' && activeSession && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Có gì đang đè, gõ hết ra đây.</Text>
          <TextInput
            accessibilityLabel="Điều đang đè lên bạn"
            multiline
            maxLength={2000}
            value={vent}
            onChangeText={setVent}
            style={styles.vent}
          />
          <Text style={styles.muted}>
            Chỉ ở trên màn này; không gửi hay lưu lời bạn viết.
          </Text>
          <PrimaryButton
            label="Đốt đi"
            disabled={!vent.trim()}
            onPress={() => {
              setVent('')
              setStep('calm')
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Bỏ qua phần trút"
            onPress={() => {
              setVent('')
              setStep('calm')
            }}
          >
            <Text style={styles.link}>Bỏ qua</Text>
          </Pressable>
        </View>
      )}
      {!complete && step === 'calm' && activeSession && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Cho cơ thể chậm lại một phút.</Text>
          {!running ? (
            <>
              <Choice
                label="Thở chậm"
                selected={tool === 'BREATHE'}
                onPress={() => setTool('BREATHE')}
              />
              <Choice
                label="Giãn người"
                selected={tool === 'STRETCH'}
                onPress={() => setTool('STRETCH')}
              />
              <PrimaryButton
                label="Bắt đầu 1 phút"
                onPress={() => {
                  setRemaining(60)
                  setRunning(true)
                }}
              />
            </>
          ) : (
            <>
              <Text accessibilityLiveRegion="polite" style={styles.calmCue}>
                {tool === 'BREATHE'
                  ? 'Hít vào · thở ra thật chậm'
                  : 'Nhún vai, nghiêng đầu, vươn tay thật chậm'}
              </Text>
              <Text style={styles.body}>Còn {remaining} giây</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Xong sớm"
                onPress={() => {
                  setRunning(false)
                  setStep('task')
                }}
              >
                <Text style={styles.link}>Xong sớm</Text>
              </Pressable>
            </>
          )}
        </View>
      )}
      {!complete && step === 'task' && activeSession && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            Còn một việc nhỏ trong tầm tay hôm nay?
          </Text>
          {TASKS.map((item, index) => (
            <Choice
              key={item.kind}
              label={item.label}
              selected={task === index}
              onPress={() => setTask(index)}
            />
          ))}
          <PrimaryButton
            label="Hẹn với Mầm"
            disabled={task === null || working}
            onPress={() => void saveTask()}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Để việc nhỏ sau"
            onPress={() => setStep('after')}
          >
            <Text style={styles.link}>Để sau</Text>
          </Pressable>
        </View>
      )}
      {!complete && step === 'after' && activeSession && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Giờ thì sao?</Text>
          <LevelPicker
            label="Mức căng lúc này"
            value={after}
            onChange={setAfter}
          />
          <PrimaryButton
            label="Lưu ngày hôm nay"
            disabled={after === null || working}
            onPress={() => void finishSession()}
          />
        </View>
      )}
      {outcome && (step === 'result' || todayFinished) && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Đây là lần này của bạn.</Text>
          <Text style={styles.score}>
            {outcome.before} → {outcome.after}
          </Text>
          <Text style={styles.body}>
            {resultCopy(outcome.before, outcome.after).text}
          </Text>
          {resultCopy(outcome.before, outcome.after).action && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Nói với Mầm"
              onPress={() => openMamHref('/ai-companion')}
            >
              <Text style={styles.link}>Nói với Mầm</Text>
            </Pressable>
          )}
          {needsHelp(outcome.before, outcome.after) && (
            <View style={styles.help}>
              <Text style={styles.body}>
                Nếu đang quá sức, có người trực ngay bây giờ.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tôi cần hỗ trợ ngay"
                onPress={() => openMamHref('/safety-directory')}
              >
                <Text style={styles.link}>Tôi cần hỗ trợ ngay</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}
      {complete && !chapter.who5End && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Trước khi xem phiếu cuối chặng</Text>
          <Who5Picker answers={who5End} onChange={setWho5End} closing />
          <PrimaryButton
            label="Xem phiếu chặng"
            disabled={working || who5End.some((answer) => answer === null)}
            onPress={() => void closeChapter()}
          />
        </View>
      )}
      {complete && chapter.who5End && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Phiếu chặng</Text>
          <Text style={styles.score}>
            {finished[0]?.before ?? '–'} → {finished.at(-1)?.after ?? '–'}
          </Text>
          <Text style={styles.body}>
            Bạn đã dành {finished.length} khoảng dừng cho mình trong 7 ngày.
            Những ngày nghỉ cũng là một phần của hành trình.
          </Text>
          {chapter.who5Start && (
            <Text style={styles.body}>
              Mốc an lạc WHO-5: {who5Score(chapter.who5Start)} →{' '}
              {who5Score(chapter.who5End)}
            </Text>
          )}
          <PrimaryButton
            label="Bắt đầu chặng mới"
            onPress={() => {
              setWho5(WHO5_ITEMS.map(() => null))
              setShowNewChapter(true)
            }}
          />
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
    backgroundColor: colors.surfaceSoft,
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
    borderLeftColor: colors.tealPale,
    borderLeftWidth: 3,
    gap: spacing.sm,
    marginVertical: spacing.xl,
    paddingLeft: spacing.lg,
  },
  timelineDay: { color: colors.inkSoft, fontSize: 14, minHeight: 28 },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.panel,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg,
  },
  cardTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  score: { color: colors.tealDeep, fontSize: 32, fontWeight: '800' },
  group: { gap: spacing.sm },
  label: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  muted: { color: colors.inkSoft, fontSize: 13 },
  levels: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  level: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderColor: colors.tealPale,
    borderRadius: radii.control,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    minWidth: 44,
  },
  levelOn: { backgroundColor: colors.teal, borderColor: colors.teal },
  levelText: { color: colors.inkSoft, fontSize: 15, fontWeight: '800' },
  levelTextOn: { color: colors.white },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choice: {
    backgroundColor: colors.background,
    borderColor: colors.tealPale,
    borderRadius: radii.control,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  choiceOn: { backgroundColor: colors.tealPale, borderColor: colors.teal },
  choiceText: { color: colors.ink, fontSize: 14 },
  vent: {
    borderColor: colors.line,
    borderRadius: radii.control,
    borderWidth: 1,
    color: colors.ink,
    minHeight: 120,
    padding: spacing.md,
    textAlignVertical: 'top',
  },
  link: {
    color: colors.tealDeep,
    fontSize: 16,
    fontWeight: '700',
    paddingVertical: spacing.md,
  },
  calmCue: { color: colors.tealDeep, fontSize: 22, lineHeight: 30 },
  help: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.control,
    gap: spacing.sm,
    padding: spacing.md,
  },
})
