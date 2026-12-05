import type { ProfileAvatarApi } from './avatar-api'
import { useAccountAvatar } from './avatar-query'
import { AccountAvatarImage } from './AccountAvatarImage'

export function OwnAccountAvatar({
  subject,
  api,
  initials,
}: Readonly<{
  subject: string | undefined
  api: Pick<ProfileAvatarApi, 'profile'>
  initials: string
}>) {
  const query = useAccountAvatar(subject, api)
  const profile = query.isSuccess ? query.data?.profile : undefined
  return (
    <AccountAvatarImage
      key={`${subject}:${query.dataUpdatedAt}`}
      uri={profile?.status === 'ACTIVE' ? profile.avatarImage?.url : undefined}
      initials={initials}
      size={42}
    />
  )
}
