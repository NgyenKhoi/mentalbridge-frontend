import { useRef, useState } from 'react'
import { Modal, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Pressable } from '@/mam/Pressable'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useSession } from '@/auth/session-context'
import { AppIcon } from '@/components/AppIcon'
import { colors, radii } from '@/theme/tokens'
import { NotificationRoute } from './NotificationRoute'
import { USER_TAB_BAR_HEIGHT } from '@/navigation/UserTabBar'

export function NotificationBell({
  unreadCount = 0,
  allowPushInvite = true,
  accessibilityLabel = 'Mở thông báo',
}: Readonly<{
  unreadCount?: number
  allowPushInvite?: boolean
  accessibilityLabel?: string
}>) {
  const { session } = useSession()
  const owner = session ? `${session.subject}:${session.role}` : null
  const [openedFor, setOpenedFor] = useState<string | null>(null)
  const buttonRef = useRef<View>(null)
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const visible = owner !== null && openedFor === owner
  const close = () => {
    setOpenedFor(null)
    buttonRef.current?.focus()
  }
  const panelWidth = Math.min(760, width - insets.left - insets.right)
  const bottom = insets.bottom + USER_TAB_BAR_HEIGHT
  const sheetHeight = Math.max(160, height - insets.top - bottom - 20)

  return (
    <>
      <Pressable
        ref={buttonRef}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={
          unreadCount > 0
            ? `${unreadCount} thông báo chưa đọc`
            : 'Mở bảng thông báo'
        }
        accessibilityState={{ expanded: visible }}
        onPress={() => {
          setOpenedFor(owner)
        }}
        style={({ pressed }) => [styles.bell, pressed && styles.pressed]}
      >
        <AppIcon name="bell" size={22} />
        {unreadCount > 0 ? <View style={styles.dot} /> : null}
      </Pressable>
      {visible ? (
        <Modal
          testID="notification-modal"
          transparent
          statusBarTranslucent
          animationType="slide"
          onRequestClose={close}
          supportedOrientations={['portrait', 'landscape']}
        >
          <View style={styles.overlay}>
            <Pressable
              accessible={false}
              importantForAccessibility="no"
              testID="notification-backdrop"
              onPress={close}
              style={[
                StyleSheet.absoluteFill,
                { bottom, backgroundColor: 'rgba(12, 35, 29, 0.28)' },
              ]}
            />
            <View
              accessibilityViewIsModal
              style={[
                styles.panel,
                {
                  left:
                    insets.left +
                    (width - insets.left - insets.right - panelWidth) / 2,
                  bottom,
                  width: panelWidth,
                  height: sheetHeight,
                },
              ]}
              testID="notification-panel"
            >
              <View style={styles.handle} accessible={false} />
              <NotificationRoute
                embedded
                onClose={close}
                allowPushInvite={allowPushInvite}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  bell: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
  },
  dot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#B63832',
    borderWidth: 2,
    borderColor: colors.surface,
  },
  pressed: { opacity: 0.7 },
  overlay: { flex: 1 },
  panel: {
    position: 'absolute',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
  },
  handle: {
    width: 48,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#DFE4E0',
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 6,
  },
})
