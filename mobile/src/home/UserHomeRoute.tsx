import { createRewardApi } from '@/rewards/reward-api'
import { createResourceApi } from '@/resources/resource-api'
import { createNotificationApi } from '@/notifications/notification-api'
import { createEmotionApi } from '@/emotion/emotion-api'
import { createSupportPlanActionApi } from '@/support-plan/support-plan-action-api'
import { useState } from 'react'

import { createDiscoveryApi } from '@/discovery/discovery-api'
import { createAppointmentApi } from '@/appointments/appointment-api'
import { useSession } from '@/auth/session-context'
import { createCareProfileApi } from '@/profile/profile-api'
import { createProfileAvatarApi } from '@/profile/avatar-api'
import { createApiClient } from '@/api/api-client'
import { useRuntimeConfig } from '@/config/runtime-config-context'
import { secureCredentialStore } from '@/security/credential-store'
import { UserHomeScreen } from '@/screens/UserHomeScreen'

import { createHomeApi } from './home-api'

export function UserHomeRoute() {
  const runtimeConfig = useRuntimeConfig()
  const { session } = useSession()
  const [services] = useState(() => {
    const client = createApiClient({
      config: runtimeConfig,
      getBearerToken: () => secureCredentialStore.getAccessToken(),
    })
    return {
      client,
      reward: createRewardApi(client),
      resource: createResourceApi(client),
      notification: createNotificationApi(client),
      emotion: createEmotionApi(client),
      plan: createSupportPlanActionApi(client),
      discovery: createDiscoveryApi(client),
      home: createHomeApi(client),
      profile: createCareProfileApi(client),
      avatar: createProfileAvatarApi(client),
    }
  })

  return (
    <UserHomeScreen
      api={services.home}
      rewardApi={services.reward}
      resourceApi={services.resource}
      notificationApi={services.notification}
      emotionApi={services.emotion}
      planApi={services.plan}
      profileApi={services.profile}
      avatarApi={services.avatar}
      discoveryApi={services.discovery}
      appointmentApi={
        session
          ? createAppointmentApi(services.client, session.subject)
          : undefined
      }
    />
  )
}
