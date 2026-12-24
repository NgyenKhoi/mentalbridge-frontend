import { useState } from 'react'
import { createApiClient } from '@/api/api-client'
import { useRuntimeConfig } from '@/config/runtime-config-context'
import { secureCredentialStore } from '@/security/credential-store'

export function useOwnerClient() {
  const config = useRuntimeConfig()
  const [client] = useState(() =>
    createApiClient({
      config,
      getBearerToken: () => secureCredentialStore.getAccessToken(),
    }),
  )
  return client
}
