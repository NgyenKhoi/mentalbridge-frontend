import { useQueryClient } from '@tanstack/react-query'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { createApiClient } from '@/api/api-client'
import type { MobileRole } from '@/auth/session'
import { useSession } from '@/auth/session-context'
import { useRuntimeConfig } from '@/config/runtime-config-context'
import type { RuntimeConfig } from '@/config/runtime-config'
import { createPushApi } from '@/push/push-api'
import { secureCredentialStore } from '@/security/credential-store'
import { createNotificationApi } from './notification-api'
import { NotificationInboxScreen } from './NotificationInboxScreen'
import { NotificationPreferencesScreen } from './NotificationPreferencesScreen'

function AccountNotificationRoute({
  config,
  preferences,
  subject,
  role,
  appointmentFilter,
  embedded,
  onClose,
  allowPushInvite,
}: Readonly<{
  config: RuntimeConfig
  preferences: boolean
  subject: string
  role: MobileRole | null
  appointmentFilter: boolean
  embedded: boolean
  onClose: (() => void) | undefined
  allowPushInvite: boolean
}>) {
  const [showPreferences, setShowPreferences] = useState(preferences)
  const queryClient = useQueryClient()
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries(
        {
          queryKey: [
            'notifications',
            subject,
            role,
            preferences ? 'preferences' : 'inbox',
          ],
        },
        { cancelRefetch: false },
      )
    }, [queryClient, subject, role, preferences]),
  )
  const [binding] = useState(() => {
    const controller = new AbortController()
    const client = createApiClient({
      config,
      getBearerToken: () => secureCredentialStore.getAccessToken(),
    })
    const interceptor = client.interceptors.request.use((request) => {
      request.signal = controller.signal
      return request
    })
    return {
      controller,
      client,
      interceptor,
      api: createNotificationApi(client),
      pushApi: createPushApi(client),
    }
  })
  useEffect(
    () => () => {
      binding.controller.abort()
      binding.client.interceptors.request.eject(binding.interceptor)
    },
    [binding],
  )
  return showPreferences ? (
    <NotificationPreferencesScreen
      api={binding.api}
      pushApi={binding.pushApi}
      embedded={embedded}
      onClose={onClose}
      onBack={() => (embedded ? setShowPreferences(false) : router.back())}
    />
  ) : (
    <NotificationInboxScreen
      api={binding.api}
      embedded={embedded}
      allowPushInvite={allowPushInvite}
      initialAppointmentFilter={appointmentFilter && role === 'USER'}
      onBack={onClose ?? (() => router.back())}
      onPreferences={() =>
        embedded
          ? setShowPreferences(true)
          : router.push('./notification-preferences')
      }
      onOpen={(destination) => {
        onClose?.()
        router.push(destination)
      }}
    />
  )
}
export function NotificationRoute({
  preferences = false,
  appointmentFilter = false,
  embedded = false,
  onClose,
  allowPushInvite = true,
}: Readonly<{
  preferences?: boolean
  appointmentFilter?: boolean
  embedded?: boolean
  onClose?: () => void
  allowPushInvite?: boolean
}>) {
  const config = useRuntimeConfig()
  const { session } = useSession()
  return (
    <AccountNotificationRoute
      key={`${session?.subject ?? ''}:${session?.role ?? ''}:${preferences}:${appointmentFilter}`}
      config={config}
      preferences={preferences}
      subject={session?.subject ?? ''}
      role={session?.role ?? null}
      appointmentFilter={appointmentFilter}
      embedded={embedded}
      onClose={onClose}
      allowPushInvite={allowPushInvite}
    />
  )
}
