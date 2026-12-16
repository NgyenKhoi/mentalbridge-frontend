import { useQuery } from '@tanstack/react-query'
import { randomUUID } from 'expo-crypto'
import { useRef, useState } from 'react'
import { View } from 'react-native'
import { Text } from '@/components/Text'
import { router } from 'expo-router'

import { ApiError, isAccessLost } from '@/api/api-error'
import { PrimaryButton } from '@/components/PrimaryButton'
import { spacing } from '@/theme/tokens'
import type { SupportPlanApi } from './support-plan-api'

export function PlanPreferenceRefresh({
  api,
  subject,
  supportPlanId,
  version,
  revision,
  disabled,
  onApplied,
  onReload,
}: Readonly<{
  api: SupportPlanApi
  subject: string
  supportPlanId: string
  version: number
  revision: number
  disabled: boolean
  onApplied: () => Promise<void>
  onReload: () => Promise<void>
}>) {
  const input = { supportPlanId, version, revision }
  const query = useQuery({
    queryKey: [
      'support-plan',
      subject,
      'preference-refresh',
      supportPlanId,
      version,
      revision,
    ],
    queryFn: () => api.reviewPreferenceRefresh(input),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
  const running = useRef(false)
  const attempt = useRef<{ version: number; key: string } | null>(null)
  const [pending, setPending] = useState(false)
  const [applied, setApplied] = useState(false)
  const [failure, setFailure] = useState<unknown>()
  const [unchanged, setUnchanged] = useState(false)
  const problem = failure ?? query.error
  const code = problem instanceof ApiError ? problem.code : undefined
  const stale =
    problem instanceof ApiError &&
    (problem.status === 412 ||
      code === 'SUPPORT_PLAN_PREFERENCES_STALE' ||
      code === 'RESOURCE_VERSION_STALE')
  const reassess = code === 'SUPPORT_PLAN_REASSESSMENT_REQUIRED'
  const needsPlan = problem instanceof ApiError && problem.status === 402
  const paused = code === 'SUPPORT_PLAN_NOT_ACTIVE'
  const unsupported = code === 'SUPPORT_PLAN_MODEL_VERSION_UNSUPPORTED'
  const blocked =
    stale ||
    reassess ||
    needsPlan ||
    paused ||
    unsupported ||
    isAccessLost(problem)
  const review = query.isSuccess ? query.data : undefined
  const from = review?.effectiveFrom.split('-').reverse().join('/')

  async function confirm() {
    if (
      running.current ||
      applied ||
      blocked ||
      disabled ||
      query.isFetching ||
      review?.outcome !== 'CHANGES_AVAILABLE'
    )
      return
    running.current = true
    setPending(true)
    setFailure(undefined)
    if (attempt.current?.version !== version)
      attempt.current = { version, key: randomUUID() }
    try {
      await api.applyPreferenceRefresh(input, attempt.current.key)
      attempt.current = null
      setApplied(true)
    } catch (error) {
      if (error instanceof ApiError && error.status && error.status < 500)
        attempt.current = null
      if (
        error instanceof ApiError &&
        error.code === 'SUPPORT_PLAN_REFRESH_UNCHANGED'
      )
        setUnchanged(true)
      else setFailure(error)
      return
    } finally {
      running.current = false
      setPending(false)
    }
    await onApplied().catch(() => {
      setFailure(new Error('Plan refresh failed'))
    })
  }

  return (
    <View style={{ gap: spacing.sm, marginVertical: spacing.md }}>
      {applied ? (
        <Text accessibilityLiveRegion="polite">
          Đã áp dụng tùy chọn mới cho kế hoạch.
        </Text>
      ) : unchanged || review?.outcome === 'UNCHANGED' ? (
        <Text accessibilityLiveRegion="polite">
          Hoạt động hiện tại đã phù hợp với tùy chọn mới.
        </Text>
      ) : query.isPending ? (
        <Text accessibilityLiveRegion="polite">
          Đang xem các hoạt động sẽ thay đổi…
        </Text>
      ) : review && !blocked ? (
        <>
          <Text accessibilityRole="header">Áp dụng từ ngày mai ({from})</Text>
          {(
            [
              ['Thêm', review.addedActions],
              ['Dừng', review.endedActions],
              ['Đổi lịch', review.rescheduledActions],
            ] as const
          ).map(([label, actions]) =>
            actions.length ? (
              <Text key={label}>
                {label} {actions.map((action) => action.title).join(', ')}
              </Text>
            ) : null,
          )}
          <Text>Các hoạt động hôm nay vẫn theo kế hoạch hiện tại.</Text>
          <PrimaryButton
            size="primary"
            label={pending ? 'Đang áp dụng…' : 'Áp dụng từ ngày mai'}
            disabled={disabled || pending || query.isFetching}
            onPress={() => void confirm()}
          />
        </>
      ) : null}
      {Boolean(problem) && (
        <Text accessibilityRole="alert">
          {applied
            ? 'Chưa tải lại được kế hoạch mới.'
            : stale
              ? 'Kế hoạch hoặc tùy chọn vừa thay đổi. Hãy tải lại để xem bản mới nhất.'
              : reassess
                ? 'Hãy làm bài đánh giá lại trước khi áp dụng tùy chọn mới.'
                : paused
                  ? 'Hãy tiếp tục kế hoạch trước khi áp dụng tùy chọn mới.'
                  : unsupported
                    ? 'Tùy chọn sẽ được dùng khi bạn bắt đầu chu kỳ tiếp theo.'
                    : isAccessLost(problem)
                      ? 'Bạn chưa có quyền cập nhật kế hoạch này.'
                      : needsPlan
                        ? 'Gói hiện tại chưa hỗ trợ cập nhật kế hoạch theo ngày.'
                        : failure
                          ? 'Chưa áp dụng được tùy chọn. Hãy thử lại.'
                          : 'Chưa xem được các hoạt động sẽ thay đổi. Hãy thử lại.'}
        </Text>
      )}
      {needsPlan && (
        <PrimaryButton
          size="primary"
          label="Xem các gói dịch vụ"
          onPress={() => router.push('/(user)/subscription')}
        />
      )}
      {reassess && (
        <PrimaryButton
          size="primary"
          label="Làm bài đánh giá lại"
          onPress={() => router.push('/(user)/reassessment')}
        />
      )}
      {(stale || (applied && Boolean(failure))) && (
        <PrimaryButton
          size="secondary"
          label="Tải lại kế hoạch"
          disabled={pending || query.isFetching}
          onPress={() => {
            setPending(true)
            void onReload()
              .then(async () => {
                setFailure(undefined)
                if (!applied) await query.refetch()
              })
              .catch(setFailure)
              .finally(() => setPending(false))
          }}
        />
      )}
      {query.isError && !blocked && (
        <PrimaryButton
          size="secondary"
          label="Thử lại"
          disabled={query.isFetching}
          onPress={() => void query.refetch({ cancelRefetch: false })}
        />
      )}
    </View>
  )
}
