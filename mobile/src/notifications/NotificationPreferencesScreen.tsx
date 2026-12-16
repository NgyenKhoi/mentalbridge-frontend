import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Linking,
  StyleSheet,
  Switch,
  View,
} from 'react-native'
import { Text, TextInput } from '@/components/Text'
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated'
import { ApiError } from '@/api/api-error'
import type { MobileRole } from '@/auth/session'
import { useSession } from '@/auth/session-context'
import {
  useMotionProps,
  useRevealProps,
  useStaggerProps,
} from '@/components/motion'
import { PressableScale } from '@/components/PressableScale'
import { Screen } from '@/components/Screen'
import { AppIcon, type AppIconName } from '@/components/AppIcon'
import { NotificationSurface } from './NotificationSurface'
import type { PushApi } from '@/push/push-api'
import { PUSH_STATE_KEY, type PushState } from '@/push/push-constants'
import {
  disablePush,
  enablePush,
  isPushEnabledOnDevice,
} from '@/push/push-registration'
import { colors, radii, spacing, typography } from '@/theme/tokens'
import type { NotificationApi } from './notification-api'
import {
  clockTimeSchema,
  type NotificationPreferences,
  type PreferencePatch,
  specialistPreferencePatchSchema,
  type VersionedPreferences,
} from './notification-contract'
import {
  NotificationButton,
  NotificationIconButton,
  notificationError,
  styles,
} from './notification-ui'

const groupLabels: Record<
  keyof NotificationPreferences['contentGroups'],
  string
> = {
  journalReminder: 'Nhắc viết nhật ký',
  emotionCheckIn: 'Nhắc ghi nhận cảm xúc',
  streakMilestone: 'Cột mốc hoạt động',
  screeningReassessment: 'Sàng lọc lại',
  appointmentMessage: 'Lịch hẹn và tin nhắn',
  resourceSystem: 'Tài nguyên và hệ thống',
  communityInteraction: 'Tương tác cộng đồng',
  supportPlanReminder: 'Kế hoạch hỗ trợ hôm nay',
}
const specialistGroups = [
  'appointmentMessage',
  'resourceSystem',
] as const satisfies readonly (keyof NotificationPreferences['contentGroups'])[]
const specialistGroupLabels: Record<(typeof specialistGroups)[number], string> =
  {
    appointmentMessage: 'Lịch hẹn và tin nhắn',
    resourceSystem: 'Tài khoản và hệ thống',
  }

const toggleDetails: Record<
  string,
  {
    icon: AppIconName
    description?: string
    color?: string
    background?: string
  }
> = {
  'Nhận thông báo': {
    icon: 'bell',
    description: 'Duy trì kết nối và nhắc nhở đúng giờ',
  },
  'Trong ứng dụng': {
    icon: 'phone',
    description: 'Hộp thư và cập nhật trong MentalBridge',
  },
  Email: {
    icon: 'mail',
    description: 'Bản tin, tài nguyên và nhắc lịch hẹn',
    color: '#2E5BC0',
    background: '#EFF4FF',
  },
  'Thông báo đẩy': { icon: 'send', color: '#BE7B22', background: '#FFF8E7' },
  'Nhắc viết nhật ký': { icon: 'book' },
  'Nhắc ghi nhận cảm xúc': {
    icon: 'smile',
    color: '#B84969',
    background: '#FFF0F4',
  },
  'Cột mốc hoạt động': {
    icon: 'award',
    color: '#8061B1',
    background: '#F6F0FF',
  },
  'Sàng lọc lại': {
    icon: 'clipboard',
    color: '#2E5BC0',
    background: '#EFF4FF',
  },
  'Lịch hẹn và tin nhắn': { icon: 'calendar' },
  'Tài nguyên và hệ thống': { icon: 'book' },
  'Tài khoản và hệ thống': { icon: 'user' },
  'Tương tác cộng đồng': { icon: 'chat' },
  'Kế hoạch hỗ trợ hôm nay': { icon: 'clipboard' },
  'Bật giờ yên lặng': {
    icon: 'moon',
    description: 'Tạm ngưng làm phiền trong khung giờ bạn chọn',
  },
  'Email nhắc chăm sóc bản thân': { icon: 'mail' },
  'Email nhắc tài nguyên': { icon: 'book' },
  'Email nhắc lịch hẹn': { icon: 'calendar' },
}

function preferencePatch(
  draft: NotificationPreferences,
  role: MobileRole,
): PreferencePatch {
  if (role === 'SPECIALIST')
    return specialistPreferencePatchSchema.parse({
      notificationsEnabled: draft.notificationsEnabled,
      channels: { inApp: draft.channels.inApp, push: draft.channels.push },
      contentGroups: {
        appointmentMessage: draft.contentGroups.appointmentMessage,
        resourceSystem: draft.contentGroups.resourceSystem,
      },
    })
  return {
    notificationsEnabled: draft.notificationsEnabled,
    channels: draft.channels,
    contentGroups: draft.contentGroups,
    dailyReminderTime: draft.dailyReminderTime,
    quietHours: draft.quietHours,
    email: draft.email,
  }
}
function Toggle({
  label,
  value,
  disabled,
  change,
}: Readonly<{
  label: string
  value: boolean
  disabled: boolean
  change: (value: boolean) => void
}>) {
  const detail = toggleDetails[label]
  const master = label === 'Nhận thông báo'
  // The whole row is the switch for assistive tech; the native Switch stays tappable but is hidden from them.
  return (
    <PressableScale
      accessibilityLabel={label}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => change(!value)}
      style={[
        preferenceStyles.toggle,
        master && preferenceStyles.master,
        disabled && { opacity: 0.5 },
      ]}
    >
      {detail ? (
        <View
          style={[
            preferenceStyles.toggleIcon,
            {
              backgroundColor: master
                ? 'rgba(255,255,255,0.12)'
                : (detail.background ?? '#EDFAF3'),
            },
          ]}
        >
          <AppIcon
            name={detail.icon}
            size={21}
            color={master ? colors.white : (detail.color ?? colors.tealDeep)}
          />
        </View>
      ) : null}
      <View style={preferenceStyles.toggleCopy}>
        <View style={preferenceStyles.toggleTitleRow}>
          <Text
            style={[
              preferenceStyles.toggleLabel,
              master && preferenceStyles.masterLabel,
            ]}
          >
            {master ? 'Bật tất cả thông báo' : label}
          </Text>
          {label === 'Thông báo đẩy' ? (
            <Text style={preferenceStyles.recommended}>Khuyên dùng</Text>
          ) : null}
        </View>
        {detail?.description ? (
          <Text
            style={[
              preferenceStyles.toggleDescription,
              master && preferenceStyles.masterDescription,
            ]}
          >
            {detail.description}
          </Text>
        ) : null}
      </View>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Switch
          accessible={false}
          disabled={disabled}
          value={value}
          onValueChange={change}
          trackColor={{ false: '#D9DEDA', true: '#4BB587' }}
          thumbColor={colors.white}
        />
      </View>
    </PressableScale>
  )
}
type PushLine = 'busy' | 'inApp' | null
// The permission dialog backgrounds the app and the screen can remount around it (focus refetch, route change),
// so the outcome of the last enable tap lives in the query cache, not only in component state.
const LAST_ENABLE_KEY = ['push', 'lastEnable'] as const
const ENABLING_KEY = ['push', 'enabling'] as const
const ENABLE_FRESH_MS = 60_000
type LastEnable = { result: PushState; at: number }
function useCached<T>(key: readonly unknown[]): T | null | undefined {
  return useQuery({
    queryKey: key,
    queryFn: () => null as T | null,
    enabled: false,
  }).data
}
function freshEnable(value: LastEnable | null | undefined) {
  return value && Date.now() - value.at < ENABLE_FRESH_MS
    ? value.result
    : undefined
}
const pushCopy = {
  default:
    'Nhắc nhở và thông báo hiện trên điện thoại, kể cả khi ứng dụng đang đóng.',
  busy: 'Đang bật thông báo đẩy…',
  DENIED:
    'Bạn đã tắt quyền thông báo cho MentalBridge. Hãy bật lại trong Cài đặt của điện thoại.',
  UNAVAILABLE:
    'Thông báo đẩy tạm thời chưa sẵn sàng. Bạn vẫn xem được thông báo trong ứng dụng.',
  inApp: 'Thông báo đẩy cần bật thông báo trong ứng dụng.',
  masterOff: 'Bật “Nhận thông báo” để dùng thông báo đẩy.',
} as const
function PushRow({
  value,
  disabled,
  line,
  state,
  masterOff,
  change,
}: Readonly<{
  value: boolean
  disabled: boolean
  masterOff: boolean
  line: PushLine
  state: PushState | undefined
  change: (value: boolean) => void
}>) {
  const reduceMotion = useReducedMotion()
  const key =
    line ??
    (masterOff
      ? 'masterOff'
      : state === 'DENIED' || state === 'UNAVAILABLE'
        ? state
        : 'default')
  return (
    <View>
      <Toggle
        label="Thông báo đẩy"
        value={value}
        disabled={disabled || line === 'busy'}
        change={change}
      />
      <View accessibilityLiveRegion="polite">
        <Animated.View
          key={key}
          {...(reduceMotion ? {} : { entering: FadeIn.duration(160) })}
          style={preferenceStyles.pushDescription}
        >
          {key === 'busy' && (
            <ActivityIndicator size="small" color={colors.teal} />
          )}
          <Text style={[preferenceStyles.helper, { flex: 1 }]}>
            {pushCopy[key]}
          </Text>
        </Animated.View>
      </View>
      {key === 'DENIED' && (
        <NotificationButton
          label="Mở cài đặt"
          onPress={() => void Linking.openSettings()}
        />
      )}
    </View>
  )
}
function Field({
  label,
  value,
  change,
  disabled,
}: Readonly<{
  label: string
  value: string
  change: (value: string) => void
  disabled: boolean
}>) {
  return (
    <View style={preferenceStyles.field}>
      <Text style={preferenceStyles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={change}
        editable={!disabled}
        autoCapitalize="none"
        autoCorrect={false}
        style={preferenceStyles.input}
      />
    </View>
  )
}
// PrimaryButton look with a press scale; the shared button keeps its opacity dip for the other screens.
function SaveButton({
  label,
  disabled,
  busy,
  onPress,
}: Readonly<{
  label: string
  disabled: boolean
  busy: boolean
  onPress: () => void
}>) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={[saveButton.base, disabled && { opacity: 0.55 }]}
    >
      <Text style={saveButton.label}>{label}</Text>
    </PressableScale>
  )
}
const saveButton = StyleSheet.create({
  base: {
    alignItems: 'center',
    alignSelf: 'stretch',
    backgroundColor: colors.tealDeep,
    borderRadius: radii.pill,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  label: { color: colors.white, fontSize: typography.body, fontWeight: '700' },
})
const timeFieldError = 'Nhập giờ dạng HH:mm, ví dụ 20:00.'
function Reveal({
  step,
  animate,
  children,
}: Readonly<{ step: number; animate: boolean; children: React.ReactNode }>) {
  const motion = useStaggerProps(step, animate)
  return (
    <Animated.View {...motion} style={preferenceStyles.section}>
      {children}
    </Animated.View>
  )
}
// Same HH:mm rule as the quiet hours; the error shows once the field was left or a save was tried, until the value is valid.
function DailyTimeField({
  value,
  timeZone,
  disabled,
  attempted,
  change,
}: Readonly<{
  value: string
  timeZone: string
  disabled: boolean
  attempted: boolean
  change: (value: string) => void
}>) {
  const [focused, setFocused] = useState(false)
  const [touched, setTouched] = useState(false)
  const errorEntering = useMotionProps({ entering: FadeIn.duration(160) })
  const invalid =
    (touched || attempted) && !clockTimeSchema.safeParse(value).success
  return (
    <View
      accessibilityState={{ disabled }}
      style={[preferenceStyles.field, disabled && { opacity: 0.5 }]}
    >
      <Text style={preferenceStyles.fieldLabel}>Giờ nhắc (HH:mm)</Text>
      <TextInput
        accessibilityLabel="Giờ nhắc mỗi ngày"
        value={value}
        onChangeText={change}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false)
          setTouched(true)
        }}
        editable={!disabled}
        accessibilityState={{ disabled }}
        maxLength={5}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="numbers-and-punctuation"
        style={[
          preferenceStyles.input,
          focused && {
            borderColor: colors.teal,
            borderWidth: 2,
            padding: spacing.md - 1,
          },
          invalid && { borderColor: colors.terracotta },
        ]}
      />
      {invalid && (
        <Animated.View {...errorEntering}>
          <Text accessibilityRole="alert" style={styles.body}>
            {timeFieldError}
          </Text>
        </Animated.View>
      )}
      <Text style={preferenceStyles.helper}>
        {`Nhắc viết nhật ký, ghi cảm xúc và kế hoạch hỗ trợ vào giờ này, theo giờ Việt Nam.`}
      </Text>
    </View>
  )
}
function validQuiet(draft: NotificationPreferences) {
  const quiet = draft.quietHours
  if (
    !clockTimeSchema.safeParse(quiet.start).success ||
    !clockTimeSchema.safeParse(quiet.end).success ||
    !clockTimeSchema.safeParse(draft.dailyReminderTime).success ||
    (quiet.enabled && quiet.start === quiet.end)
  )
    return false
  if (
    !clockTimeSchema.safeParse(draft.email.dailyDigestTime).success ||
    !clockTimeSchema.safeParse(draft.email.resourceReminderTime).success
  )
    return false
  try {
    new Intl.DateTimeFormat('vi-VN', { timeZone: quiet.timeZone }).format()
    return true
  } catch {
    return false
  }
}
function PreferenceEditor({
  initial,
  api,
  pushApi,
  role,
  onSaved,
  onReconcile,
  authority,
  animate,
  savedNotice,
  onEntered,
}: Readonly<{
  initial: VersionedPreferences
  api: NotificationApi
  pushApi: PushApi
  role: MobileRole
  onSaved: (value: VersionedPreferences, timeChanged: boolean) => void
  onReconcile: () => Promise<void>
  authority: boolean
  animate: boolean
  savedNotice: string | null
  onEntered: () => void
}>) {
  useEffect(() => onEntered(), [onEntered])
  const reveal = useRevealProps()
  const [draft, setDraft] = useState({
    ...initial.preferences,
    quietHours: {
      ...initial.preferences.quietHours,
      timeZone: 'Asia/Ho_Chi_Minh',
    },
  })
  const [busy, setBusy] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const pending = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const [notice, setNotice] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const [pushLine, setPushLine] = useState<PushLine>(null)
  const [deviceOn, setDeviceOn] = useState(false)
  const lastEnable = useCached<LastEnable>(LAST_ENABLE_KEY)
  const enabling = useCached<boolean>(ENABLING_KEY) === true
  // An enable that finished while this editor was not mounted still turns the draft on.
  const enabledAt =
    freshEnable(lastEnable) === 'ENABLED' ? lastEnable?.at : undefined
  const [appliedAt, setAppliedAt] = useState<number>()
  if (enabledAt && enabledAt !== appliedAt) {
    setAppliedAt(enabledAt)
    setDeviceOn(true)
    setDraft((current) => ({
      ...current,
      channels: { ...current.channels, inApp: true, push: true },
    }))
  }
  // PushBridge writes DENIED here when the system permission was withdrawn.
  const cachedState = useQuery({
    queryKey: PUSH_STATE_KEY,
    queryFn: () => 'OFF' as PushState,
    enabled: false,
  }).data
  // Every PushBridge refresh is the latest word on registration: only ENABLED means this device is registered.
  const [seenState, setSeenState] = useState(cachedState)
  if (cachedState !== seenState) {
    setSeenState(cachedState)
    if (cachedState) setDeviceOn(cachedState === 'ENABLED')
  }
  // The permission dialog and token rotation trigger a PushBridge refresh that writes 'OFF' over the cache
  // while enablePush is in flight, so the outcome of the last tap is kept here and wins over the cache.
  const [enableResult, setEnableResult] = useState<PushState>()
  const recent = freshEnable(lastEnable)
  const pushState =
    enableResult ?? (recent && recent !== 'ENABLED' ? recent : cachedState)
  useEffect(() => {
    void isPushEnabledOnDevice().then((on) => {
      // Only ever raises the flag: a stale false must not undo an enable that finished meanwhile.
      if (on && mounted.current) setDeviceOn(true)
    })
  }, [])
  const pushBusy = pushLine === 'busy' || enabling
  const disabled = busy || !authority
  const changed = JSON.stringify(draft) !== JSON.stringify(initial.preferences)
  const channels =
    role === 'SPECIALIST' ? (['inApp'] as const) : (['inApp', 'email'] as const)
  // No refresh result yet: the SecureStore flag read at mount decides; afterwards only ENABLED counts.
  const pushOn =
    draft.channels.push &&
    deviceOn &&
    (pushState === undefined || pushState === 'ENABLED')
  const changeInApp = (inApp: boolean) => {
    // Turning in-app back on clears the line; turning it off with push on explains why push went off.
    setPushLine(!inApp && pushOn ? 'inApp' : null)
    setDraft({
      ...draft,
      channels: { ...draft.channels, inApp, ...(inApp ? {} : { push: false }) },
    })
  }
  const changePush = async (on: boolean) => {
    setEnableResult(undefined)
    queryClient.setQueryData(LAST_ENABLE_KEY, null)
    if (!on) {
      setPushLine(null)
      setDraft({ ...draft, channels: { ...draft.channels, push: false } })
      return
    }
    setPushLine('busy')
    queryClient.setQueryData(ENABLING_KEY, true)
    const result = await enablePush(pushApi).catch(() => 'UNAVAILABLE' as const)
    queryClient.setQueryData(ENABLING_KEY, false)
    queryClient.setQueryData(PUSH_STATE_KEY, result)
    queryClient.setQueryData(LAST_ENABLE_KEY, { result, at: Date.now() })
    if (!mounted.current) return
    setEnableResult(result === 'ENABLED' ? undefined : result)
    setPushLine(null)
    if (result !== 'ENABLED') return
    setDeviceOn(true)
    // Push fans out from inbox rows, so in-app must be on too.
    setDraft((current) => ({
      ...current,
      channels: { ...current.channels, inApp: true, push: true },
    }))
  }
  const groups =
    role === 'SPECIALIST'
      ? specialistGroups
      : (Object.keys(groupLabels) as (keyof typeof groupLabels)[])
  const save = async () => {
    if (disabled || pushBusy || pending.current || !changed) return
    setAttempted(true)
    if (role === 'USER' && !validQuiet(draft)) {
      setNotice(
        'Nhập giờ theo HH:mm, múi giờ hợp lệ và giờ bắt đầu khác giờ kết thúc khi bật giờ yên lặng.',
      )
      return
    }
    pending.current = true
    setBusy(true)
    setNotice(null)
    try {
      const result = await api.savePreferences(
        preferencePatch(draft, role),
        initial.etag,
      )
      queryClient.setQueryData(LAST_ENABLE_KEY, null)
      if (!result.preferences.channels.push && deviceOn) {
        await disablePush(pushApi)
        queryClient.setQueryData(PUSH_STATE_KEY, 'OFF')
      }
      if (mounted.current)
        onSaved(
          result,
          result.preferences.dailyReminderTime !==
            initial.preferences.dailyReminderTime,
        )
    } catch (error) {
      if (!mounted.current) return
      setNotice(notificationError(error))
      // A timeout may have persisted the update. Read the current version before
      // allowing another write; never silently replay an obsolete replacement.
      if (!(error instanceof ApiError) || error.status !== 422)
        await onReconcile()
    } finally {
      pending.current = false
      if (mounted.current) setBusy(false)
    }
  }
  return (
    <View style={preferenceStyles.editor}>
      {notice && (
        <Text accessibilityRole="alert" style={styles.body}>
          {notice}
        </Text>
      )}
      <Reveal step={0} animate={animate}>
        <Toggle
          label="Nhận thông báo"
          value={draft.notificationsEnabled}
          disabled={disabled}
          change={(notificationsEnabled) =>
            setDraft({ ...draft, notificationsEnabled })
          }
        />
        {!draft.notificationsEnabled && (
          <Text style={styles.muted}>
            Thông báo mới đang tắt. Bạn vẫn xem được lịch sử đã lưu.
          </Text>
        )}
      </Reveal>
      <Reveal step={1} animate={animate}>
        <View style={preferenceStyles.sectionHeading}>
          <Text
            accessibilityRole="header"
            style={preferenceStyles.sectionTitle}
          >
            Kênh nhận thông báo
          </Text>
          <Text style={preferenceStyles.sectionMeta}>
            {channels.length + 1} kênh
          </Text>
        </View>
        <View style={preferenceStyles.card}>
          {channels.map((channel) => (
            <Toggle
              key={channel}
              label={{ inApp: 'Trong ứng dụng', email: 'Email' }[channel]}
              value={draft.channels[channel]}
              disabled={disabled || !draft.notificationsEnabled}
              change={(value) =>
                channel === 'inApp'
                  ? changeInApp(value)
                  : setDraft({
                      ...draft,
                      channels: { ...draft.channels, [channel]: value },
                    })
              }
            />
          ))}
          <PushRow
            value={pushOn}
            disabled={disabled || !draft.notificationsEnabled}
            line={pushBusy ? 'busy' : pushLine}
            masterOff={!draft.notificationsEnabled}
            state={pushState}
            change={(value) => void changePush(value)}
          />
        </View>
      </Reveal>
      <Reveal step={2} animate={animate}>
        <Text accessibilityRole="header" style={preferenceStyles.sectionTitle}>
          Nội dung muốn nhận
        </Text>
        <View style={preferenceStyles.card}>
          {groups.map((group) => (
            <Toggle
              key={group}
              label={
                role === 'SPECIALIST'
                  ? specialistGroupLabels[
                      group as (typeof specialistGroups)[number]
                    ]
                  : groupLabels[group]
              }
              value={draft.contentGroups[group]}
              disabled={disabled || !draft.notificationsEnabled}
              change={(value) =>
                setDraft({
                  ...draft,
                  contentGroups: { ...draft.contentGroups, [group]: value },
                })
              }
            />
          ))}
        </View>
        <Text style={preferenceStyles.helper}>
          Tắt một nhóm áp dụng cho thông báo mới, không xóa lịch sử đã lưu.
        </Text>
      </Reveal>
      {role === 'USER' && (
        <>
          <Reveal step={3} animate={animate}>
            <Text
              accessibilityRole="header"
              style={preferenceStyles.sectionTitle}
            >
              Giờ nhắc mỗi ngày
            </Text>
            <View style={preferenceStyles.formCard}>
              <DailyTimeField
                value={draft.dailyReminderTime}
                timeZone={draft.quietHours.timeZone}
                disabled={disabled || !draft.notificationsEnabled}
                attempted={attempted}
                change={(dailyReminderTime) =>
                  setDraft({ ...draft, dailyReminderTime })
                }
              />
            </View>
          </Reveal>
          <Reveal step={4} animate={animate}>
            <Text
              accessibilityRole="header"
              style={preferenceStyles.sectionTitle}
            >
              Giờ yên lặng
            </Text>
            <View style={preferenceStyles.card}>
              <Toggle
                label="Bật giờ yên lặng"
                value={draft.quietHours.enabled}
                disabled={disabled}
                change={(enabled) =>
                  setDraft({
                    ...draft,
                    quietHours: { ...draft.quietHours, enabled },
                  })
                }
              />
              <View style={preferenceStyles.formInset}>
                {(['start', 'end'] as const).map((field) => (
                  <Field
                    key={field}
                    label={
                      {
                        start: 'Bắt đầu (HH:mm)',
                        end: 'Kết thúc (HH:mm)',
                        timeZone: 'Múi giờ (IANA, ví dụ Asia/Ho_Chi_Minh)',
                      }[field]
                    }
                    value={draft.quietHours[field]}
                    disabled={disabled}
                    change={(value) =>
                      setDraft({
                        ...draft,
                        quietHours: { ...draft.quietHours, [field]: value },
                      })
                    }
                  />
                ))}
                <Text style={preferenceStyles.helper}>
                  Khung giờ có thể đi qua nửa đêm. Hệ thống áp dụng theo múi giờ
                  đã lưu.
                </Text>
              </View>
            </View>
          </Reveal>
          <Reveal step={5} animate={animate}>
            <Text
              accessibilityRole="header"
              style={preferenceStyles.sectionTitle}
            >
              Tùy chọn email
            </Text>
            <View style={preferenceStyles.formCard}>
              <View style={preferenceStyles.cadenceChoices}>
                {(['IMMEDIATE', 'DAILY_DIGEST', 'WEEKLY_DIGEST'] as const).map(
                  (cadence) => (
                    <NotificationButton
                      key={cadence}
                      label={`${draft.email.cadence === cadence ? 'Đang chọn: ' : ''}${{ IMMEDIATE: 'Nhận ngay', DAILY_DIGEST: 'Tổng hợp mỗi ngày', WEEKLY_DIGEST: 'Tổng hợp mỗi tuần' }[cadence]}`}
                      disabled={
                        disabled ||
                        !draft.notificationsEnabled ||
                        !draft.channels.email
                      }
                      compact
                      onPress={() =>
                        setDraft({
                          ...draft,
                          email: { ...draft.email, cadence },
                        })
                      }
                    />
                  ),
                )}
              </View>
              {(
                [
                  'wellbeingDigestEnabled',
                  'resourceRemindersEnabled',
                  'appointmentRemindersEnabled',
                ] as const
              ).map((field) =>
                draft.email[field] === undefined ? null : (
                  <Toggle
                    key={field}
                    label={
                      {
                        wellbeingDigestEnabled: 'Email nhắc chăm sóc bản thân',
                        resourceRemindersEnabled: 'Email nhắc tài nguyên',
                        appointmentRemindersEnabled: 'Email nhắc lịch hẹn',
                      }[field]
                    }
                    value={draft.email[field]}
                    disabled={
                      disabled ||
                      !draft.notificationsEnabled ||
                      !draft.channels.email
                    }
                    change={(value) =>
                      setDraft({
                        ...draft,
                        email: { ...draft.email, [field]: value },
                      })
                    }
                  />
                ),
              )}
              {(['dailyDigestTime', 'resourceReminderTime'] as const).map(
                (field) => (
                  <Field
                    key={field}
                    label={
                      {
                        dailyDigestTime: 'Giờ email tổng hợp (HH:mm)',
                        resourceReminderTime: 'Giờ nhắc tài nguyên (HH:mm)',
                      }[field]
                    }
                    value={draft.email[field]}
                    disabled={disabled}
                    change={(value) =>
                      setDraft({
                        ...draft,
                        email: { ...draft.email, [field]: value },
                      })
                    }
                  />
                ),
              )}
            </View>
          </Reveal>
        </>
      )}
      {/* Reserved slot: the save button must not move under the finger when the status appears. */}
      <View style={{ minHeight: 22 }} accessibilityLiveRegion="polite">
        {savedNotice && !changed && (
          <Animated.View {...reveal}>
            <Text style={styles.body}>{savedNotice}</Text>
          </Animated.View>
        )}
      </View>
      <SaveButton
        label={busy ? 'Đang lưu tùy chọn…' : 'Lưu tùy chọn'}
        disabled={disabled || pushBusy || !changed}
        busy={busy}
        onPress={() => void save()}
      />
    </View>
  )
}
function AccountPreferences({
  api,
  pushApi,
  subject,
  role,
  onBack,
  embedded = false,
  onClose,
}: Readonly<{
  api: NotificationApi
  pushApi: PushApi
  subject: string
  role: MobileRole
  onBack: () => void
  embedded?: boolean
  onClose?: (() => void) | undefined
}>) {
  const client = useQueryClient()
  const key = ['notifications', subject, role, 'preferences'] as const
  const query = useQuery({
    queryKey: key,
    queryFn: () => api.preferences(),
    retry: false,
    staleTime: 0,
    refetchOnMount: 'always',
    // Returning from the push permission dialog is a focus event; a refetch would unmount the editor and drop the draft.
    refetchOnWindowFocus: false,
  })
  const [notice, setNotice] = useState<string | null>(null)
  // The editor remounts on every save; the success line (shown above its save button, never above the viewport)
  // and the entrance state live here.
  const [savedNotice, setSavedNotice] = useState<string | null>(null)
  const [entered, setEntered] = useState(false)
  const markEntered = useCallback(() => setEntered(true), [])
  const reveal = useRevealProps()
  const reconcile = async () => {
    setSavedNotice(null)
    setNotice('Tải lại tùy chọn hiện tại trước khi tiếp tục lưu.')
    await query.refetch()
  }
  return (
    <NotificationSurface
      embedded={embedded}
      header={
        <View style={preferenceStyles.toolbar}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Về thông báo"
            onPress={onBack}
            style={preferenceStyles.backButton}
          >
            <AppIcon name="sliders" size={18} />
            <Text style={preferenceStyles.backLabel}>Về thông báo</Text>
          </PressableScale>
          <View style={preferenceStyles.toolbarActions}>
            <NotificationIconButton
              name="refresh"
              label="Tải lại tùy chọn (bỏ thay đổi chưa lưu)"
              disabled={query.isFetching}
              onPress={() => void query.refetch()}
            />
            {embedded && onClose ? (
              <NotificationIconButton
                name="close"
                label="Đóng thông báo"
                onPress={onClose}
              />
            ) : null}
          </View>
        </View>
      }
    >
      <View style={preferenceStyles.page}>
        <View style={preferenceStyles.intro}>
          <Text accessibilityRole="header" style={preferenceStyles.pageTitle}>
            {role === 'SPECIALIST'
              ? 'Tùy chọn thông báo chuyên môn'
              : 'Nhận thông báo theo ý bạn'}
          </Text>
          <Text style={preferenceStyles.introCopy}>
            {role === 'SPECIALIST'
              ? 'Chọn các cập nhật về lịch hẹn, tin nhắn và tài khoản chuyên gia.'
              : 'Tùy chỉnh nội dung nhắc nhở, kênh nhận và khung giờ yên tĩnh phù hợp với bạn.'}
          </Text>
        </View>
        {notice && (
          <Text accessibilityLiveRegion="polite" style={styles.body}>
            {notice}
          </Text>
        )}
        {query.isFetching && (
          <Animated.View {...reveal}>
            <Text style={styles.muted}>Đang tải tùy chọn…</Text>
          </Animated.View>
        )}
        {query.isError && (
          <Animated.View {...reveal}>
            <Text accessibilityRole="alert" style={styles.body}>
              {notificationError(query.error)}
            </Text>
          </Animated.View>
        )}
        {query.isSuccess && !query.isFetching && (
          <PreferenceEditor
            key={`${subject}:${role}:${query.data.etag}`}
            initial={query.data}
            api={api}
            pushApi={pushApi}
            role={role}
            authority={!query.isFetching}
            onReconcile={reconcile}
            animate={!entered}
            savedNotice={savedNotice}
            onEntered={markEntered}
            onSaved={(value, timeChanged) => {
              client.setQueryData(key, value)
              setNotice(null)
              setSavedNotice(
                timeChanged
                  ? `Đã lưu giờ nhắc ${value.preferences.dailyReminderTime}.`
                  : 'Tùy chọn đã được lưu.',
              )
            }}
          />
        )}
      </View>
    </NotificationSurface>
  )
}
const preferenceStyles = StyleSheet.create({
  page: { gap: 20 },
  intro: { gap: 10, paddingVertical: 8 },
  pageTitle: {
    color: '#16231B',
    fontSize: 25,
    lineHeight: 33,
    fontWeight: '800',
  },
  introCopy: { color: '#667269', fontSize: 15, lineHeight: 23 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: '#EDF1ED',
    gap: 8,
  },
  toolbarActions: { flexDirection: 'row', gap: 8 },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 44,
    borderRadius: 24,
    paddingHorizontal: 14,
    backgroundColor: '#EFF8F2',
    borderWidth: 1,
    borderColor: '#DCEDE1',
  },
  backLabel: { color: colors.tealDeep, fontSize: 14, fontWeight: '600' },
  editor: { gap: 22 },
  section: { gap: 12 },
  sectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  sectionTitle: {
    color: '#52604F',
    fontSize: 12,
    lineHeight: 19,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  sectionMeta: { color: colors.teal, fontSize: 12, fontWeight: '600' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E5EBE6',
    overflow: 'hidden',
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E5EBE6',
    padding: 16,
    gap: 16,
  },
  formInset: { padding: 16, gap: 14 },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 74,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#EDF1EE',
  },
  toggleIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleCopy: { flex: 1, minWidth: 0, gap: 4 },
  toggleTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  toggleLabel: {
    color: '#1C2B22',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
    flexShrink: 1,
  },
  toggleDescription: { color: '#52604F', fontSize: 12, lineHeight: 18 },
  master: {
    backgroundColor: '#1C513C',
    borderRadius: 22,
    borderBottomWidth: 0,
    paddingVertical: 20,
    minHeight: 98,
  },
  masterLabel: {
    color: colors.white,
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '700',
  },
  masterDescription: { color: '#D3E9DB', fontSize: 13, lineHeight: 20 },
  recommended: {
    color: '#8D641D',
    backgroundColor: '#FFF3C9',
    fontSize: 10,
    lineHeight: 16,
    fontWeight: '600',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  pushDescription: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingLeft: 68,
    paddingRight: 16,
    paddingBottom: 16,
  },
  helper: { color: '#52604F', fontSize: 12, lineHeight: 19 },
  field: { gap: 8 },
  fieldLabel: {
    color: colors.inkSoft,
    fontSize: 13,
    lineHeight: 20,
    fontWeight: '600',
  },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#DDE7DF',
    backgroundColor: '#F7FAF8',
    color: colors.ink,
    fontSize: 15,
  },
  cadenceChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
})

export function NotificationPreferencesScreen(
  props: Omit<
    React.ComponentProps<typeof AccountPreferences>,
    'subject' | 'role'
  >,
) {
  const { session } = useSession()
  if (!session)
    return (
      <Screen>
        <Text style={styles.body}>Đăng nhập để đổi tùy chọn.</Text>
      </Screen>
    )
  return (
    <AccountPreferences
      key={`${session.subject}:${session.role}`}
      {...props}
      subject={session.subject}
      role={session.role}
    />
  )
}
