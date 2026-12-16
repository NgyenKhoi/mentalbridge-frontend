// Native port of web view/DayDetailDialog.tsx: one day of the map in a bottom sheet, with its neighbours one tap away.
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { router } from 'expo-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'

import { BottomSheet } from '@/community/CommunityBottomSheet'
import { useRevealProps } from '@/components/motion'
import { PressableScale } from '@/components/PressableScale'
import { PrimaryButton } from '@/components/PrimaryButton'
import { Text } from '@/components/Text'
import { emotionPresentation } from '@/emotion/emotion-presentation'
import { MoodIcon } from '@/emotion/MoodIcon'
import { colors, radii, spacing } from '@/theme/tokens'

import type { DayDetails } from './look-back-api'
import {
  activityStateLabel,
  clockOf,
  compareText,
  dayMonth,
  factorsOf,
  fullDate,
  helpfulnessCopy,
  moodLabel,
  timelineOf,
  weekdayOf,
  type DayActivity,
  type MapStation,
} from './look-back-view'

type Tab = 'overview' | 'timeline'
type Loaded = Readonly<{ phase: 'loading' } | ({ phase: 'ready' } & DayDetails)>

const KIND_LABEL = {
  mood: 'Ghi nhận cảm xúc',
  activity: 'Hoạt động hỗ trợ',
  talk: 'Cùng Mầm',
  journal: 'Nhật ký',
} as const

const neighbour = ({ day, dayNumber }: MapStation) =>
  `Ngày ${dayNumber} (${dayMonth(day.localDate)})`

function Skeleton({ widths }: Readonly<{ widths: readonly string[] }>) {
  return (
    <View
      accessibilityLabel="Đang tải chi tiết ngày"
      accessibilityLiveRegion="polite"
      style={styles.skeleton}
    >
      {widths.map((width, index) => (
        <View
          key={index}
          style={[styles.bar, { width: width as `${number}%` }]}
        />
      ))}
    </View>
  )
}

function Section({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {children}
    </View>
  )
}

const ACTIVITY_MARK: Record<
  Exclude<DayActivity['state'], 'COMPLETED'>,
  string
> = {
  SKIPPED: '–',
  MISSED: '○',
  SCHEDULED: '○',
}

export function DayDetailSheet({
  stations,
  index,
  onIndexChange,
  onClose,
  loadDay,
}: Readonly<{
  stations: readonly MapStation[]
  index: number | null
  onIndexChange: (index: number) => void
  onClose: () => void
  loadDay: (localDate: string, hasMood: boolean) => Promise<DayDetails>
}>) {
  const reveal = useRevealProps()
  // Keeps the last day on screen while the sheet plays its exit.
  const [shown, setShown] = useState(index ?? 0)
  const [tab, setTab] = useState<Tab>('overview')
  const [details, setDetails] = useState<Record<string, Loaded>>({})
  const cache = useRef(new Map<string, Promise<DayDetails>>())
  if (index !== null && index !== shown) setShown(index)
  const total = stations.length
  const station = stations[Math.min(shown, total - 1)]
  const day = station?.day

  useEffect(() => {
    if (index === null || !day) return
    const key = day.localDate
    let request = cache.current.get(key)
    if (!request) {
      request = loadDay(key, day.emotionLevel !== null)
      cache.current.set(key, request)
    }
    let live = true
    void request.then((value) => {
      if (live)
        setDetails((current) => ({
          ...current,
          [key]: { phase: 'ready', ...value },
        }))
    })
    return () => {
      live = false
    }
  }, [index, day, loadDay])

  if (!station || !day) return null
  const mood = day.emotionLevel === null ? null : moodLabel(day.emotionLevel)
  const talks = day.talks ?? []
  const journalEntries = day.journalEntries ?? null
  const loaded = details[day.localDate] ?? { phase: 'loading' as const }
  const ready = loaded.phase === 'ready'
  const activities = ready ? loaded.activities : ([] as DayActivity[])
  const checkIn = ready ? loaded.checkIn : null
  const done = activities?.filter((item) => item.state === 'COMPLETED').length
  const doneCount = ready && activities ? done : day.supportCompleted
  const timeline = timelineOf({
    checkIn,
    activities: activities ?? [],
    talks,
    journalEntries,
    moodText: mood ? `${mood.label} (${day.emotionLevel}/5)` : null,
  })
  const go = (next: number) => {
    if (next >= 0 && next < total) onIndexChange(next)
  }
  const leave = (href: '/(user)/ai-companion' | '/(user)/journal') => {
    onClose()
    router.push(href)
  }
  const supportEmpty =
    (day.supportCompleted ?? 0) > 0
      ? `Bạn đã làm ${day.supportCompleted} hoạt động trong kế hoạch vào ngày này.`
      : day.supportCompleted === 0
        ? 'Chưa có hoạt động nào được đánh dấu xong vào ngày này.'
        : null
  const facts: readonly (readonly [string, ReactNode])[] = [
    [
      'Hoạt động hỗ trợ',
      doneCount === null || doneCount === undefined
        ? '–'
        : `${doneCount} đã làm`,
    ],
    [
      'Trò chuyện cùng Mầm',
      !day.talks
        ? '–'
        : talks.length > 0
          ? `${talks.length} cuộc trò chuyện`
          : 'Không có',
    ],
    [
      'Nhật ký',
      journalEntries === null
        ? '–'
        : journalEntries > 0
          ? `Đã viết ${journalEntries} bài`
          : 'Chưa viết',
    ],
  ]
  const tabs: readonly { key: Tab; label: string }[] = [
    { key: 'overview', label: 'Tổng quan' },
    {
      key: 'timeline',
      label: `Dòng thời gian${ready ? ` (${timeline.length})` : ''}`,
    },
  ]

  return (
    <BottomSheet
      visible={index !== null}
      onClose={onClose}
      title={`Ngày ${station.dayNumber} (${dayMonth(day.localDate)})`}
    >
      <View style={styles.body}>
        <Text style={styles.meta}>
          Chặng {station.chapterNumber} · {weekdayOf(day.localDate)} ·{' '}
          {fullDate(day.localDate)}
        </Text>
        <Text style={styles.lead}>
          {compareText(
            stations.map((item) => item.day),
            shown,
          )}
        </Text>

        <View style={styles.strip}>
          <View style={styles.fact}>
            <Text style={styles.factLabel}>Cảm xúc ghi nhận</Text>
            <View style={styles.moodValue}>
              {mood ? (
                <>
                  <MoodIcon emotion={mood.key} size={24} />
                  <Text
                    style={[
                      styles.factValue,
                      { color: emotionPresentation[mood.key].color },
                    ]}
                  >
                    {mood.label} {day.emotionLevel}/5
                  </Text>
                </>
              ) : (
                <Text style={styles.factValue}>Chưa ghi</Text>
              )}
            </View>
          </View>
          {facts.map(([label, value]) => (
            <View key={label} style={styles.fact}>
              <Text style={styles.factLabel}>{label}</Text>
              <Text style={styles.factValue}>{value}</Text>
            </View>
          ))}
        </View>

        <View
          accessibilityRole="tablist"
          accessibilityLabel="Cách xem ngày này"
          style={styles.tabs}
        >
          {tabs.map((item) => (
            <PressableScale
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === item.key }}
              onPress={() => setTab(item.key)}
              scaleTo={0.97}
              style={[styles.tab, tab === item.key && styles.tabOn]}
            >
              <Text
                numberOfLines={1}
                style={[styles.tabText, tab === item.key && styles.tabTextOn]}
              >
                {item.label}
              </Text>
            </PressableScale>
          ))}
        </View>

        <Animated.View
          key={`${shown}-${tab}`}
          {...reveal}
          accessibilityLiveRegion="polite"
          style={styles.pane}
        >
          {tab === 'overview' ? (
            <>
              <Section title="Hoạt động đã làm trong ngày">
                {!ready ? (
                  <Skeleton widths={['72%', '48%', '64%']} />
                ) : activities === null || activities.length === 0 ? (
                  <Text style={styles.muted}>
                    {supportEmpty ??
                      (activities === null
                        ? 'Chưa xem được hoạt động của ngày này.'
                        : 'Ngày này không có hoạt động nào trong kế hoạch.')}
                  </Text>
                ) : (
                  <View style={styles.list}>
                    <Text style={styles.caption}>
                      {done}/{activities.length} đã làm
                    </Text>
                    {activities.map((activity) => (
                      <View key={activity.id} style={styles.activity}>
                        {activity.state === 'COMPLETED' ? (
                          <View style={styles.mark}>
                            <MaterialCommunityIcons
                              accessibilityElementsHidden
                              color={colors.teal}
                              importantForAccessibility="no-hide-descendants"
                              name="check"
                              size={18}
                            />
                          </View>
                        ) : (
                          <Text
                            accessibilityElementsHidden
                            importantForAccessibility="no"
                            style={[styles.mark, styles.markText]}
                          >
                            {ACTIVITY_MARK[activity.state]}
                          </Text>
                        )}
                        <View style={styles.flex}>
                          <Text style={styles.caption}>
                            {activity.time} ·{' '}
                            {activityStateLabel[activity.state]}
                          </Text>
                          <Text style={styles.itemTitle}>{activity.title}</Text>
                          {activity.helpfulness ? (
                            <Text style={styles.muted}>
                              Cảm nhận sau khi làm:{' '}
                              {helpfulnessCopy[activity.helpfulness]}
                            </Text>
                          ) : null}
                          {activity.reflection ? (
                            <Text style={styles.quote}>
                              {activity.reflection}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </Section>

              {checkIn && (checkIn.factors.length > 0 || checkIn.note) ? (
                <Section title="Bối cảnh khi ghi cảm xúc">
                  <Text style={styles.caption}>
                    {clockOf(checkIn.recordedAt)}
                  </Text>
                  {checkIn.factors.length > 0 ? (
                    <View style={styles.factors}>
                      {factorsOf(checkIn).map((factor) => (
                        <View key={factor} style={styles.factor}>
                          <Text style={styles.factorText}>{factor}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                  {checkIn.note ? (
                    <Text style={styles.quote}>{checkIn.note}</Text>
                  ) : null}
                </Section>
              ) : null}

              <Section title="Trò chuyện cùng Mầm">
                {talks.length > 0 ? (
                  talks.map((talk) => (
                    <Text key={talk.id} style={styles.itemTitle}>
                      {talk.title ?? 'Một cuộc trò chuyện'}
                    </Text>
                  ))
                ) : day.talks === undefined ? (
                  <Skeleton widths={['70%']} />
                ) : (
                  <Text style={styles.muted}>
                    {day.talks === null
                      ? 'Chưa xem được các cuộc trò chuyện của ngày này.'
                      : 'Ngày này bạn không trò chuyện cùng Mầm.'}
                  </Text>
                )}
                <PrimaryButton
                  label="Mở trò chuyện cùng Mầm"
                  onPress={() => leave('/(user)/ai-companion')}
                  size="compact"
                  tone="outline"
                />
              </Section>

              <Section title="Nhật ký trong ngày">
                {day.journalEntries === undefined ? (
                  <Skeleton widths={['60%']} />
                ) : (
                  <Text style={styles.muted}>
                    {journalEntries === null
                      ? 'Chưa xem được nhật ký của ngày này.'
                      : journalEntries > 0
                        ? `Bạn đã viết ${journalEntries} bài nhật ký vào ngày này.`
                        : 'Bạn chưa viết nhật ký vào ngày này.'}
                  </Text>
                )}
                {(journalEntries ?? 0) > 0 ? (
                  <PrimaryButton
                    label="Đọc lại nhật ký"
                    onPress={() => leave('/(user)/journal')}
                    size="compact"
                    tone="outline"
                  />
                ) : null}
              </Section>
            </>
          ) : !ready ? (
            <Skeleton widths={['60%', '70%', '50%']} />
          ) : timeline.length === 0 ? (
            <Text style={styles.muted}>Ngày này chưa có ghi nhận nào.</Text>
          ) : (
            <Section title={`Diễn biến trong ngày ${station.dayNumber}`}>
              {timeline.map((item) => (
                <View key={item.key} style={styles.timelineRow}>
                  <Text style={styles.time}>{item.time ?? 'Trong ngày'}</Text>
                  <View style={styles.flex}>
                    <Text style={styles.caption}>
                      {KIND_LABEL[item.kind]}
                      {item.detail ? ` · ${item.detail}` : ''}
                    </Text>
                    <Text style={styles.itemTitle}>{item.title}</Text>
                  </View>
                </View>
              ))}
            </Section>
          )}
        </Animated.View>

        <View style={styles.footer}>
          <PrimaryButton
            label={
              shown > 0
                ? `‹ ${neighbour(stations[shown - 1]!)}`
                : '‹ Đầu hành trình'
            }
            onPress={() => go(shown - 1)}
            disabled={shown === 0}
            size="compact"
            tone="outline"
          />
          <Text accessibilityLiveRegion="polite" style={styles.caption}>
            {shown + 1}/{total}
          </Text>
          <PrimaryButton
            label={
              shown < total - 1
                ? `${neighbour(stations[shown + 1]!)} ›`
                : 'Cuối hành trình ›'
            }
            onPress={() => go(shown + 1)}
            disabled={shown >= total - 1}
            size="compact"
            tone="outline"
          />
        </View>
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingBottom: spacing.md },
  meta: { color: colors.inkSoft, fontSize: 14, lineHeight: 20 },
  lead: { color: colors.ink, fontSize: 15, lineHeight: 22 },
  strip: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.control,
    borderWidth: 1,
    columnGap: spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: spacing.md,
    rowGap: spacing.md,
  },
  fact: { flexBasis: '45%', flexGrow: 1, gap: spacing.xs },
  factLabel: { color: colors.inkSoft, fontSize: 12, lineHeight: 17 },
  factValue: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
  },
  moodValue: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  tabs: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.control,
    flexDirection: 'row',
    gap: spacing.xs,
    padding: spacing.xs,
  },
  tab: {
    alignItems: 'center',
    borderRadius: 9,
    flex: 1,
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: spacing.sm,
  },
  tabOn: { backgroundColor: colors.surface },
  tabText: { color: colors.inkSoft, fontSize: 14, lineHeight: 20 },
  tabTextOn: { color: colors.tealDeep, fontWeight: '600' },
  pane: { gap: spacing.lg },
  section: { gap: spacing.sm },
  sectionTitle: {
    color: colors.tealDeep,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 24,
  },
  list: { gap: spacing.md },
  activity: { flexDirection: 'row', gap: spacing.md },
  mark: {
    alignItems: 'center',
    height: 22,
    justifyContent: 'center',
    width: 20,
  },
  markText: {
    color: colors.inkFaint,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  flex: { flex: 1, gap: spacing.xs },
  caption: { color: colors.inkSoft, fontSize: 12, lineHeight: 17 },
  muted: { color: colors.inkSoft, fontSize: 15, lineHeight: 22 },
  itemTitle: { color: colors.ink, fontSize: 15, lineHeight: 22 },
  quote: {
    color: colors.inkSoft,
    fontSize: 15,
    fontStyle: 'italic',
    lineHeight: 22,
  },
  factors: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  factor: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  factorText: { color: colors.tealDeep, fontSize: 14, lineHeight: 20 },
  timelineRow: { flexDirection: 'row', gap: spacing.md },
  time: {
    color: colors.tealDeep,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
    width: 64,
  },
  skeleton: { gap: spacing.sm },
  bar: { backgroundColor: colors.surfaceSoft, borderRadius: 6, height: 16 },
  footer: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'space-between',
  },
})
