import { Image } from 'react-native'

const sources = {
  chart: require('../../assets/home-shortcuts/analytics.png'),
  home: require('../../assets/icons/home.png'),
  clipboard: require('../../assets/icons/clipboard.png'),
  book: require('../../assets/icons/book.png'),
  plus: require('../../assets/icons/plus.png'),
  user: require('../../assets/icons/user.png'),
  calendar: require('../../assets/icons/calendar.png'),
  chat: require('../../assets/icons/chat.png'),
  video: require('../../assets/icons/video.png'),
  swap: require('../../assets/icons/swap.png'),
  close: require('../../assets/icons/close.png'),
  back: require('../../assets/icons/back.png'),
  chevron: require('../../assets/icons/chevron.png'),
  refresh: require('../../assets/icons/refresh.png'),
  lock: require('../../assets/icons/lock.png'),
  headphones: require('../../assets/icons/headphones.png'),
  bell: require('../../assets/icons/bell.png'),
  sliders: require('../../assets/icons/sliders.png'),
  phone: require('../../assets/icons/phone.png'),
  smile: require('../../assets/icons/smile.png'),
  clock: require('../../assets/icons/clock.png'),
  check: require('../../assets/icons/check.png'),
  mail: require('../../assets/icons/mail.png'),
  send: require('../../assets/icons/send.png'),
  moon: require('../../assets/icons/moon.png'),
  award: require('../../assets/icons/award.png'),
} as const

export type AppIconName = keyof typeof sources

export function AppIcon({
  name,
  size = 24,
  color = '#1E4A43',
}: Readonly<{ name: AppIconName; size?: number; color?: string }>) {
  return (
    <Image
      accessible={false}
      source={sources[name]}
      resizeMode="contain"
      style={{ width: size, height: size, tintColor: color }}
    />
  )
}
