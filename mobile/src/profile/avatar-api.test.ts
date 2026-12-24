import {
  create,
  type AxiosAdapter,
  type InternalAxiosRequestConfig,
} from 'axios'
import { fixtureProfile, fixturePostId } from '@/community/community-fixtures'
import { createProfileAvatarApi } from './avatar-api'

describe('account avatar contract shared with web', () => {
  it('changes only mediaId with the latest profile ETag, including removal', async () => {
    const requests: InternalAxiosRequestConfig[] = []
    const adapter: AxiosAdapter = async (config) => {
      requests.push(config)
      return {
        config,
        status: 200,
        statusText: 'OK',
        headers: { etag: '"1"' },
        data: { ...fixtureProfile.profile, version: 1 },
      }
    }
    const api = createProfileAvatarApi(create({ adapter }))
    await api.replaceAvatar(fixturePostId, fixtureProfile)
    await api.replaceAvatar(null, fixtureProfile)
    expect(
      requests.map((request) => [
        request.method,
        request.url,
        request.headers.get('If-Match'),
        JSON.parse(String(request.data)),
      ]),
    ).toEqual([
      [
        'put',
        '/api/v1/community/profile/avatar',
        '"0"',
        { mediaId: fixturePostId },
      ],
      ['put', '/api/v1/community/profile/avatar', '"0"', { mediaId: null }],
    ])
  })

  it.each(['wrong-owner', 'wrong-version'])(
    'rejects a %s response',
    async (mode) => {
      const adapter: AxiosAdapter = async (config) => ({
        config,
        status: 200,
        statusText: 'OK',
        headers: { etag: mode === 'wrong-version' ? '"5"' : '"0"' },
        data: {
          ...fixtureProfile.profile,
          ...(mode === 'wrong-owner'
            ? { communityProfileId: fixturePostId }
            : {}),
        },
      })
      await expect(
        createProfileAvatarApi(create({ adapter })).replaceAvatar(
          null,
          fixtureProfile,
        ),
      ).rejects.toMatchObject({ code: 'COMMUNITY_CONTRACT_MISMATCH' })
    },
  )
})
