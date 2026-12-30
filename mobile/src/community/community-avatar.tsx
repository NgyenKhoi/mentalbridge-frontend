import { VIETNAM_TIME_ZONE } from '@/config/timezone'
import { useState } from 'react'
import { Image, StyleSheet, View, type ViewStyle } from 'react-native'

import { Txt } from '@/theme/dashboard'

import { CommunityIcon, type IconName } from './community-primitives'
import { communityAvatarTints, communityColors } from './community-theme'

export type AvatarAuthor = Readonly<{
  displayName: string
  avatarPreset: string | null
  avatarImage?: Readonly<{ url: string }> | undefined
  state: 'ACTIVE' | 'DELETED' | 'ANONYMOUS'
}>

const presets: Record<
  string,
  {
    icon: IconName
    tint: (typeof communityAvatarTints)[keyof typeof communityAvatarTints]
  }
> = {
  LEAF: { icon: 'leaf', tint: communityAvatarTints.green },
  SPROUT: { icon: 'sprout', tint: communityAvatarTints.green },
  SUNRISE: { icon: 'weather-sunset-up', tint: communityAvatarTints.sun },
  WAVE: { icon: 'waves', tint: communityAvatarTints.blue },
  CLOUD: { icon: 'weather-cloudy', tint: communityAvatarTints.blue },
  LOTUS: { icon: 'spa-outline', tint: communityAvatarTints.rose },
}

/** Decorative circle; the name beside it is the label. `author` undefined shows a neutral person. */
export function Avatar({
  author,
  size = 40,
  group = false,
}: Readonly<{
  author?: AvatarAuthor | undefined
  size?: number
  /** Chat group: group glyph on a soft surface. */
  group?: boolean
}>) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const image = author?.state === 'ACTIVE' ? author.avatarImage : undefined
  const failed = Boolean(image && failedUrl === image.url)
  const preset = author?.avatarPreset ? presets[author.avatarPreset] : undefined
  const glyph = Math.round(size * 0.55)
  const variant = group
    ? 'group'
    : author?.state === 'ANONYMOUS'
      ? 'anonymous'
      : author?.state === 'DELETED'
        ? 'deleted'
        : image && !failed
          ? 'image'
          : preset
            ? 'preset'
            : author
              ? 'initial'
              : 'neutral'
  const box: ViewStyle = { width: size, height: size, borderRadius: size / 2 }
  return (
    <View
      testID={`community-avatar-${variant}`}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[
        avatar.base,
        box,
        variant === 'anonymous' && avatar.anonymous,
        variant === 'group' && { backgroundColor: communityColors.soft },
        variant === 'deleted' && {
          backgroundColor: communityAvatarTints.deleted.background,
        },
        (variant === 'initial' || variant === 'neutral') && {
          backgroundColor: communityColors.mint,
        },
        variant === 'preset' &&
          preset && { backgroundColor: preset.tint.background },
      ]}
    >
      {variant === 'image' && image ? (
        <Image
          testID="community-avatar-photo"
          source={{ uri: image.url }}
          style={{ width: size, height: size }}
          onError={() => setFailedUrl(image.url)}
        />
      ) : variant === 'preset' && preset ? (
        <CommunityIcon
          name={preset.icon}
          size={glyph}
          color={preset.tint.icon}
        />
      ) : variant === 'anonymous' ? (
        <CommunityIcon
          name="incognito"
          size={glyph}
          color={communityColors.lavender}
        />
      ) : variant === 'group' ? (
        <CommunityIcon name="account-group-outline" size={glyph} />
      ) : variant === 'deleted' ? (
        <Txt
          style={[avatar.letter, { color: communityAvatarTints.deleted.icon }]}
        >
          —
        </Txt>
      ) : variant === 'initial' ? (
        <Txt style={[avatar.letter, { fontSize: Math.round(size * 0.42) }]}>
          {Array.from(author?.displayName.trim() ?? '')[0]?.toUpperCase() ??
            '?'}
        </Txt>
      ) : (
        <CommunityIcon name="account-outline" size={glyph} />
      )}
    </View>
  )
}

const avatar = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  anonymous: {
    backgroundColor: communityColors.lavenderPale,
    borderColor: communityColors.lavender,
    borderStyle: 'dashed',
    borderWidth: 1,
  },
  letter: {
    color: communityColors.primaryDeep,
    fontWeight: '700',
    fontSize: 16,
  },
})

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  timeZone: VIETNAM_TIME_ZONE,
})
export function relativeTime(iso: string, now = Date.now()) {
  const at = Date.parse(iso)
  if (Number.isNaN(at)) return ''
  const minutes = Math.floor(Math.max(0, now - at) / 60000)
  if (minutes < 1) return 'Vừa xong'
  if (minutes < 60) return `${minutes} phút trước`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} giờ trước`
  const days = Math.floor(hours / 24)
  return days < 7 ? `${days} ngày trước` : dateFormat.format(at)
}
