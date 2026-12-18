import type { AxiosInstance } from 'axios'

import {
  anonymousSessionClaimSchema,
  type AnonymousSessionClaim,
} from './anonymous-claim-contract'

export interface AnonymousClaimApi {
  claim(sessionId: string, sessionToken: string): Promise<AnonymousSessionClaim>
}

export function createAnonymousClaimApi(
  client: AxiosInstance,
): AnonymousClaimApi {
  return {
    async claim(sessionId, sessionToken) {
      const response = await client.post(
        '/api/v1/screening-episodes/anonymous-session-claims',
        { sessionId },
        { headers: { 'X-Anonymous-Session-Token': sessionToken } },
      )
      return anonymousSessionClaimSchema.parse(response.data)
    },
  }
}
