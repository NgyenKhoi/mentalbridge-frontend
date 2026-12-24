import type { AxiosInstance } from 'axios'

import { ApiError } from '@/api/api-error'
import {
  createCommunityApi,
  type CommunityApi,
} from '@/community/community-api'
import {
  etagSchema,
  profileSchema,
  type VersionedProfile,
} from '@/community/community-contract'
import { z } from 'zod'

export type ProfileAvatarApi = Pick<
  CommunityApi,
  'profile' | 'saveProfile' | 'uploadIntent' | 'finalize'
> & {
  replaceAvatar(
    mediaId: string | null,
    current: VersionedProfile,
  ): Promise<VersionedProfile>
}

export function createProfileAvatarApi(
  client: AxiosInstance,
): ProfileAvatarApi {
  const community = createCommunityApi(client)
  return {
    profile: community.profile,
    saveProfile: community.saveProfile,
    uploadIntent: community.uploadIntent,
    finalize: community.finalize,
    async replaceAvatar(mediaId, current) {
      const response = await client.put(
        '/api/v1/community/profile/avatar',
        { mediaId: z.uuid().nullable().parse(mediaId) },
        { headers: { 'If-Match': etagSchema.parse(current.etag) } },
      )
      const profile = profileSchema.parse(response.data)
      const etag = etagSchema.parse(response.headers.etag)
      if (
        profile.communityProfileId !== current.profile.communityProfileId ||
        etag !== `"${profile.version}"`
      ) {
        throw new ApiError({
          status: 502,
          code: 'COMMUNITY_CONTRACT_MISMATCH',
          message: 'Avatar response identity or version mismatch.',
        })
      }
      return { profile, etag }
    },
  }
}
