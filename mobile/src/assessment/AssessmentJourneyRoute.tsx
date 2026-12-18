import { router, useLocalSearchParams, useNavigation } from 'expo-router'
import { usePreventRemove } from 'expo-router/react-navigation'
import { Alert } from 'react-native'
import { useState } from 'react'

import { createApiClient } from '@/api/api-client'
import { useRuntimeConfig } from '@/config/runtime-config-context'
import { secureCredentialStore } from '@/security/credential-store'

import { createAssessmentApi } from './assessment-api'
import { AssessmentJourneyScreen } from './AssessmentJourneyScreen'

export function AssessmentJourneyRoute() {
  const runtimeConfig = useRuntimeConfig()
  const params = useLocalSearchParams<{
    purpose?: string
    returnTo?: string
  }>()
  const reassessment = params.purpose === 'REASSESSMENT'
  const [hasUnsavedAnswers, setHasUnsavedAnswers] = useState(false)
  const navigation = useNavigation()
  usePreventRemove(hasUnsavedAnswers, ({ data }) => {
    Alert.alert(
      'Rời màn sàng lọc?',
      'Câu trả lời chưa lưu sẽ bị mất nếu bạn rời màn lúc này.',
      [
        { text: 'Ở lại', style: 'cancel' },
        {
          text: 'Rời màn', style: 'destructive', onPress: () => {
            setHasUnsavedAnswers(false)
            navigation.dispatch(data.action)
          },
        },
      ],
    )
  })
  const [api] = useState(() =>
    createAssessmentApi(
      createApiClient({
        config: runtimeConfig,
        getBearerToken: () => secureCredentialStore.getAccessToken(),
      }),
      reassessment ? 'REASSESSMENT' : 'INITIAL_CHECK',
    ),
  )

  return (
    <AssessmentJourneyScreen
      api={api}
      reassessment={reassessment}
      onUnsavedAnswersChange={setHasUnsavedAnswers}
      onReassessmentComplete={() =>
        router.dismissTo(
          params.returnTo === 'assessments'
            ? {
                pathname: '/(user)/assessments',
                params: { tab: 'reassessment' },
              }
            : '/(user)/reassessment',
        )
      }
    />
  )
}
