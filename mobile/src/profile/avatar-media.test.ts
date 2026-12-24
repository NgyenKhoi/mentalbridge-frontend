import * as ImagePicker from 'expo-image-picker'
import { ApiError } from '@/api/api-error'
import { fixturePostId } from '@/community/community-fixtures'
import type { ProfileAvatarApi } from './avatar-api'
import {
  avatarMediaTransport,
  uploadAvatar,
  type AvatarUpload,
} from './avatar-media'

let mockFileSize = 250
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }))
jest.mock('expo-file-system', () => ({
  File: class {
    size = mockFileSize
    type = 'image/jpeg'
  },
}))

const file = {
  uri: 'file:///cropped.jpg',
  request: {
    fileName: 'avatar.jpg',
    mediaType: 'IMAGE' as const,
    mimeType: 'image/jpeg',
    sizeBytes: 250,
  },
}
const intent = {
  mediaId: fixturePostId,
  state: 'PENDING' as const,
  version: 0,
  uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
  expiresAt: '2099-01-01T00:00:00Z',
  uploadFields: { signature: 'signed' },
}
function dependencies() {
  const api: ProfileAvatarApi = {
    profile: jest.fn(),
    saveProfile: jest.fn(),
    replaceAvatar: jest.fn(),
    uploadIntent: jest.fn().mockResolvedValue(intent),
    finalize: jest.fn().mockResolvedValue({
      mediaId: fixturePostId,
      mediaType: 'IMAGE',
      state: 'READY',
    }),
  }
  const transport = {
    pick: jest.fn(),
    upload: jest.fn().mockResolvedValue(undefined),
  }
  return { api, transport }
}

describe('avatar selection and resumable upload', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFileSize = 250
  })
  it('uses actual cropped file metadata and image-only square editing', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: file.uri,
          width: 400,
          height: 400,
          fileSize: 99_999_999,
          mimeType: 'image/png',
        },
      ],
    })
    expect(await avatarMediaTransport.pick()).toEqual(file)
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
    })
    mockFileSize = 10_485_761
    await expect(avatarMediaTransport.pick()).rejects.toThrow(
      'AVATAR_INVALID_FILE',
    )
    jest
      .mocked(ImagePicker.launchImageLibraryAsync)
      .mockResolvedValue({ canceled: true, assets: null })
    expect(await avatarMediaTransport.pick()).toBeNull()
  })
  it('retries ambiguous uploads by finalizing the same intent before uploading again', async () => {
    const { api, transport } = dependencies()
    transport.upload.mockRejectedValueOnce(new Error('network'))
    const attempt: AvatarUpload = { file, key: 'stable-key' }
    const signal = new AbortController().signal
    await expect(uploadAvatar(api, transport, attempt, signal)).rejects.toThrow(
      'network',
    )
    await expect(uploadAvatar(api, transport, attempt, signal)).resolves.toBe(
      fixturePostId,
    )
    expect(api.uploadIntent).toHaveBeenCalledTimes(1)
    expect(transport.upload).toHaveBeenCalledTimes(1)
  })
  it('uploads again only when the server confirms missing media; processing remains pending', async () => {
    const { api, transport } = dependencies()
    jest
      .mocked(api.finalize)
      .mockRejectedValueOnce(
        new ApiError({
          status: 409,
          code: 'COMMUNITY_MEDIA_UPLOAD_MISSING',
          message: 'missing',
        }),
      )
      .mockResolvedValueOnce({
        mediaId: fixturePostId,
        mediaType: 'IMAGE',
        state: 'PROCESSING',
        version: 1,
        createdAt: '2026-11-30T00:00:00Z',
        updatedAt: '2026-11-30T00:00:00Z',
      })
    await expect(
      uploadAvatar(
        api,
        transport,
        { file, key: 'key', intent, attempted: true },
        new AbortController().signal,
      ),
    ).rejects.toThrow('AVATAR_PROCESSING')
    expect(transport.upload).toHaveBeenCalledTimes(1)
    expect(api.replaceAvatar).not.toHaveBeenCalled()
  })
  it('does not start an upload after cancellation', async () => {
    const { api, transport } = dependencies()
    const controller = new AbortController()
    controller.abort()
    await expect(
      uploadAvatar(api, transport, { file, key: 'key' }, controller.signal),
    ).rejects.toThrow('AVATAR_CANCELLED')
    expect(api.uploadIntent).not.toHaveBeenCalled()
  })
})
