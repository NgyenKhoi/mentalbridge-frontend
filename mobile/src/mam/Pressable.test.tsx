import { fireEvent, render, screen } from '@testing-library/react-native'
import { createRef } from 'react'
import type { View } from 'react-native'
import { Pressable as NativePressable } from 'react-native'
import { Text } from '@/components/Text'

import { Pressable } from './Pressable'

const props = {
  testID: 'press',
  accessibilityRole: 'button' as const,
  accessibilityLabel: 'Mở',
  accessibilityState: { selected: true },
  hitSlop: { top: 4, left: 4, right: 4, bottom: 4 },
  android_ripple: { color: '#abc', borderless: true },
  style: { padding: 3 },
  onPress: () => undefined,
  onLongPress: () => undefined,
  delayLongPress: 300,
}

describe('house Pressable is a drop-in for the react-native one', () => {
  it('renders the same tree for the same props, children and function style', async () => {
    const mine = await render(
      <Pressable {...props}>
        <Text>nội dung</Text>
      </Pressable>,
    )
    const own = JSON.stringify(mine.toJSON())
    await mine.unmount()
    const native = await render(
      <NativePressable {...props}>
        <Text>nội dung</Text>
      </NativePressable>,
    )
    expect(own).toBe(JSON.stringify(native.toJSON()))
  })

  it('hands a style function and a children function the pressed state, like the native one', async () => {
    const style = jest.fn(({ pressed }: { pressed: boolean }) => ({
      opacity: pressed ? 0.5 : 1,
    }))
    await render(
      <Pressable testID="press" onPress={() => undefined} style={style}>
        {({ pressed }) => <Text>{pressed ? 'giữ' : 'nhả'}</Text>}
      </Pressable>,
    )
    expect(screen.getByText('nhả')).toBeOnTheScreen()
    expect(style).toHaveBeenCalledWith({ pressed: false })
  })

  it('forwards the ref (object and callback) and keeps handlers working', async () => {
    const object = createRef<View>()
    const callback = jest.fn()
    const onPress = jest.fn()
    const onLongPress = jest.fn()
    await render(
      <>
        <Pressable ref={object} testID="a" onPress={onPress} />
        <Pressable ref={callback} testID="b" onLongPress={onLongPress} />
      </>,
    )
    expect(object.current).not.toBeNull()
    expect(callback).toHaveBeenCalledWith(expect.anything())
    await fireEvent.press(screen.getByTestId('a'))
    await fireEvent(screen.getByTestId('b'), 'longPress')
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(onLongPress).toHaveBeenCalledTimes(1)
  })

  it('a disabled one stays disabled and does not fire', async () => {
    const onPress = jest.fn()
    await render(<Pressable testID="d" disabled onPress={onPress} />)
    await fireEvent.press(screen.getByTestId('d'))
    expect(onPress).not.toHaveBeenCalled()
  })
})
