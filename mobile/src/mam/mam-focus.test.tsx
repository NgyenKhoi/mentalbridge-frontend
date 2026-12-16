import { act, render, screen } from '@testing-library/react-native'
import {
  createContext,
  useContext as mockUseContext,
  useEffect,
  useRef,
  type ReactNode,
} from 'react'
import { View } from 'react-native'

import { Text } from '@/components/Text'

import {
  mamActionHit,
  registeredMamActionCount,
  subscribeMamActions,
  useMamPageAction,
} from './mam-yield'
import {
  resetMamAssistForTests,
  usePublishMamAssist,
  useMamAssist,
  type MamAssistSpec,
} from './mam-assist'
import { getMamPageTarget, useMamPageTarget } from './use-mam-target'
import { screenFocusListeners } from './use-screen-focused'

// Each screen gets a navigation whose focus the test flips: the registries must read it lazily, with no re-render.
type FakeNavigation = {
  isFocused: () => boolean
  addListener: (event: string, listener: () => void) => () => void
}
const Screen = createContext<FakeNavigation | null>(null)
jest.mock('expo-router', () => ({
  useNavigation: () => {
    const navigation = mockUseContext(mockScreen)
    if (!navigation) throw new Error('no navigation')
    return navigation
  },
}))
const mockScreen = Screen

const on: Record<string, () => void> = {}
const screenSize = { width: 400, height: 800 }
const covered = { x: 0, y: 690, width: 76, height: 76 }

function screenOf(focused: { current: boolean }, children: ReactNode) {
  return (
    <Screen.Provider
      value={{
        isFocused: () => focused.current,
        addListener: (event, listener) => {
          on[event] = listener
          return () => undefined
        },
      }}
    >
      {children}
    </Screen.Provider>
  )
}

const committed = jest.fn()
function Control() {
  useEffect(() => {
    committed()
  })
  const boxRef = useRef<View>(null)
  useMamPageAction(boxRef)
  useEffect(() => {
    const node = boxRef.current
    if (node)
      node.measureInWindow = (cb: (...n: number[]) => void) =>
        cb(10, 700, 100, 40)
  }, [])
  return <View ref={boxRef} />
}

function PageTarget() {
  useMamPageTarget({ kind: 'dashboard.page' })
  return null
}

describe('focus is read when asked, not subscribed per control', () => {
  it('a control of a screen that is not in front does not count, and a tab switch re-renders nothing', async () => {
    const front = { current: true }
    const back = { current: false }
    const view = await render(
      <>
        {screenOf(front, <Control />)}
        {screenOf(back, <Control />)}
      </>,
    )
    const commits = committed.mock.calls.length
    expect(registeredMamActionCount()).toBe(1)
    expect(await mamActionHit(covered, screenSize)).not.toBeNull()

    const heard = jest.fn()
    const stop = subscribeMamActions(heard)
    front.current = false
    back.current = true
    screenFocusListeners.focus()
    // One look for the whole switch; the first screen's control is out, the second one's is in.
    expect(heard).toHaveBeenCalledTimes(1)
    expect(registeredMamActionCount()).toBe(1)
    expect(await mamActionHit(covered, screenSize)).not.toBeNull()
    expect(committed).toHaveBeenCalledTimes(commits)

    back.current = false
    expect(registeredMamActionCount()).toBe(0)
    expect(await mamActionHit(covered, screenSize)).toBeNull()
    stop()
    await view.unmount()
  })

  it('answers with the page target of the screen in front', async () => {
    const first = { current: true }
    const second = { current: false }
    const view = await render(
      <>
        {screenOf(first, <PageTarget />)}
        {screenOf(second, <PageTarget />)}
      </>,
    )
    const target = getMamPageTarget()
    expect(target?.kind).toBe('dashboard.page')
    first.current = false
    expect(getMamPageTarget()).toBeNull()
    second.current = true
    expect(getMamPageTarget()).not.toBe(target)
    expect(getMamPageTarget()?.kind).toBe('dashboard.page')
    await view.unmount()
    expect(getMamPageTarget()).toBeNull()
  })

  it('publishes the offer of the screen in front, and withdraws it on blur without re-rendering the page', async () => {
    resetMamAssistForTests()
    const spec: MamAssistSpec = {
      key: 'p',
      text: 'hi',
      body: { kind: 'loading', status: '' },
      onLater: () => undefined,
    }
    const front = { current: true }
    function Page() {
      usePublishMamAssist(spec)
      return null
    }
    function Host() {
      return <Text>{useMamAssist() ? 'offer' : 'none'}</Text>
    }
    const view = await render(
      <>
        {screenOf(front, <Page />)}
        <Host />
      </>,
    )
    expect(screen.getByText('offer')).toBeTruthy()
    front.current = false
    await act(async () => on.blur?.())
    expect(screen.getByText('none')).toBeTruthy()
    front.current = true
    await act(async () => on.focus?.())
    expect(screen.getByText('offer')).toBeTruthy()
    await view.unmount()
  })
})
