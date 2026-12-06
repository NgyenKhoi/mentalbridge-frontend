import { Stack, usePathname } from 'expo-router'
import { View } from 'react-native'

import { ScreenBottomInsetContext } from '@/components/Screen'
import { mamRouteMode } from '@/mam/core/mam-routes'
import { MamDockHost } from '@/mam/MamDockHost'
import { MamDockSpace } from '@/mam/mam-dock-space'
import { emitMamTouch } from '@/mam/mam-input'
import { isUserTabPath, UserTabBar } from '@/navigation/UserTabBar'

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
          <Stack screenOptions={{ animation: 'none', headerShown: false }} />
          {showTabs && <UserTabBar pathname={pathname} />}
          <MamDockHost />
        </View>
      </MamDockSpace.Provider>
    </ScreenBottomInsetContext.Provider>
  )
}
