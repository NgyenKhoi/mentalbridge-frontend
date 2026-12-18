import { useState } from 'react'

import { createApiClient } from '@/api/api-client'
import { useSession } from '@/auth/session-context'
import { secureCredentialStore } from '@/security/credential-store'
import { useRuntimeConfig } from '@/config/runtime-config-context'

import { createAnonymousAssessmentApi } from './anonymous-assessment-api'
import { createAnonymousClaimApi } from './anonymous-claim-api'
import { AnonymousAssessmentScreen } from './AnonymousAssessmentScreen'

export function AnonymousAssessmentRoute() {
  const runtimeConfig = useRuntimeConfig()
  const { session } = useSession()
  const [api] = useState(() =>
    createAnonymousAssessmentApi(
      createApiClient({
        config: runtimeConfig,
        getBearerToken: async () => null,
      }),
    ),
  )
  const [claimApi] = useState(() =>
    createAnonymousClaimApi(
      createApiClient({
        config: runtimeConfig,
        getBearerToken: () => secureCredentialStore.getAccessToken(),
      }),
    ),
  )

  return (
    <AnonymousAssessmentScreen
      api={api}
      claimApi={claimApi}
      isAuthenticated={session?.role === 'USER'}
    />
  )
}
