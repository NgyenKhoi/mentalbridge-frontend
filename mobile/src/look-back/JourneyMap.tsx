// Native port of web view/JourneyMap.tsx: the emotional road as one flat map, height is the recorded mood and every
// station opens its day in a bottom sheet. Stations are the shared mood weather icons (MoodIcon).
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated'
import Svg, { Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg'

import { useMotionProps } from '@/components/motion'
import { PressableScale } from '@/components/PressableScale'
import { Text } from '@/components/Text'
import {
  emotionOrder,
  emotionPresentation,
} from '@/emotion/emotion-presentation'
import { MoodIcon } from '@/emotion/MoodIcon'
import { colors, radii, spacing } from '@/theme/tokens'

import type { DayDetails } from './look-back-api'
import { DayDetailSheet } from './DayDetailSheet'
import {
  LEVEL_LINES,
  STAGE_HEIGHT,
  dayMonth,
  layoutJourneyMap,
  moodLabel,
  roadPath,
  type MapSection,
  type MapStation,
} from './look-back-view'

const NO_MOOD = '#9AA6A0'
const AXIS_TOP = STAGE_HEIGHT - 44
const STATION = 48

function Station({
  station,
  index,
  jump,
  selected,
  onPress,
}: Readonly<{
  station: MapStation
  index: number
  jump: boolean
  selected: boolean
  onPress: () => void
}>) {
  const { day, dayNumber } = station
  const mood = day.emotionLevel === null ? null : moodLabel(day.emotionLevel)
  // Entrance: the road's days settle in one after another, capped so a long map never waits.
  const motion = useMotionProps({
    entering: FadeIn.delay(Math.min(index * 35, 560)).duration(240),
  })
  return (
    <Animated.View
      {...motion}
      style={[
        styles.station,
        { left: station.x - STATION / 2, top: station.y - STATION / 2 },
      ]}
    >
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${jump ? `Chặng ${station.chapterNumber}, ngày` : 'Ngày'} ${dayNumber}, ${dayMonth(day.localDate)}: ${mood?.label ?? 'chưa ghi cảm xúc'}`}
        accessibilityHint="Mở chi tiết ngày"
        onPress={onPress}
        scaleTo={0.9}
        style={styles.stationHit}
      >
        <View style={[styles.ring, selected && styles.ringOn]}>
          {mood ? (
            <MoodIcon emotion={mood.key} size={34} active={selected} />
          ) : (
            <View style={styles.missing} />
          )}
        </View>
      </PressableScale>
    </Animated.View>
  )
}

export function JourneyMap({
  title,
  meta,
  sections,
  jump = false,
  startAtLatest = false,
  loadDay,
  onOpenDay,
}: Readonly<{
  title: string
  meta?: string
  sections: readonly MapSection[]
  /** Chips that bring one section into view; for a map longer than the screen. */
  jump?: boolean
  /** Opens with the newest day in view (a running chặng, the whole road). */
  startAtLatest?: boolean
  loadDay: (localDate: string, hasMood: boolean) => Promise<DayDetails>
  onOpenDay?: (chapterNumber: number) => void
}>) {
  const ids = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const reduceMotion = useReducedMotion()
  const { width: screen } = useWindowDimensions()
  const scrollRef = useRef<ScrollView>(null)
  const [detail, setDetail] = useState<number | null>(null)
  const [visited, setVisited] = useState<number | null>(null)
  const { width, zones, stations, future } = useMemo(
    () => layoutJourneyMap(sections, screen - 2 * spacing.lg - 2 * spacing.lg),
    [sections, screen],
  )
  const path = useMemo(() => roadPath(stations), [stations])
  const recorded = stations.some(({ day }) => day.emotionLevel !== null)
  const hasMissing = stations.some(({ day }) => day.emotionLevel === null)

  useEffect(() => {
    if (!startAtLatest) return
    const last = stations.at(-1)
    if (last)
      scrollRef.current?.scrollTo({
        x: Math.max(0, last.x - screen / 2),
        animated: false,
      })
  }, [startAtLatest, stations, screen])

  const openDay = (index: number) => {
    setVisited(index)
    setDetail(index)
    onOpenDay?.(stations[index]!.chapterNumber)
  }
  return (
    <View accessible={false} accessibilityLabel={title} style={styles.surface}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text style={styles.lead}>
        {meta ?? 'Bấm vào một ngày để xem chi tiết.'}
      </Text>
      <View
        accessibilityLabel="Mức cảm xúc"
        accessibilityRole="summary"
        style={styles.legend}
      >
        {emotionOrder.map((key) => (
          <View key={key} style={styles.legendItem}>
            <View
              style={[
                styles.legendDot,
                { backgroundColor: emotionPresentation[key].color },
              ]}
            />
            <Text style={styles.legendText}>
              {emotionPresentation[key].label}
            </Text>
          </View>
        ))}
      </View>
      {jump && sections.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel="Đi tới một chặng trên bản đồ"
          contentContainerStyle={styles.jumps}
        >
          {sections.map((section, index) => (
            <PressableScale
              key={section.key}
              accessibilityRole="button"
              accessibilityLabel={section.label}
              hitSlop={{ top: 6, bottom: 6 }}
              onPress={() =>
                scrollRef.current?.scrollTo({
                  x: Math.max(0, zones[index]!.x - 12),
                  animated: !reduceMotion,
                })
              }
              style={styles.chip}
            >
              <Text style={styles.chipText}>{section.label}</Text>
            </PressableScale>
          ))}
        </ScrollView>
      ) : null}

      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.scroll}
      >
        <View style={{ height: STAGE_HEIGHT, width }}>
          {zones.map((zone, index) => (
            <View
              key={zone.key}
              style={[
                styles.zone,
                index % 2 === 1 && styles.zoneAlt,
                { left: zone.x, width: zone.width },
              ]}
            >
              <Text numberOfLines={1} style={styles.zoneLabel}>
                {zone.label}
              </Text>
            </View>
          ))}
          <Svg
            width={width}
            height={STAGE_HEIGHT}
            style={StyleSheet.absoluteFill}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Defs>
              <LinearGradient
                id={`${ids}-road`}
                gradientUnits="userSpaceOnUse"
                x1="0"
                x2={String(width)}
                y1="0"
                y2="0"
              >
                {stations.flatMap((station) =>
                  station.day.emotionLevel === null
                    ? []
                    : [
                        <Stop
                          key={station.x}
                          offset={station.x / width}
                          stopColor={
                            emotionPresentation[
                              moodLabel(station.day.emotionLevel).key
                            ].color
                          }
                        />,
                      ],
                )}
              </LinearGradient>
            </Defs>
            {zones.map((zone) =>
              LEVEL_LINES.map((y) => (
                <Line
                  key={`${zone.key}-${y}`}
                  x1={zone.x + 12}
                  x2={zone.x + zone.width - 12}
                  y1={y}
                  y2={y}
                  stroke={colors.line}
                  strokeDasharray="2 6"
                  strokeWidth={1}
                />
              )),
            )}
            {stations.length > 0 ? (
              <>
                <Path
                  d={path}
                  fill="none"
                  stroke="rgba(27, 42, 34, 0.08)"
                  strokeLinecap="round"
                  strokeWidth={8}
                />
                <Path
                  d={path}
                  fill="none"
                  // A gradient without a recorded day has no stops and paints nothing.
                  stroke={recorded ? `url(#${ids}-road)` : NO_MOOD}
                  strokeLinecap="round"
                  strokeWidth={4}
                />
              </>
            ) : null}
          </Svg>
          {future.map((item) => (
            <View
              key={item.key}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[styles.future, { left: item.x - 14, top: item.y - 14 }]}
            >
              <Text style={styles.futureText}>{item.dayNumber}</Text>
            </View>
          ))}
          {stations.map((station, index) => (
            <Station
              key={`${station.chapterNumber}-${station.day.localDate}`}
              station={station}
              index={index}
              jump={jump}
              selected={visited === index}
              onPress={() => openDay(index)}
            />
          ))}
          {stations.map((station) => (
            <View
              key={`axis-${station.chapterNumber}-${station.day.localDate}`}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[styles.axis, { left: station.x - 22, top: AXIS_TOP }]}
            >
              <Text style={styles.axisDay}>{station.dayNumber}</Text>
              <Text style={styles.axisDate}>
                {dayMonth(station.day.localDate)}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
      <Text style={styles.caption}>
        {hasMissing
          ? 'Đường càng cao, cảm xúc bạn ghi càng tốt. Ngày viền đứt là ngày chưa ghi.'
          : 'Đường càng cao, cảm xúc bạn ghi càng tốt.'}
      </Text>
      <DayDetailSheet
        stations={stations}
        index={detail}
        onIndexChange={openDay}
        onClose={() => setDetail(null)}
        loadDay={loadDay}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  surface: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.panel,
    borderWidth: 1,
    gap: spacing.md,
    paddingVertical: spacing.lg,
  },
  title: {
    color: colors.tealDeep,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 24,
    paddingHorizontal: spacing.lg,
  },
  lead: {
    color: colors.inkSoft,
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: spacing.lg,
  },
  legend: {
    columnGap: spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    rowGap: spacing.xs,
  },
  legendItem: { alignItems: 'center', flexDirection: 'row', gap: spacing.xs },
  legendDot: { borderRadius: 5, height: 10, width: 10 },
  legendText: { color: colors.inkSoft, fontSize: 12, lineHeight: 17 },
  jumps: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  chip: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.pill,
    justifyContent: 'center',
    minHeight: 36,
    paddingHorizontal: spacing.md,
  },
  chipText: { color: colors.tealDeep, fontSize: 14, lineHeight: 20 },
  scroll: { flexGrow: 0, marginHorizontal: spacing.lg },
  zone: {
    backgroundColor: 'rgba(207, 227, 216, 0.28)',
    borderRadius: radii.control,
    bottom: 0,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    position: 'absolute',
    top: 0,
  },
  zoneAlt: { backgroundColor: 'rgba(233, 239, 227, 0.7)' },
  zoneLabel: { color: colors.inkSoft, fontSize: 12, lineHeight: 17 },
  station: { height: STATION, position: 'absolute', width: STATION },
  stationHit: {
    alignItems: 'center',
    height: STATION,
    justifyContent: 'center',
    width: STATION,
  },
  ring: {
    alignItems: 'center',
    borderColor: 'transparent',
    borderRadius: 22,
    borderWidth: 2,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  ringOn: { borderColor: colors.tealDeep },
  missing: {
    borderColor: NO_MOOD,
    borderRadius: 14,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    height: 28,
    width: 28,
  },
  future: {
    alignItems: 'center',
    borderColor: colors.line,
    borderRadius: 14,
    borderWidth: 1,
    height: 28,
    justifyContent: 'center',
    position: 'absolute',
    width: 28,
  },
  futureText: { color: colors.inkFaint, fontSize: 12, lineHeight: 17 },
  axis: { alignItems: 'center', position: 'absolute', width: 44 },
  axisDay: {
    color: colors.tealDeep,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
  },
  axisDate: { color: colors.inkSoft, fontSize: 12, lineHeight: 17 },
  caption: {
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 17,
    paddingHorizontal: spacing.lg,
  },
})
