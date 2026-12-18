import { useState } from 'react'

import { createApiClient } from '@/api/api-client'
import { secureCredentialStore } from '@/security/credential-store'
import { useRuntimeConfig } from '@/config/runtime-config-context'

import { createAnonymousClaimApi } from './anonymous-claim-api'
import { AnonymousClaimScreen } from './AnonymousClaimScreen'

export function AnonymousClaimRoute() {
  const config = useRuntimeConfig()
  const [api] = useState(() =>
    createAnonymousClaimApi(
      createApiClient({ config, getBearerToken: () => secureCredentialStore.getAccessToken() }),
    ),
  )
  return <AnonymousClaimScreen api={api} />
}
