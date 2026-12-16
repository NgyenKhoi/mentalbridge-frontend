import { useState } from 'react'

import { createApiClient } from '@/api/api-client'
import { useRuntimeConfig } from '@/config/runtime-config-context'
import { secureCredentialStore } from '@/security/credential-store'
import { createIdentityApi } from '@/auth/identity-api'
import { createAssessmentApi } from '@/assessment/assessment-api'

import { createCareProfileApi } from './profile-api'
import { UserProfileScreen } from './UserProfileScreen'
import { createProfileAvatarApi } from './avatar-api'

export function UserProfileRoute() {
  const runtimeConfig = useRuntimeConfig()
  const [apis] = useState(() => {
    const client = createApiClient({
      config: runtimeConfig,
      getBearerToken: () => secureCredentialStore.getAccessToken(),
    })
    return {
      profile: createCareProfileApi(client),
      account: createIdentityApi(client),
      avatar: createProfileAvatarApi(client),
      privacy: createAssessmentApi(client),
      client,
    }
  })

  return (
    <UserProfileScreen
      api={apis.profile}
      accountApi={apis.account}
      avatarApi={apis.avatar}
      privacyApi={apis.privacy}
      consentClient={apis.client}
    />
  )
}
