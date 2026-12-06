import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { AppState } from 'react-native'
import type * as ReactTypes from 'react'
import { MindfulnessSound } from './MindfulnessSound'

const mockPlayer = {
  playing: false,
  status: 'idle',
  volume: 0,
  loop: false,
  staysActiveInBackground: false,
  audioMixingMode: '',
  pause: jest.fn(),
  play: jest.fn(),
  replaceAsync: jest.fn(),
}
const mockPlaybackListeners = new Set<(playing: boolean) => void>()
jest.mock('expo-video', () => ({
  useVideoPlayer: (
    _source: unknown,
    setup: (player: typeof mockPlayer) => void,
  ) => {
    setup(mockPlayer)
    return mockPlayer
  },
}))
jest.mock('expo', () => ({
  useEvent: (_player: unknown, event: string) => {
    const React = jest.requireActual<typeof ReactTypes>('react')
    const [isPlaying, update] = React.useState(mockPlayer.playing)
    React.useEffect(() => {
      if (event !== 'playingChange') return
      mockPlaybackListeners.add(update)
      return () => {
        mockPlaybackListeners.delete(update)
      }
    }, [event])
    return event === 'playingChange'
      ? { isPlaying }
      : { status: mockPlayer.status }
  },
}))
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void | (() => void)) => {
    const React = jest.requireActual<typeof ReactTypes>('react')
    React.useEffect(effect, [effect])
  },
}))

beforeEach(() => {
  jest.clearAllMocks()
  mockPlayer.playing = false
  mockPlayer.status = 'idle'
  mockPlayer.volume = 0
  mockPlayer.replaceAsync.mockReset().mockResolvedValue(undefined)
  mockPlayer.play.mockImplementation(() => {
    mockPlayer.playing = true
    mockPlaybackListeners.forEach((update) => update(true))
  })
  mockPlayer.pause.mockImplementation(() => {
    mockPlayer.playing = false
    mockPlaybackListeners.forEach((update) => update(false))
  })
})
afterEach(() => jest.restoreAllMocks())

it('does not autoplay, loads the bundled web audio on demand and adjusts real player volume', async () => {
  await render(<MindfulnessSound suspended={false} />)
  expect(mockPlayer.play).not.toHaveBeenCalled()
  expect(mockPlayer.volume).toBe(0.65)
  await fireEvent.press(
    screen.getByRole('button', { name: 'Tăng âm lượng nhạc thiền' }),
  )
  expect(mockPlayer.volume).toBe(0.75)
  await fireEvent.press(screen.getByRole('button', { name: 'Bật nhạc thiền' }))
  expect(mockPlayer.replaceAsync).toHaveBeenCalledTimes(1)
  expect(mockPlayer.play).toHaveBeenCalledTimes(1)
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Tắt nhạc thiền' }),
  )
  expect(mockPlayer.pause).toHaveBeenCalled()
})

it('reports audio failure without blocking the exercise and permits retry', async () => {
  mockPlayer.replaceAsync.mockRejectedValueOnce(new Error('audio unavailable'))
  await render(<MindfulnessSound suspended={false} />)
  await fireEvent.press(screen.getByRole('button', { name: 'Bật nhạc thiền' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    /bạn vẫn có thể tập không cần âm thanh/,
  )
  expect(mockPlayer.play).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole('button', { name: 'Bật nhạc thiền' }))
  expect(mockPlayer.play).toHaveBeenCalledTimes(1)
})

it('does not start late audio when a confirmation opens while media is loading', async () => {
  let finish: (() => void) | undefined
  mockPlayer.replaceAsync.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve
      }),
  )
  const view = await render(<MindfulnessSound suspended={false} />)
  await fireEvent.press(screen.getByRole('button', { name: 'Bật nhạc thiền' }))
  await view.rerender(<MindfulnessSound suspended />)
  await act(async () => {
    finish?.()
  })
  expect(mockPlayer.play).not.toHaveBeenCalled()
})

it('pauses audio on background and releases focus subscription on unmount', async () => {
  const events = jest.spyOn(AppState, 'addEventListener')
  const view = await render(<MindfulnessSound suspended={false} />)
  await fireEvent.press(screen.getByRole('button', { name: 'Bật nhạc thiền' }))
  const changed = events.mock.calls.find(([name]) => name === 'change')?.[1]
  await act(async () => {
    changed?.('background')
  })
  expect(mockPlayer.pause).toHaveBeenCalled()
  await view.unmount()
})
