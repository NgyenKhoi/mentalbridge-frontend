import { ApiError } from '@/api/api-error'
import {
  uploadWriteSchema,
  type UploadIntent,
} from '@/community/community-contract'

import type { ProfileAvatarApi } from './avatar-api'
import type * as ImagePickerModule from 'expo-image-picker'
import type * as FileSystemModule from 'expo-file-system'
import type * as CommunityMediaModule from '@/community/community-media'

type CommunityMediaTransport = CommunityMediaModule.CommunityMediaTransport
type SelectedMedia = CommunityMediaModule.SelectedMedia

export const avatarMediaTransport: CommunityMediaTransport = {
  async upload(file, intent, signal) {
    // Load native media modules only after an explicit photo action.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nativeMedia: typeof CommunityMediaModule = require('@/community/community-media')
    const { communityMediaTransport } = nativeMedia
    return communityMediaTransport.upload(file, intent, signal)
  },
  async pick() {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ImagePicker: typeof ImagePickerModule = require('expo-image-picker')
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
    })
    if (result.canceled) return null
    const asset = result.assets[0]
    if (!asset) throw new Error('AVATAR_INVALID_FILE')
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nativeFileSystem: typeof FileSystemModule = require('expo-file-system')
    const { File } = nativeFileSystem
    const file = new File(asset.uri)
    const mimeType = file.type || asset.mimeType
    const extensions: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    }
    const extension = mimeType ? extensions[mimeType] : undefined
    if (!extension) throw new Error('AVATAR_INVALID_FILE')
    const parsed = uploadWriteSchema.safeParse({
      fileName: `avatar.${extension}`,
      mediaType: 'IMAGE',
      mimeType,
      sizeBytes: file.size,
    })
    if (!parsed.success) throw new Error('AVATAR_INVALID_FILE')
    return { uri: asset.uri, request: parsed.data }
  },
}

export type AvatarUpload = {
  file: SelectedMedia
  key: string
  intent?: UploadIntent
  attempted?: boolean
}

// Reuse the same upload intent after an ambiguous provider response, as on web.
export async function uploadAvatar(
  api: ProfileAvatarApi,
  transport: CommunityMediaTransport,
  attempt: AvatarUpload,
  signal: AbortSignal,
): Promise<string> {
  const active = () => {
    if (signal.aborted) throw new Error('AVATAR_CANCELLED')
  }
  const ready = (record: Awaited<ReturnType<ProfileAvatarApi['finalize']>>) => {
    if (
      record.mediaId !== attempt.intent?.mediaId ||
      record.mediaType !== 'IMAGE'
    )
      throw new Error('AVATAR_INVALID_FILE')
    if (record.state === 'PENDING' || record.state === 'PROCESSING')
      throw new Error('AVATAR_PROCESSING')
    if (record.state !== 'READY') throw new Error('AVATAR_INVALID_FILE')
    return record.mediaId
  }
  active()
  attempt.intent ??= await api.uploadIntent(attempt.file.request, attempt.key)
  active()
  if (attempt.attempted) {
    try {
      const record = await api.finalize(attempt.intent.mediaId)
      active()
      return ready(record)
    } catch (cause) {
      if (
        !(cause instanceof ApiError) ||
        cause.code !== 'COMMUNITY_MEDIA_UPLOAD_MISSING'
      )
        throw cause
    }
  }
  active()
  attempt.attempted = true
  await transport.upload(attempt.file, attempt.intent, signal)
  active()
  const record = await api.finalize(attempt.intent.mediaId)
  active()
  return ready(record)
}
