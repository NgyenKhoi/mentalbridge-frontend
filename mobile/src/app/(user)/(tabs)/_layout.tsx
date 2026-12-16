import { Tabs } from 'expo-router'

import { screenFocusListeners } from '@/mam/use-screen-focused'

// Constants: a new object on each render would re-render the navigator.
// No freeze: react-freeze unfreezes through Suspense, which re-renders the whole tab tree on every switch (measured
// 0.3–3 s JS per switch on a Redmi). Hidden tabs already stop their timers on blur, so they stay idle without it.
const SCREEN_OPTIONS = { headerShown: false, freezeOnBlur: false }
const noTabBar = () => null

// The five main screens stay mounted and attached while hidden, so switching tabs does not rebuild them.
// detachInactiveScreens={false}: Android otherwise detaches and re-lays out the whole native tree (~700 ms main thread).
// UserTabBar is drawn by the (user) layout, so this navigator renders no bar of its own.
export default function UserTabsLayout() {
  return (
    <Tabs
      detachInactiveScreens={false}
      backBehavior="history"
      tabBar={noTabBar}
      screenOptions={SCREEN_OPTIONS}
      screenListeners={screenFocusListeners}
    />
  )
}
