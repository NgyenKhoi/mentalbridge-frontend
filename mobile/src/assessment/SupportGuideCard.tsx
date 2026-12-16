import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { router } from 'expo-router'
import { useEffect, useState, type ReactNode } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'

import { SkeletonBlock, SkeletonGroup } from '@/community/community-skeleton'
import { PressableScale } from '@/components/PressableScale'
import { PrimaryButton } from '@/components/PrimaryButton'
import { Text } from '@/components/Text'
import { useStaggerProps } from '@/components/motion'
import { colors, radii, spacing } from '@/theme/tokens'

import type { AssessmentApi } from './assessment-api'
import type { SupportGuide } from './assessment-contract'
import type { CombinedScreeningMeaning } from './combined-meaning-contract'

type ScreeningLevel =
  SupportGuide['provenance']['assessmentResults'][number]['screeningLevel']

// Native port of web features/support-guide/components/SupportGuideCard.tsx; copy and priority rules are the web's.
const levelLabels: Record<ScreeningLevel, string> = {
  MINIMAL: 'Tối thiểu',
  MILD: 'Nhẹ',
  MODERATE: 'Trung bình',
  MODERATELY_SEVERE: 'Khá nặng',
  SEVERE: 'Nặng',
}

const emptyResourceCopy = {
  EMPTY: 'Gợi ý này không có bài tập nào được lưu kèm.',
  STALE:
    'Các bài tập phù hợp đã được cập nhật trước khi gợi ý này được lưu, nên chưa có bài nào đi kèm.',
  UNAVAILABLE:
    'Khi lưu gợi ý này, MentalBridge chưa kiểm tra được bài tập phù hợp, nên chưa có bài nào đi kèm.',
} as const

type IconName = keyof typeof MaterialCommunityIcons.glyphMap
const categoryIcons: Record<string, IconName> = {
  BREATHING: 'weather-windy',
  MEDITATION: 'leaf',
  JOURNALING: 'notebook-edit-outline',
  VIDEO: 'play-circle-outline',
}

const amberSoft = '#F5E6C6'
const amberDeep = '#8A5A1F'
const heroText = '#D6E6DD'

type GuidePriority = 'SAFETY' | 'PROFESSIONAL' | 'SELF_GUIDED' | 'UNKNOWN'

export type GuideContinuation = Readonly<{
  label: string
  onPress: () => void
  professional?: boolean
}>

export type GuideMeaningState =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'error' }>
  | Readonly<{ status: 'ready'; meaning: CombinedScreeningMeaning | null }>

function knownLevel(value: string | undefined): ScreeningLevel | undefined {
  return value && value in levelLabels ? (value as ScreeningLevel) : undefined
}

function guideDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

function dotColor(level: ScreeningLevel | undefined, onDark: boolean) {
  if (level === 'MODERATE') return colors.amber
  if (level === 'MODERATELY_SEVERE' || level === 'SEVERE')
    return onDark ? '#F0A585' : colors.terracotta
  return onDark ? '#8FD0B0' : colors.teal
}

function guidePriority(
  guide: SupportGuide,
  meaning: CombinedScreeningMeaning | null,
  continuation: GuideContinuation | null | undefined,
): GuidePriority {
  if (guide.safety.status === 'POSITIVE_SAFETY_SCREEN') return 'SAFETY'
  if (continuation?.professional) return 'PROFESSIONAL'
  if (meaning?.presentationPriority === 'PROFESSIONAL_SUPPORT')
    return 'PROFESSIONAL'
  if (continuation || meaning?.presentationPriority === 'SELF_GUIDED')
    return 'SELF_GUIDED'
  return 'UNKNOWN'
}

/** Loads the meaning behind a saved Guide; a mismatch is a quiet null, a network failure is retryable. */
export function useGuideMeaning(
  api: AssessmentApi,
  supportEvaluationId: string,
  presentationEvaluationId?: string | null,
) {
  const [attempt, setAttempt] = useState(0)
  const key = `${supportEvaluationId}|${presentationEvaluationId ?? ''}|${attempt}`
  const [settled, setSettled] = useState<{
    key: string
    state: GuideMeaningState
  } | null>(null)
  useEffect(() => {
    let live = true
    api.getGuideMeaning(supportEvaluationId, presentationEvaluationId).then(
      (meaning) =>
        live && setSettled({ key, state: { status: 'ready', meaning } }),
      () => live && setSettled({ key, state: { status: 'error' } }),
    )
    return () => {
      live = false
    }
  }, [api, supportEvaluationId, presentationEvaluationId, key])
  // A result for another request (new Guide or a retry) counts as loading again.
  const state: GuideMeaningState =
    settled?.key === key ? settled.state : { status: 'loading' }
  return { state, retry: () => setAttempt((count) => count + 1) }
}

function Reveal({
  step,
  children,
}: Readonly<{ step: number; children: ReactNode }>) {
  return <Animated.View {...useStaggerProps(step)}>{children}</Animated.View>
}

export function SupportGuideSkeleton() {
  return (
    <SkeletonGroup label="Đang tải gợi ý hỗ trợ đã lưu">
      <SkeletonBlock height={190} radius={radii.panel} />
      <SkeletonBlock height={96} radius={radii.panel} />
      <SkeletonBlock height={96} radius={radii.panel} />
    </SkeletonGroup>
  )
}

function LevelChip({
  label,
  level,
  onDark,
}: Readonly<{ label: string; level: ScreeningLevel; onDark: boolean }>) {
  return (
    <View style={[styles.chip, onDark && styles.chipDark]}>
      <View
        style={[styles.dot, { backgroundColor: dotColor(level, onDark) }]}
      />
      <Text style={[styles.chipText, onDark && styles.chipTextDark]}>
        {label} · Mức {levelLabels[level].toLowerCase()}
      </Text>
    </View>
  )
}

function Disclosure({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>) {
  const [open, setOpen] = useState(false)
  return (
    <View style={styles.disclosure}>
      <PressableScale
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        scaleTo={0.98}
        onPress={() => setOpen((current) => !current)}
        style={styles.disclosureTrigger}
      >
        <Text style={styles.disclosureTitle}>{title}</Text>
        <MaterialCommunityIcons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors.inkSoft}
        />
      </PressableScale>
      {open && <View style={styles.disclosureBody}>{children}</View>}
    </View>
  )
}

function ResourceRow({
  resource,
  guide,
}: Readonly<{
  resource: SupportGuide['resources'][number]
  guide: SupportGuide
}>) {
  const external = Boolean(resource.externalUrl)
  const open = () =>
    resource.externalUrl
      ? void Linking.openURL(resource.externalUrl).catch(() => undefined)
      : router.push(`./resources/${encodeURIComponent(resource.resourceId)}`)
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${external ? 'Mở tài nguyên' : 'Xem bài tập'}: ${resource.title}`}
      scaleTo={0.98}
      onPress={open}
      style={styles.resource}
      testID={`guide-resource-${guide.supportGuideId}-${resource.resourceId}`}
    >
      <View style={styles.resourceTop}>
        <View style={styles.resourceIcon}>
          <MaterialCommunityIcons
            name={categoryIcons[resource.category] ?? 'book-open-variant'}
            size={22}
            color={colors.tealDeep}
          />
        </View>
        <Text style={styles.domain}>
          {resource.domain === 'DEPRESSIVE_SYMPTOMS' ? 'Tâm trạng' : 'Lo âu'}
        </Text>
      </View>
      <Text accessibilityRole="header" style={styles.resourceTitle}>
        {resource.title}
      </Text>
      <Text style={styles.secondary}>{resource.summary}</Text>
      <View style={styles.resourceAction}>
        <Text style={styles.actionLabel}>
          {external ? 'Mở tài nguyên' : 'Xem bài tập'}
        </Text>
        <MaterialCommunityIcons
          name="arrow-right"
          size={18}
          color={colors.tealDeep}
        />
      </View>
    </PressableScale>
  )
}

function ScoreCard({
  instrument,
  guide,
  meaning,
}: Readonly<{
  instrument: 'PHQ9' | 'GAD7'
  guide: SupportGuide
  meaning: CombinedScreeningMeaning | null
}>) {
  const phq9 = instrument === 'PHQ9'
  const evidence = guide.provenance.assessmentResults.find(
    (result) => result.instrument === instrument,
  )
  const score = meaning?.evidence.find(
    (item) =>
      item.instrument === instrument &&
      item.assessmentId === evidence?.assessmentId,
  )
  const level = knownLevel(score?.screeningLevel ?? evidence?.screeningLevel)
  return (
    <View style={styles.score}>
      <View style={styles.scoreCopy}>
        <Text style={styles.scoreTitle}>
          Bài sàng lọc {phq9 ? 'PHQ-9' : 'GAD-7'}
        </Text>
        <Text style={styles.secondary}>
          {phq9 ? 'Dấu hiệu trầm cảm' : 'Dấu hiệu lo âu'}
        </Text>
      </View>
      <View style={styles.scoreResult}>
        <Text style={styles.scoreValue}>
          {score ? `${score.totalScore}/${phq9 ? 27 : 21}` : '—'}
        </Text>
        <Text style={styles.scoreLevel}>
          {level
            ? `Mức ${levelLabels[level].toLowerCase()}`
            : 'Không đủ dữ liệu điểm'}
        </Text>
      </View>
    </View>
  )
}

export function SupportGuideCard({
  guide,
  meaning,
  meaningFailed = false,
  onRetryMeaning,
  historical = false,
  continuation,
}: Readonly<{
  guide: SupportGuide
  meaning: CombinedScreeningMeaning | null
  meaningFailed?: boolean
  onRetryMeaning?: () => void
  historical?: boolean
  // undefined: the professional tier gets the specialist link; null: no action.
  continuation?: GuideContinuation | null | undefined
}>) {
  const priority = guidePriority(guide, meaning, continuation)
  const safetyPositive = priority === 'SAFETY'
  const professional = priority === 'PROFESSIONAL'
  const openSpecialists = () =>
    router.push({
      pathname: './specialists',
      params: { supportEvaluationId: guide.supportEvaluationId },
    })
  const action: GuideContinuation | null =
    continuation !== undefined
      ? continuation
      : professional
        ? { label: 'Tìm chuyên gia phù hợp', onPress: openSpecialists }
        : null
  const answerTitle = safetyPositive
    ? historical
      ? 'Lần sàng lọc này đã ưu tiên thông tin an toàn'
      : 'Ưu tiên hàng đầu là kết nối hỗ trợ an toàn ngay'
    : (meaning?.baseMeaning.text ??
      (professional
        ? 'Bạn nên trao đổi với chuyên gia tâm lý'
        : priority === 'SELF_GUIDED'
          ? 'Bắt đầu từ những bước nhỏ, vừa sức với bạn'
          : 'Gợi ý hỗ trợ đã lưu cho lần sàng lọc này'))
  const answerText = safetyPositive
    ? (meaning?.baseMeaning.text ?? guide.explanation.text)
    : (meaning?.baseMeaning.rationale ?? guide.explanation.text)
  const hasResources = guide.resources.length > 0
  const status = guide.resourceResolution.status
  const emptyCopy =
    emptyResourceCopy[
      status === 'AVAILABLE' || status === 'PARTIAL' ? 'EMPTY' : status
    ]
  const onDark = !safetyPositive
  const levels = (['PHQ9', 'GAD7'] as const).flatMap((instrument) => {
    const level = knownLevel(
      guide.provenance.assessmentResults.find(
        (result) => result.instrument === instrument,
      )?.screeningLevel,
    )
    return level ? [{ instrument, level }] : []
  })

  const resourceBody = hasResources ? (
    <View style={styles.list}>
      {guide.resources.map((resource) => (
        <ResourceRow
          key={`${resource.resourceId}:${resource.contentVersion}`}
          resource={resource}
          guide={guide}
        />
      ))}
      {status === 'PARTIAL' && (
        <Text style={styles.secondary}>
          Một số bài tập chưa sẵn sàng khi gợi ý này được lưu nên không có ở
          đây.
        </Text>
      )}
    </View>
  ) : (
    <View style={styles.empty}>
      <MaterialCommunityIcons
        name="information-outline"
        size={20}
        color={colors.inkSoft}
      />
      <View style={styles.emptyCopy}>
        <Text style={styles.secondary}>{emptyCopy}</Text>
        {!historical && !safetyPositive && (
          <PrimaryButton
            label="Xem thư viện tài nguyên chung"
            size="secondary"
            tone="outline"
            onPress={() => router.push('/(user)/resources')}
          />
        )}
      </View>
    </View>
  )

  return (
    <View style={styles.card}>
      {historical && (
        <Reveal step={0}>
          <View style={styles.notice}>
            <MaterialCommunityIcons
              name="information-outline"
              size={20}
              color={amberDeep}
            />
            <Text style={styles.noticeText}>
              Gợi ý này được lưu ngày {guideDate(guide.generatedAt)} và có thể
              không còn đúng với cảm nhận hiện tại của bạn.
            </Text>
          </View>
        </Reveal>
      )}
      {meaningFailed && (
        <View accessibilityRole="alert" style={styles.notice}>
          <Text style={styles.noticeText}>
            Chưa tải được ý nghĩa của gợi ý này. Gợi ý đã lưu của bạn không thay
            đổi.
          </Text>
          {onRetryMeaning && (
            <PrimaryButton
              label="Thử lại"
              size="compact"
              tone="outline"
              onPress={onRetryMeaning}
            />
          )}
        </View>
      )}
      <Reveal step={1}>
        <View
          style={[styles.hero, onDark ? styles.heroDark : styles.heroLight]}
        >
          {onDark && <View pointerEvents="none" style={styles.ring} />}
          <Text
            accessibilityRole="header"
            style={[styles.heroTitle, onDark && styles.onDark]}
          >
            {answerTitle}
          </Text>
          {levels.length > 0 && (
            <View accessibilityLabel="Mức độ đã lưu" style={styles.chips}>
              {levels.map(({ instrument, level }) => (
                <LevelChip
                  key={instrument}
                  label={instrument === 'PHQ9' ? 'Tâm trạng' : 'Lo âu'}
                  level={level}
                  onDark={onDark}
                />
              ))}
            </View>
          )}
          <Text style={[styles.body, onDark && styles.heroBody]}>
            {answerText}
          </Text>
          {action && (
            <PrimaryButton
              label={action.label}
              size="primary"
              tone={onDark ? 'light' : 'default'}
              onPress={action.onPress}
            />
          )}
          {professional && (
            <Text style={[styles.secondary, onDark && styles.heroNote]}>
              Bạn chỉ xem danh sách chuyên gia. Chưa có lịch hẹn nào được đặt và
              không có dữ liệu nào được chia sẻ.
            </Text>
          )}
        </View>
      </Reveal>
      <Reveal step={2}>
        <View style={styles.panel}>
          {safetyPositive ? (
            <Disclosure title="Bài tập đã lưu cùng gợi ý này">
              {resourceBody}
            </Disclosure>
          ) : (
            <>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                {professional
                  ? 'Trong lúc chờ trao đổi với chuyên gia'
                  : 'Việc bạn có thể thử'}
              </Text>
              {professional && hasResources && (
                <Text style={styles.secondary}>
                  Các bài này không thay thế việc trao đổi với chuyên gia.
                </Text>
              )}
              {resourceBody}
            </>
          )}
          {(priority === 'SELF_GUIDED' || priority === 'UNKNOWN') && (
            <View style={styles.fallback}>
              <Text style={styles.secondary}>
                Muốn được giải thích rõ hơn về kết quả? Bạn có thể trao đổi với
                chuyên gia.
              </Text>
              <PrimaryButton
                label="Tìm chuyên gia"
                size="secondary"
                tone="outline"
                onPress={openSpecialists}
              />
            </View>
          )}
        </View>
      </Reveal>
      <Reveal step={3}>
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            Kết quả sàng lọc dùng cho gợi ý này
          </Text>
          <ScoreCard instrument="PHQ9" guide={guide} meaning={meaning} />
          <ScoreCard instrument="GAD7" guide={guide} meaning={meaning} />
          {answerText !== guide.explanation.text && (
            <Disclosure title="Về gợi ý này">
              <Text style={styles.body}>{guide.explanation.text}</Text>
            </Disclosure>
          )}
        </View>
      </Reveal>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg },
  notice: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.amber,
    backgroundColor: amberSoft,
  },
  noticeText: {
    flex: 1,
    minWidth: 180,
    color: colors.ink,
    fontSize: 14,
    lineHeight: 20,
  },
  hero: {
    gap: spacing.lg,
    padding: spacing.xl,
    borderRadius: radii.panel,
    overflow: 'hidden',
  },
  heroDark: { backgroundColor: colors.tealDeep },
  heroLight: {
    backgroundColor: colors.tealPale,
    borderWidth: 1,
    borderColor: colors.line,
  },
  ring: {
    position: 'absolute',
    top: -110,
    right: -90,
    width: 240,
    height: 240,
    borderRadius: 120,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  heroTitle: {
    color: colors.ink,
    fontSize: 22,
    lineHeight: 29,
    fontWeight: '600',
  },
  onDark: { color: colors.white },
  body: { color: colors.inkSoft, fontSize: 15, lineHeight: 23 },
  heroBody: { color: heroText },
  heroNote: { color: '#C4D8CD' },
  secondary: { color: colors.inkSoft, fontSize: 14, lineHeight: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipDark: {
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { color: colors.inkSoft, fontSize: 13 },
  chipTextDark: { color: heroText },
  panel: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.panel,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '600',
  },
  list: { gap: spacing.md },
  resource: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.panel,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.background,
  },
  resourceTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  resourceIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.control,
    backgroundColor: colors.tealPale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  domain: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: colors.surfaceSoft,
    color: colors.inkSoft,
    fontSize: 12,
  },
  resourceTitle: {
    color: colors.ink,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
  },
  resourceAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 32,
  },
  actionLabel: { color: colors.tealDeep, fontSize: 14, fontWeight: '600' },
  empty: { flexDirection: 'row', gap: spacing.md },
  emptyCopy: { flex: 1, gap: spacing.md, alignItems: 'flex-start' },
  fallback: {
    gap: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    alignItems: 'flex-start',
  },
  score: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.control,
    backgroundColor: colors.background,
  },
  scoreCopy: { flex: 1, minWidth: 140, gap: spacing.xs },
  scoreTitle: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  scoreResult: { alignItems: 'flex-end', gap: spacing.xs },
  scoreValue: { color: colors.ink, fontSize: 17, fontWeight: '600' },
  scoreLevel: { color: colors.inkSoft, fontSize: 13 },
  disclosure: {
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  disclosureTrigger: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  disclosureTitle: {
    flex: 1,
    color: colors.ink,
    fontSize: 15,
    fontWeight: '600',
  },
  disclosureBody: { padding: spacing.lg, paddingTop: 0 },
})
