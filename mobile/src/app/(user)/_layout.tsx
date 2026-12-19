import { Stack, usePathname } from 'expo-router'
import { View } from 'react-native'

import { ScreenBottomInsetContext } from '@/components/Screen'
import { mamRouteMode } from '@/mam/core/mam-routes'
import { MamDockHost } from '@/mam/MamDockHost'
import { MamDockSpace } from '@/mam/mam-dock-space'
import { emitMamTouch } from '@/mam/mam-input'
import { screenFocusListeners } from '@/mam/use-screen-focused'
import { isUserTabPath, UserTabBar } from '@/navigation/UserTabBar'

const STACK_OPTIONS = { animation: 'none', headerShown: false } as const

export default function UserLayout() {
  const pathname = usePathname()
  const showTabs = isUserTabPath(pathname)

  return (
    <ScreenBottomInsetContext.Provider value={!showTabs}>
      <MamDockSpace.Provider value={mamRouteMode(pathname) !== 'hidden'}>
        {/* Mầm sees every touch (idle sleep, gaze, ending a cinematic look) without taking it from the screen. */}
        <View
          style={{ flex: 1 }}
          onTouchStart={({ nativeEvent }) =>
            emitMamTouch({
              x: nativeEvent.pageX,
              y: nativeEvent.pageY,
              start: true,
            })
          }
          onTouchMove={({ nativeEvent }) =>
            emitMamTouch({
              x: nativeEvent.pageX,
              y: nativeEvent.pageY,
              start: false,
            })
          }
        >
          <Stack
            screenOptions={STACK_OPTIONS}
            screenListeners={screenFocusListeners}
          />
          {showTabs && <UserTabBar pathname={pathname} />}
          <MamDockHost />
        </View>
      </MamDockSpace.Provider>
    </ScreenBottomInsetContext.Provider>
  )
}
