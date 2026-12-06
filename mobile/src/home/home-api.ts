import type { AxiosInstance } from 'axios'

import { homeNextStepSchema, type HomeNextStep } from './home-contract'

export interface HomeApi {
  getNextStep(timeZone?: string, signal?: AbortSignal): Promise<HomeNextStep>
}

export function createHomeApi(client: AxiosInstance): HomeApi {
  return {
    async getNextStep(timeZone, signal) {
      const response = await client.get('/api/v1/home-next-step', {
        params: timeZone ? { timezone: timeZone } : undefined,
        ...(signal ? { signal } : {}),
      })
      return homeNextStepSchema.parse(response.data)
    },
  }
}
