// Mobile has no BFF: each page hook of Mầm assist reads and writes through the same backend endpoints the web BFF
// routes forward to, using the app's own API clients (appointments, discovery, support plan, resources, emotion).
import type { AxiosInstance } from 'axios'
import { useMemo } from 'react'
import { z } from 'zod'

import { createApiClient } from '@/api/api-client'
import { createAppointmentApi } from '@/appointments/appointment-api'
import type {
  Appointment,
  AppointmentList,
  CreditAccount,
  RequestAppointment,
} from '@/appointments/appointment-contract'
import { useOptionalRuntimeConfig } from '@/config/runtime-config-context'
import { createDiscoveryApi } from '@/discovery/discovery-api'
import type {
  DiscoveryCriteria,
  DiscoveryItem,
  DiscoveryPage,
} from '@/discovery/discovery-contract'
import { createEmotionApi } from '@/emotion/emotion-api'
import type { EmotionCheckIn } from '@/emotion/emotion-contract'
import { createResourceApi } from '@/resources/resource-api'
import type { ResourceSummary } from '@/resources/resource-contract'
import { secureCredentialStore } from '@/security/credential-store'
import { createSupportPlanActionApi } from '@/support-plan/support-plan-action-api'
import type {
  ActionOccurrenceList,
  CanonicalSupportPlan,
} from '@/support-plan/support-plan-action-contract'

import { useMamAccountId } from '../mam-account'

// `GET /api/v1/appointments/{id}/rating` answers 404 until the user has rated; `PUT` sends only `{ rating }`.
const ratingSchema = z.looseObject({
  appointmentId: z.uuid(),
  rating: z.number().int().min(1).max(5),
  version: z.number().int().nonnegative(),
})
// Only the id of the newest support evaluation is read (it ranks the specialists by the screened support area).
const evaluationsSchema = z.looseObject({
  items: z.array(z.looseObject({ supportEvaluationId: z.uuid() })),
})

export type AssistApi = Readonly<{
  credits: () => Promise<CreditAccount>
  appointments: () => Promise<AppointmentList>
  request: (
    body: RequestAppointment,
    key: string,
    version?: number,
  ) => Promise<Appointment>
  rating: (appointmentId: string) => Promise<unknown>
  saveRating: (appointmentId: string, rating: number) => Promise<unknown>
  specialists: (criteria: DiscoveryCriteria) => Promise<DiscoveryPage>
  specialist: (
    id: string,
    criteria: DiscoveryCriteria,
  ) => Promise<DiscoveryItem>
  /** The newest support evaluation of the user; undefined when there is none. */
  latestEvaluationId: () => Promise<string | undefined>
  /** One page of published resources (limit 100, vi-VN); throws when the catalogue is unavailable. */
  resources: () => Promise<readonly ResourceSummary[]>
  /** Today's emotion level only (404 when there is no check-in). */
  emotion: (localDate: string) => Promise<EmotionCheckIn['emotion']>
  currentPlan: () => Promise<CanonicalSupportPlan>
  occurrences: (from: string, through: string) => Promise<ActionOccurrenceList>
}>

export function createAssistApi(
  client: AxiosInstance,
  subject: string,
): AssistApi {
  const appointments = createAppointmentApi(client, subject)
  const discovery = createDiscoveryApi(client)
  const plan = createSupportPlanActionApi(client)
  const resources = createResourceApi(client)
  const emotion = createEmotionApi(client)
  const ratingPath = (id: string) =>
    `/api/v1/appointments/${encodeURIComponent(z.uuid().parse(id))}/rating`
  return {
    credits: () => appointments.credits(),
    appointments: () => appointments.list(),
    request: (body, key, version) => appointments.request(body, key, version),
    rating: async (id) =>
      ratingSchema.parse((await client.get(ratingPath(id))).data),
    saveRating: async (id, rating) =>
      ratingSchema.parse(
        (
          await client.put(ratingPath(id), {
            rating: z.number().int().min(1).max(5).parse(rating),
          })
        ).data,
      ),
    specialists: (criteria) => discovery.list(criteria),
    specialist: (id, criteria) => discovery.detail(id, criteria),
    latestEvaluationId: async () =>
      evaluationsSchema.parse(
        (
          await client.get('/api/v1/support-evaluations', {
            params: { limit: 10 },
          })
        ).data,
      ).items[0]?.supportEvaluationId,
    resources: async () => {
      const catalogue = await resources.listResources({
        locale: 'vi-VN',
        limit: 100,
      })
      if (catalogue.fallback === 'unavailable') throw new Error('unavailable')
      return catalogue.data
    },
    emotion: async (localDate) => (await emotion.getCheckIn(localDate)).emotion,
    currentPlan: () => plan.getCurrent(),
    occurrences: (from, through) => plan.getOccurrences(from, through),
  }
}

/** The signed-in USER's assist API; null until the dock host knows the account (or without a runtime config). */
export function useAssistApi(): AssistApi | null {
  const config = useOptionalRuntimeConfig()
  const accountId = useMamAccountId()
  return useMemo(
    () =>
      config && accountId
        ? createAssistApi(
            createApiClient({
              config,
              getBearerToken: () => secureCredentialStore.getAccessToken(),
            }),
            accountId,
          )
        : null,
    [config, accountId],
  )
}
