// Native port of the web look-back cards: view/{ToldCard,HelpfulList,DetailsDisclosure}.tsx and the expert / next-step
// cards of LookBackView.tsx. Copy is the web's, word for word.
import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'

import { AppIcon } from '@/components/AppIcon'
import { useRevealProps } from '@/components/motion'
import { PressableScale } from '@/components/PressableScale'
import { PrimaryButton } from '@/components/PrimaryButton'
import { Text } from '@/components/Text'
import { colors, radii, spacing } from '@/theme/tokens'

import {
  CHANGED_ASPECT_LABELS,
  FEELING_LABELS,
  INSTRUMENT_LABELS,
  LEVEL_LABELS,
  formatChapterDateRange,
  formatPaddedDate,
  type ChapterData,
  type HelpfulActivityEntry,
} from './look-back-view'

type Screening = ChapterData['screening']

export function CardShell({
  title,
  children,
  label,
}: Readonly<{ title?: string; label?: string; children: ReactNode }>) {
  return (
    <View
      accessible={false}
      accessibilityLabel={label ?? title}
      style={styles.card}
    >
      {title ? (
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  )
}

/** A short card: a title, a line or two and one main action (web `expertCard` / `nextStepCard`). */
export function ActionCard({
  title,
  description,
  buttonLabel,
  onPress,
  label,
}: Readonly<{
  title?: string
  description: string
  buttonLabel: string
  onPress: () => void
  label: string
}>) {
  return (
    <View accessible={false} accessibilityLabel={label} style={styles.card}>
      {title ? (
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {title}
        </Text>
      ) : null}
      <Text style={styles.body}>{description}</Text>
      <PrimaryButton
        label={buttonLabel}
        onPress={onPress}
        size="secondary"
        tone="outline"
      />
    </View>
  )
}

function Aspects({ chapter }: Readonly<{ chapter: ChapterData }>) {
  if (chapter.changedAspects.length === 0) return null
  return (
    <View accessibilityLabel="Điều đã khác đi" style={styles.aspectRow}>
      {chapter.changedAspects.map((aspect) => (
        <View key={aspect} style={styles.aspectMark}>
          <Text style={styles.aspectText}>{CHANGED_ASPECT_LABELS[aspect]}</Text>
        </View>
      ))}
    </View>
  )
}

export function ToldSingle({ chapter }: Readonly<{ chapter: ChapterData }>) {
  return (
    <CardShell title="Bạn nói về chặng này">
      {chapter.feeling ? (
        <>
          <Text style={styles.feeling}>{FEELING_LABELS[chapter.feeling]}</Text>
          <Aspects chapter={chapter} />
          {chapter.helpfulContext ? (
            <View style={styles.context}>
              <Text style={styles.contextLabel}>Điều giúp bạn</Text>
              <Text style={styles.body}>{chapter.helpfulContext}</Text>
            </View>
          ) : null}
          {chapter.difficultContext ? (
            <View style={styles.context}>
              <Text style={styles.contextLabel}>Điều khó</Text>
              <Text style={styles.body}>{chapter.difficultContext}</Text>
            </View>
          ) : null}
        </>
      ) : (
        <Text style={styles.muted}>Chặng này chưa có cảm nhận bạn ghi.</Text>
      )}
    </CardShell>
  )
}

export function ToldTimeline({
  chapters,
  due,
  onCloseChapter,
}: Readonly<{
  chapters: ChapterData[]
  /** The running chặng waiting for its close step, listed last with the way in. */
  due: { chapterNumber: number; dateRange: string } | null
  onCloseChapter: () => void
}>) {
  return (
    <CardShell title="Bạn đã nói">
      <View style={styles.timeline}>
        {chapters
          .filter((chapter) => chapter.closed)
          .map((chapter) => (
            <View key={chapter.number} style={styles.timelineItem}>
              <View
                style={[styles.dot, !chapter.feeling && styles.dotMuted]}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
              <View style={styles.timelineBody}>
                <Text style={styles.chapterName}>
                  Chặng {chapter.number} ·{' '}
                  {formatChapterDateRange(
                    chapter.startLocalDate,
                    chapter.endLocalDate,
                  )}
                </Text>
                {chapter.feeling ? (
                  <>
                    <Text style={styles.feeling}>
                      {FEELING_LABELS[chapter.feeling]}
                    </Text>
                    <Aspects chapter={chapter} />
                    {chapter.helpfulContext ? (
                      <Text style={styles.quote}>
                        “{chapter.helpfulContext}”
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <Text style={styles.muted}>Chưa có cảm nhận bạn ghi.</Text>
                )}
              </View>
            </View>
          ))}
        {due ? (
          <View style={styles.timelineItem}>
            <View
              style={[styles.dot, styles.dotMuted]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
            <View style={styles.timelineBody}>
              <Text style={styles.chapterName}>
                Chặng {due.chapterNumber} · {due.dateRange}
              </Text>
              <Text style={styles.muted}>Đã đủ 14 ngày, chưa khép.</Text>
              <PrimaryButton
                label="Khép chặng"
                onPress={onCloseChapter}
                size="secondary"
              />
            </View>
          </View>
        ) : null}
      </View>
    </CardShell>
  )
}

export function HelpfulList({
  activities,
  insight,
}: Readonly<{
  activities: readonly HelpfulActivityEntry[]
  insight?: string | undefined
}>) {
  const visible = activities.slice(0, 3)
  return (
    <CardShell title="Điều có vẻ giúp bạn">
      {visible.length > 0 ? (
        <View style={styles.list}>
          {visible.map((item, index) => (
            <View key={index} style={styles.helpful}>
              <Text style={styles.helpfulTitle}>{item.title}</Text>
              {item.reflection ? (
                <Text style={styles.quote}>“{item.reflection}”</Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.muted}>
          Chưa có ghi nhận hoạt động nổi bật trong phần này.
        </Text>
      )}
      {insight ? (
        <View style={styles.insight}>
          <Text style={styles.body}>{insight}</Text>
        </View>
      ) : null}
      <Text style={styles.caption}>
        Đây là điều đi cùng nhau trong dữ liệu của bạn, chưa chắc là nguyên
        nhân.
      </Text>
    </CardShell>
  )
}

type OverviewRow = Readonly<{
  instrument: string
  instrumentLabel: string
  startLabel: string
  startScore: number
  latestLabel: string
  latestScore: number
}>

export function DetailsDisclosure(
  props:
    | Readonly<{ mode: 'overview'; rows: readonly OverviewRow[] }>
    | Readonly<{
        mode: 'chapter'
        screening: Screening
        checkInDays: number
        totalDays: number
        support?: ChapterData['support']
        conversations?: ChapterData['conversations']
      }>,
) {
  const [open, setOpen] = useState(false)
  const reveal = useRevealProps()
  const reading = (label: string, level: string, score: number) => (
    <View style={styles.reading}>
      <Text style={styles.caption}>{label}</Text>
      <Text style={styles.badge}>
        {level} · {score}
      </Text>
    </View>
  )
  return (
    <View accessible={false} style={styles.disclosure}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Xem chi tiết"
        accessibilityHint="Thang đo và thống kê chặng"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        scaleTo={0.98}
        style={styles.disclosureToggle}
      >
        <View style={styles.disclosureText}>
          <Text style={styles.disclosureTitle}>Xem chi tiết</Text>
          <Text style={styles.caption}>
            {open ? 'Thu gọn' : 'Thang đo & thống kê chặng'}
          </Text>
        </View>
        <View style={open ? styles.chevronOpen : undefined}>
          <AppIcon name="chevron" size={18} color={colors.inkSoft} />
        </View>
      </PressableScale>
      {open ? (
        <Animated.View {...reveal} style={styles.disclosureBody}>
          {props.mode === 'overview' ? (
            props.rows.map((row) => (
              <View key={row.instrument} style={styles.detailRow}>
                <Text style={styles.contextLabel}>{row.instrumentLabel}</Text>
                {reading('Lúc bắt đầu', row.startLabel, row.startScore)}
                {reading('Gần nhất', row.latestLabel, row.latestScore)}
              </View>
            ))
          ) : (
            <>
              {props.screening.map((item) => (
                <View key={item.instrument} style={styles.detailRow}>
                  <Text style={styles.contextLabel}>
                    {INSTRUMENT_LABELS[item.instrument]}
                  </Text>
                  {reading(
                    'Trước',
                    LEVEL_LABELS[item.previous.level],
                    item.previous.score,
                  )}
                  {reading(
                    'Sau',
                    LEVEL_LABELS[item.current.level],
                    item.current.score,
                  )}
                </View>
              ))}
              <View style={styles.detailRow}>
                <Text style={styles.contextLabel}>Số ngày ghi cảm xúc</Text>
                <Text style={styles.badge}>
                  {props.checkInDays}/{props.totalDays} ngày
                </Text>
              </View>
              {props.support ? (
                <View style={styles.detailRow}>
                  <Text style={styles.contextLabel}>
                    Hoạt động trong kế hoạch
                  </Text>
                  <Text style={styles.badge}>
                    {props.support.completed} hoàn thành ·{' '}
                    {props.support.skipped} bỏ qua
                  </Text>
                </View>
              ) : null}
              {props.conversations && props.conversations.length > 0 ? (
                <View style={styles.detailRow}>
                  <Text style={styles.contextLabel}>
                    Cuộc trò chuyện với Mầm
                  </Text>
                  {props.conversations.map((item) => (
                    <View
                      key={`${item.localDate}-${item.title}`}
                      style={styles.talkRow}
                    >
                      <Text style={[styles.body, styles.flex]}>
                        {item.title}
                      </Text>
                      <Text style={styles.caption}>
                        {formatPaddedDate(item.localDate)}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          )}
        </Animated.View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.panel,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.lg,
  },
  cardTitle: {
    color: colors.tealDeep,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 24,
  },
  body: { color: colors.ink, fontSize: 15, lineHeight: 22 },
  muted: { color: colors.inkSoft, fontSize: 15, lineHeight: 22 },
  caption: { color: colors.inkSoft, fontSize: 12, lineHeight: 17 },
  feeling: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 24,
  },
  quote: {
    color: colors.inkSoft,
    fontSize: 15,
    fontStyle: 'italic',
    lineHeight: 22,
  },
  flex: { flex: 1 },
  aspectRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  aspectMark: {
    backgroundColor: colors.tealPale,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  aspectText: { color: colors.tealDeep, fontSize: 14, lineHeight: 20 },
  context: { gap: spacing.xs },
  contextLabel: {
    color: colors.inkSoft,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  timeline: { gap: spacing.lg },
  timelineItem: { flexDirection: 'row', gap: spacing.md },
  timelineBody: { flex: 1, gap: spacing.sm },
  chapterName: {
    color: colors.tealDeep,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  dot: {
    backgroundColor: colors.teal,
    borderRadius: 6,
    height: 12,
    marginTop: 4,
    width: 12,
  },
  dotMuted: { backgroundColor: colors.tealPale },
  list: { gap: spacing.md },
  helpful: { gap: spacing.xs },
  helpfulTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
  },
  insight: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  disclosure: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radii.panel,
    borderWidth: 1,
    overflow: 'hidden',
  },
  disclosureToggle: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  disclosureText: { flex: 1 },
  disclosureTitle: {
    color: colors.tealDeep,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
  },
  // The house chevron points right; open turns it down.
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  disclosureBody: {
    borderColor: colors.line,
    borderTopWidth: 1,
    gap: spacing.md,
    padding: spacing.lg,
  },
  detailRow: { gap: spacing.sm },
  reading: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'space-between',
  },
  badge: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
  },
  talkRow: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
})
