import type { AxiosInstance } from 'axios'
import { z } from 'zod'

import { ApiError } from '@/api/api-error'

import {
  discoveryCriteriaSchema,
  discoveryItemSchema,
  discoveryPageSchema,
  type DiscoveryCriteria,
  type DiscoveryItem,
  type DiscoveryPage,
} from './discovery-contract'

const badgeSchema = z.strictObject({
  title: z.string().min(1).max(160),
  credentialType: z.enum(['DEGREE', 'LICENSE', 'CERTIFICATE']),
})
export type DiscoveryBadge = z.infer<typeof badgeSchema>

export interface DiscoveryApi {
  list(criteria: DiscoveryCriteria, cursor?: string): Promise<DiscoveryPage>
  detail(id: string, criteria: DiscoveryCriteria): Promise<DiscoveryItem>
  badges?(id: string): Promise<DiscoveryBadge[]>
}

export function createDiscoveryApi(client: AxiosInstance): DiscoveryApi {
  return {
    async badges(id) {
      const specialistId = z.uuid().parse(id)
      const response = await client.get(
        `/api/v1/specialists/${specialistId}/credential-badges`,
      )
      return z.array(badgeSchema).parse(response.data)
    },
    async list(criteria, cursor) {
      const { limit = 20, ...filters } = discoveryCriteriaSchema.parse(criteria)
      const params = {
        ...filters,
        language: 'vi',
        timezone: 'Asia/Ho_Chi_Minh',
        limit,
        ...(cursor
          ? { cursor: z.string().min(1).max(2048).parse(cursor) }
          : {}),
      }
      return discoveryPageSchema.parse(
        (await client.get('/api/v1/specialists', { params })).data,
      )
    },
    async detail(id, criteria) {
      const expectedId = z.uuid().parse(id)
      const {
        supportArea: _area,
        limit: _limit,
        ...params
      } = discoveryCriteriaSchema.parse({
        ...criteria,
        language: 'vi',
        timezone: 'Asia/Ho_Chi_Minh',
      })
      const item = discoveryItemSchema.parse(
        (
          await client.get(
            `/api/v1/specialists/${encodeURIComponent(expectedId)}`,
            { params },
          )
        ).data,
      )
      if (item.specialistAccountId !== expectedId)
        throw new ApiError({
          code: 'DISCOVERY_CONTRACT_MISMATCH',
          message: 'Public specialist identity mismatch.',
          status: 502,
        })
      return item
    },
  }
}
