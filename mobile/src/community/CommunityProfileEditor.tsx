import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { TextInput } from '@/components/Text'

import { PressableScale } from '@/components/PressableScale'
import { Screen } from '@/components/Screen'
import { Txt } from '@/theme/dashboard'
import { spacing } from '@/theme/tokens'
import { loadCareProfile, type CareProfileApi } from '@/profile/profile-api'
import type { ProfileAvatarApi } from '@/profile/avatar-api'
import { AccountAvatarEditor } from '@/profile/AccountAvatarEditor'
import { communityColors } from './community-theme'

import type { CommunityApi } from './community-api'
import {
  avatarSchema,
  profileWriteSchema,
  type ProfileWrite,
  type VersionedProfile,
} from './community-contract'
import {
  Avatar,
  CommunityButton,
  CommunityHeader,
  CommunityIcon,
  CommunityMessage,
  communityMessage,
  communityStyles as styles,
  communityText,
  Reveal,
  SelectOverlay,
  SkeletonBlock,
  SkeletonGroup,
  StateCard,
  useCommunityAction,
} from './community-ui'

const avatarLabels = {
  LEAF: 'Lá',
  SUNRISE: 'Bình minh',
  WAVE: 'Sóng',
  LOTUS: 'Sen',
  CLOUD: 'Mây',
  SPROUT: 'Mầm',
}

function PresetTile({
  label,
  name,
  preset,
  selected,
  disabled,
  onPress,
}: Readonly<{
  label: string
  name: string
  preset: ProfileWrite['avatarPreset']
  selected: boolean
  disabled: boolean
  onPress: () => void
}>) {
  return (
    <PressableScale
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[local.tile, disabled && styles.disabled]}
    >
      <View style={local.ring}>
        <Avatar
          size={56}
          author={{ displayName: name, avatarPreset: preset, state: 'ACTIVE' }}
        />
        <SelectOverlay selected={selected} style={local.ringOn} />
      </View>
      <Txt
        numberOfLines={2}
        style={[communityText.meta, local.tileLabel, selected && local.strong]}
      >
        {label}
      </Txt>
    </PressableScale>
  )
}

function Saved() {
  return (
    <View accessibilityLiveRegion="polite" style={local.saved}>
      <CommunityIcon name="check-circle-outline" />
      <Txt style={[communityText.body, local.savedText]}>
        Danh tính hiển thị đã được lưu.
      </Txt>
    </View>
  )
}

function ProfileSkeleton({ label }: Readonly<{ label: string }>) {
  return (
    <SkeletonGroup label={label}>
      <View style={local.preview}>
        <SkeletonBlock width={96} height={96} radius={48} />
      </View>
      <SkeletonBlock width="45%" height={16} />
      <SkeletonBlock height={48} />
    </SkeletonGroup>
  )
}

function ProfileForm({
  api,
  initial,
  onSaved,
  onReload,
  accountName,
  avatarApi,
  subject,
}: Readonly<{
  api: CommunityApi
  initial: VersionedProfile | null
  onSaved: () => Promise<void>
  onReload: () => void
  accountName?: string | undefined
  avatarApi?: ProfileAvatarApi | undefined
  subject: string
}>) {
  const [name, setName] = useState(initial?.profile.displayName ?? '')
  const [baseline, setBaseline] = useState(initial)
  const [customIdentity, setCustomIdentity] = useState<boolean | null>(null)
  const [avatar, setAvatar] = useState<ProfileWrite['avatarPreset']>(
    initial?.profile.avatarPreset ?? null,
  )
  const [saved, setSaved] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const action = useCommunityAction()
  const body = { displayName: name.trim(), avatarPreset: avatar }
  const custom =
    customIdentity ?? (!accountName || body.displayName !== accountName)
  return (
    <View style={styles.column}>
      {accountName && (
        <View style={styles.row}>
          <CommunityButton
            variant="secondary"
            selected={!custom}
            label="Dùng thông tin tài khoản"
            disabled={action.busy || photoBusy}
            onPress={() => {
              setName(accountName)
              setAvatar(baseline?.profile.avatarPreset ?? null)
              setCustomIdentity(false)
              setSaved(false)
            }}
          />
          <CommunityButton
            variant="secondary"
            selected={custom}
            label="Tự đặt tên và ảnh"
            disabled={action.busy || photoBusy}
            onPress={() => setCustomIdentity(true)}
          />
        </View>
      )}
      <View style={local.preview}>
        <Avatar
          size={96}
          author={{
            displayName: body.displayName,
            avatarPreset: avatar,
            ...(baseline?.profile.avatarImage
              ? { avatarImage: baseline.profile.avatarImage }
              : {}),
            state: 'ACTIVE',
          }}
        />
      </View>
      <View style={local.field}>
        <Txt style={local.title}>Tên hiển thị cộng đồng</Txt>
        <TextInput
          accessibilityLabel="Tên hiển thị cộng đồng"
          maxLength={80}
          value={name}
          editable={!action.busy && !photoBusy}
          style={local.input}
          onChangeText={(value) => {
            setName(value)
            setCustomIdentity(true)
            setSaved(false)
          }}
        />
        <Txt style={communityText.meta}>
          Tên này hiển thị khi bạn đăng bài có tên. Thay đổi chỉ được lưu khi
          bạn xác nhận bên dưới.
        </Txt>
      </View>
      {custom && avatarApi && baseline && (
        <AccountAvatarEditor
          api={avatarApi}
          subject={subject}
          displayName={body.displayName || baseline.profile.displayName}
          initials={
            Array.from(body.displayName || baseline.profile.displayName)[0] ??
            'M'
          }
          disabled={action.busy}
          onBusyChange={setPhotoBusy}
          onCommitted={(value) => {
            setBaseline(value)
            setAvatar(value.profile.avatarPreset)
            setSaved(false)
          }}
        >
          <Txt style={local.title}>Tự chọn ảnh đại diện</Txt>
        </AccountAvatarEditor>
      )}
      <View style={local.field}>
        <Txt accessibilityRole="header" style={local.title}>
          Biểu tượng
        </Txt>
        <Txt style={communityText.meta}>
          Biểu tượng hiển thị khi bạn chưa dùng ảnh tải lên.
        </Txt>
        <View accessibilityRole="radiogroup" style={local.grid}>
          <PresetTile
            label="Không dùng biểu tượng"
            name={body.displayName}
            preset={null}
            selected={avatar === null}
            disabled={action.busy || photoBusy}
            onPress={() => {
              setAvatar(null)
              setSaved(false)
            }}
          />
          {avatarSchema.options.map((value) => (
            <PresetTile
              key={value}
              label={avatarLabels[value]}
              name={body.displayName}
              preset={value}
              selected={avatar === value}
              disabled={action.busy || photoBusy}
              onPress={() => {
                setAvatar(value)
                setSaved(false)
              }}
            />
          ))}
        </View>
      </View>
      {action.error && (
        <>
          <CommunityMessage>{action.error}</CommunityMessage>
          <CommunityButton
            label="Tải lại danh tính"
            disabled={action.busy || photoBusy}
            onPress={onReload}
          />
        </>
      )}
      {saved && <Saved />}
      <CommunityButton
        large
        variant="primary"
        disabled={
          action.busy ||
          photoBusy ||
          saved ||
          !profileWriteSchema.safeParse(body).success
        }
        label={action.busy ? 'Đang lưu…' : 'Lưu danh tính cộng đồng'}
        onPress={() =>
          void action.run(async () => {
            await api.saveProfile(body, baseline?.etag ?? null)
            setSaved(true)
            await onSaved()
          })
        }
      />
    </View>
  )
}

export function CommunityProfileEditor({
  api,
  subject,
  accountProfile,
  avatarApi,
  onBack,
}: Readonly<{
  api: CommunityApi
  subject: string
  accountProfile?: Pick<CareProfileApi, 'getProfile'>
  avatarApi?: ProfileAvatarApi
  onBack: () => void
}>) {
  const client = useQueryClient()
  const query = useQuery({
    queryKey: ['community', subject, 'profile'],
    queryFn: () => api.profile(),
    staleTime: 0,
  })
  const [generation, setGeneration] = useState(0)
  const [savedMessage, setSavedMessage] = useState(false)
  const account = useQuery({
    queryKey: ['care-profile', subject],
    queryFn: () =>
      accountProfile ? loadCareProfile(accountProfile) : Promise.resolve(null),
    enabled: Boolean(accountProfile),
    retry: false,
    refetchOnMount: 'always',
  })
  const accountName = account.data?.displayName.trim().normalize('NFC')
  const suggestedName = accountName
    ? Array.from(accountName).slice(0, 80).join('').trim()
    : undefined
  const verified = query.isFetchedAfterMount
  return (
    <Screen
      layout="dashboard"
      backgroundColor={communityColors.background}
      header={
        <CommunityHeader
          padded
          title="Danh tính cộng đồng"
          backLabel="Quay lại cộng đồng"
          onBack={onBack}
        />
      }
    >
      <View style={styles.column}>
        <Reveal step={0}>
          <Txt style={communityText.body}>
            Tên và biểu tượng chỉ dành cho cộng đồng, không thay đổi hồ sơ sức
            khỏe hay tài khoản đăng nhập.
          </Txt>
          <Txt style={communityText.meta}>
            Ảnh đại diện dùng chung với tài khoản. Đổi ảnh tại đây cũng cập nhật
            ảnh tài khoản; ảnh không hiển thị khi bạn đăng ẩn danh.
          </Txt>
        </Reveal>
        {savedMessage && <Saved />}
        {accountProfile && account.isError && (
          <>
            <CommunityMessage>
              Chưa tải được tên tài khoản. Bạn vẫn có thể nhập tên hiển thị.
            </CommunityMessage>
            <CommunityButton
              label="Tải lại tên tài khoản"
              onPress={() => void account.refetch()}
            />
          </>
        )}
        {query.isFetching && verified && (
          <ProfileSkeleton label="Đang tải lại danh tính…" />
        )}
        {query.isPending || (!verified && !query.isError) ? (
          <ProfileSkeleton label="Đang tải danh tính…" />
        ) : query.isError ? (
          <>
            <CommunityMessage>{communityMessage(query.error)}</CommunityMessage>
            <CommunityButton
              label="Thử tải lại danh tính"
              onPress={() => void query.refetch()}
            />
          </>
        ) : query.data?.profile.status === 'DELETED' ? (
          <StateCard
            icon="account-off-outline"
            title="Danh tính này không còn hoạt động. Không thể chỉnh sửa."
          />
        ) : (
          <Reveal style={query.isFetching ? { display: 'none' } : undefined}>
            <ProfileForm
              key={generation}
              api={api}
              initial={query.data ?? null}
              accountName={suggestedName}
              subject={subject}
              avatarApi={avatarApi}
              onReload={() => {
                void query
                  .refetch()
                  .then(() => setGeneration((value) => value + 1))
              }}
              onSaved={async () => {
                await client.invalidateQueries({
                  queryKey: ['community', subject],
                })
                setSavedMessage(true)
                setGeneration((value) => value + 1)
              }}
            />
          </Reveal>
        )}
      </View>
    </Screen>
  )
}

const local = StyleSheet.create({
  preview: { alignItems: 'center' },
  field: { gap: spacing.sm },
  title: {
    color: communityColors.ink,
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 22,
  },
  input: {
    backgroundColor: communityColors.soft,
    borderRadius: 14,
    color: communityColors.ink,
    fontSize: 16,
    minHeight: 50,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: { alignItems: 'center', gap: spacing.xs, width: '30%' },
  ring: {
    alignItems: 'center',
    borderRadius: 32,
    height: 64,
    justifyContent: 'center',
    width: 64,
  },
  ringOn: {
    borderColor: communityColors.primaryDeep,
    borderRadius: 32,
    borderWidth: 3,
  },
  tileLabel: { color: communityColors.ink, textAlign: 'center' },
  strong: { fontWeight: '600' },
  saved: {
    alignItems: 'center',
    backgroundColor: communityColors.mint,
    borderRadius: 14,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
  },
  savedText: { color: communityColors.primaryDeep, flex: 1 },
})
