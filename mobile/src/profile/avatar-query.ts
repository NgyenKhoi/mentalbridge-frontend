import { skipToken, useQuery } from '@tanstack/react-query'

import type { ProfileAvatarApi } from './avatar-api'

export const accountAvatarKey = (subject: string) =>
  ['community', subject, 'profile'] as const

export function useAccountAvatar(
  subject: string | undefined,
  api?: Pick<ProfileAvatarApi, 'profile'>,
) {
  return useQuery({
    queryKey: accountAvatarKey(subject ?? ''),
    queryFn: api ? () => api.profile() : skipToken,
    enabled: Boolean(subject && api),
    refetchOnMount: 'always',
    retry: false,
  })
}
