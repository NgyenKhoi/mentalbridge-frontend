import { useQuery } from '@tanstack/react-query'
import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/Text'
import { Pressable } from '@/mam/Pressable'

import { ApiError } from '@/api/api-error'
import type { AssessmentApi } from '@/assessment/assessment-api'
import { colors, radii, spacing } from '@/theme/tokens'

export type ProfilePrivacyApi = Pick<
  AssessmentApi,
  'getPrivacyDisclosure' | 'getConsents'
>

export function ProfilePrivacyStatus({
  api,
  subject,
}: Readonly<{ api: ProfilePrivacyApi; subject: string }>) {
  const query = useQuery({
    queryKey: ['profile-privacy', subject],
    refetchOnMount: 'always',
    retry: false,
    queryFn: async () => {
      const disclosure = await api.getPrivacyDisclosure()
      try {
        const consent = await api.getConsents()
        return consent.decisions.some(
          (decision) =>
            decision.consentType === 'PRIVACY_POLICY' &&
            decision.policyVersion === disclosure.version &&
            decision.granted,
        )
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.status === 404 &&
          error.code === 'PROFILE_NOT_FOUND'
        )
          return false
        throw error
      }
    },
  })
  return (
    <View style={styles.section}>
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.badge, query.isSuccess && query.data && styles.granted]}
      >
        {query.isPending
          ? 'Đang tải lựa chọn quyền riêng tư…'
          : query.isError
            ? 'Chưa thể tải lựa chọn quyền riêng tư.'
            : query.data
              ? 'Đã đồng ý xử lý dữ liệu sàng lọc'
              : 'Chưa đồng ý xử lý dữ liệu sàng lọc'}
      </Text>
      {query.isError ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tải lại lựa chọn quyền riêng tư"
          onPress={() => void query.refetch()}
          style={styles.retry}
        >
          <Text style={styles.label}>Thử lại</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  section: { gap: spacing.xs },
  badge: {
    color: colors.inkSoft,
    fontSize: 12,
    lineHeight: 18,
    backgroundColor: colors.surfaceSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.control,
  },
  granted: { color: colors.tealDeep, backgroundColor: colors.tealPale },
  retry: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  label: { color: colors.tealDeep, fontWeight: '600' },
})
