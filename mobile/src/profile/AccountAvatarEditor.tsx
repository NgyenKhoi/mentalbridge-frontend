import { useQueryClient } from '@tanstack/react-query'
import { randomUUID } from 'expo-crypto'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { Text } from '@/components/Text'
import { Pressable } from '@/mam/Pressable'

import { ApiError } from '@/api/api-error'
import type { VersionedProfile } from '@/community/community-contract'
import type { CommunityMediaTransport } from '@/community/community-media'
import { AppIcon } from '@/components/AppIcon'
import { colors, radii, spacing } from '@/theme/tokens'

import type { ProfileAvatarApi } from './avatar-api'
import {
  avatarMediaTransport,
  uploadAvatar,
  type AvatarUpload,
} from './avatar-media'
import { AccountAvatarImage } from './AccountAvatarImage'
import { accountAvatarKey, useAccountAvatar } from './avatar-query'

export function AccountAvatarEditor({
  api,
  subject,
  displayName,
  initials,
  children,
  transport = avatarMediaTransport,
  onCommitted,
  onBusyChange,
  disabled: disabledByParent = false,
}: Readonly<{
  api: ProfileAvatarApi
  subject: string
  displayName: string
  initials: string
  children: ReactNode
  transport?: CommunityMediaTransport
  onCommitted?: (value: VersionedProfile) => void
  onBusyChange?: (busy: boolean) => void
  disabled?: boolean
}>) {
  const query = useAccountAvatar(subject, api)
  const cache = useQueryClient()
  const alive = useRef(true)
  const controller = useRef(new AbortController())
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState<AvatarUpload | null>(null)
  const [message, setMessage] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [stale, setStale] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  useEffect(() => {
    onBusyChange?.(busy)
  }, [busy, onBusyChange])
  useEffect(() => () => onBusyChange?.(false), [onBusyChange])
  useEffect(() => {
    alive.current = true
    controller.current = new AbortController()
    return () => {
      alive.current = false
      controller.current.abort()
    }
  }, [])
  const current = query.data
  const restricted =
    query.isError &&
    query.error instanceof ApiError &&
    [401, 403].includes(query.error.status ?? 0)
  const photo =
    !restricted && current?.profile.status === 'ACTIVE'
      ? current.profile.avatarImage?.url
      : undefined
  const disabled =
    disabledByParent ||
    busy ||
    !query.isSuccess ||
    current?.profile.status === 'DELETED'
  const committed = (value: VersionedProfile) => {
    cache.setQueryData(accountAvatarKey(subject), value)
    void cache.invalidateQueries({
      queryKey: ['community', subject],
      refetchType: 'none',
    })
    onCommitted?.(value)
  }
  async function pick() {
    if (lock.current || disabled) return
    lock.current = true
    setBusy(true)
    try {
      const file = await transport.pick()
      if (!file || !alive.current) return
      setAttempt({ file, key: randomUUID() })
      setInvalid(false)
      setConfirmRemove(false)
      setMessage('Ảnh chưa được lưu. Chọn Lưu ảnh để cập nhật.')
    } catch {
      if (alive.current)
        setMessage(
          'Chọn ảnh JPEG, PNG hoặc WebP tối đa 10 MiB. Bạn có thể thử lại.',
        )
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }
  async function save(remove = false) {
    const selected = attempt
    if (lock.current || disabled || stale || (!remove && (!attempt || invalid)))
      return
    if (!remove && !selected) return
    lock.current = true
    setBusy(true)
    setMessage('')
    try {
      let owner = current
      if (!owner) {
        const name =
          Array.from(displayName.trim().normalize('NFC'))
            .slice(0, 80)
            .join('')
            .trim() || 'Bạn'
        owner = await api.saveProfile(
          { displayName: name, avatarPreset: null },
          null,
        )
        if (!alive.current) return
        committed(owner)
      }
      const mediaId =
        selected && !remove
          ? await uploadAvatar(
              api,
              transport,
              selected,
              controller.current.signal,
            )
          : null
      if (!alive.current) return
      const saved = await api.replaceAvatar(mediaId, owner)
      if (!alive.current) return
      committed(saved)
      setAttempt(null)
      setConfirmRemove(false)
      setMessage(remove ? 'Đã gỡ ảnh đại diện.' : 'Đã lưu ảnh đại diện.')
    } catch (error) {
      if (!alive.current) return
      if (error instanceof ApiError && error.status === 412) {
        setStale(true)
        setMessage(
          'Ảnh vừa thay đổi ở nơi khác. Tải lại thông tin rồi kiểm tra trước khi lưu; ảnh bạn chọn vẫn được giữ.',
        )
      } else if (
        error instanceof Error &&
        error.message === 'AVATAR_PROCESSING'
      ) {
        setMessage(
          'Ảnh đang được kiểm tra. Chờ một chút rồi chọn Lưu ảnh để kiểm tra lại.',
        )
      } else if (
        error instanceof Error &&
        ['AVATAR_INVALID_FILE', 'UPLOAD_EXPIRED'].includes(error.message)
      ) {
        setInvalid(true)
        setMessage(
          'Ảnh chưa thể sử dụng. Hãy chọn một ảnh khác; ảnh đã lưu vẫn được giữ.',
        )
      } else {
        setMessage(
          remove
            ? 'Chưa gỡ được ảnh. Bạn có thể thử lại.'
            : 'Chưa lưu được ảnh. Lựa chọn của bạn vẫn được giữ để thử lại.',
        )
      }
    } finally {
      lock.current = false
      if (alive.current) setBusy(false)
    }
  }
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <AccountAvatarImage
          key={`${query.dataUpdatedAt}:${attempt?.key ?? ''}`}
          uri={attempt?.file.uri ?? photo}
          initials={initials}
        />
        <View style={styles.grow}>{children}</View>
      </View>
      <Text style={styles.caption}>
        Ảnh dùng chung với tài khoản và cộng đồng; không hiển thị khi đăng ẩn
        danh.
      </Text>
      {query.isPending ? (
        <ActivityIndicator
          accessibilityLabel="Đang tải ảnh đại diện"
          color={colors.tealDeep}
        />
      ) : query.isError ? (
        <Text accessibilityLiveRegion="polite" style={styles.caption}>
          Chưa tải được ảnh đại diện. Thông tin cá nhân vẫn được giữ.
        </Text>
      ) : null}
      <View style={styles.actions}>
        <AvatarAction
          label={attempt ? 'Chọn ảnh khác' : 'Đổi ảnh đại diện'}
          onPress={() => void pick()}
          off={disabled}
        />
        {attempt ? (
          <>
            <AvatarAction
              label={busy ? 'Đang lưu ảnh…' : 'Lưu ảnh'}
              onPress={() => void save()}
              off={disabled || invalid || stale}
              primary
            />
            <AvatarAction
              label="Hủy chọn ảnh"
              onPress={() => {
                setAttempt(null)
                setInvalid(false)
                setMessage('')
              }}
              off={busy}
            />
          </>
        ) : photo ? (
          <AvatarAction
            label="Gỡ ảnh tải lên"
            onPress={() => setConfirmRemove(true)}
            off={disabled}
          />
        ) : null}
        <AvatarAction
          label="Tải lại ảnh"
          onPress={() => {
            void query.refetch().then((result) => {
              if (alive.current && result.isSuccess) {
                setStale(false)
                setMessage('Đã tải ảnh mới nhất. Kiểm tra lại trước khi lưu.')
              }
            })
          }}
          off={busy}
        />
      </View>
      {confirmRemove ? (
        <View style={styles.confirm}>
          <Text style={styles.caption}>
            Gỡ ảnh đại diện hiện tại? Hồ sơ và bài viết của bạn được giữ nguyên.
          </Text>
          <View style={styles.actions}>
            <AvatarAction
              label="Xác nhận gỡ ảnh"
              onPress={() => void save(true)}
              off={disabled || stale}
            />
            <AvatarAction
              label="Giữ ảnh"
              onPress={() => setConfirmRemove(false)}
              off={busy}
            />
          </View>
        </View>
      ) : null}
      {busy ? (
        <View style={styles.status}>
          <AppIcon name="clock" size={16} />
          <Text style={styles.caption}>Đang xử lý ảnh…</Text>
        </View>
      ) : null}
      {message ? (
        <Text accessibilityLiveRegion="polite" style={styles.caption}>
          {message}
        </Text>
      ) : null}
    </View>
  )
}

function AvatarAction({
  label,
  onPress,
  off = false,
  primary = false,
}: Readonly<{
  label: string
  onPress: () => void
  off?: boolean
  primary?: boolean
}>) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={onPress}
      style={[styles.button, primary && styles.primary, off && styles.disabled]}
    >
      <Text style={[styles.buttonText, primary && styles.primaryText]}>
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  heading: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1, minWidth: 0 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  button: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.tealPale,
    borderRadius: radii.control,
  },
  buttonText: { color: colors.tealDeep, fontSize: 13, fontWeight: '600' },
  primary: { backgroundColor: colors.tealDeep },
  primaryText: { color: colors.white },
  disabled: { opacity: 0.5 },
  caption: { color: colors.inkSoft, fontSize: 12, lineHeight: 18 },
  confirm: {
    padding: spacing.sm,
    backgroundColor: colors.tealPale,
    borderRadius: radii.control,
    gap: spacing.sm,
  },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
})
