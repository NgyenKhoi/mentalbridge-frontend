// Ported from mentalbridge/features/mam/use-mam-idle-actions.test.ts; keep in sync.
import { act, renderHook } from '@testing-library/react-native'
import { Keyboard } from 'react-native'

import {
  IDLE_ACTION_MAX_MS,
  IDLE_ACTION_MIN_MS,
  useMamIdleActions,
} from './use-mam-idle-actions'
describe('useMamIdleActions', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => {
    jest.restoreAllMocks()
    jest.useRealTimers()
  })

  it('plays one idle action between 25 s and 45 s, never earlier', async () => {
    const play = jest.fn()
    await renderHook(() => useMamIdleActions(true, play, () => 0))
    await act(() => void jest.advanceTimersByTime(IDLE_ACTION_MIN_MS - 1))
    expect(play).not.toHaveBeenCalled()
    await act(() => void jest.advanceTimersByTime(1))
    expect(play).toHaveBeenCalledTimes(1)

    const late = jest.fn()
    await renderHook(() => useMamIdleActions(true, late, () => 0.999))
    await act(() => void jest.advanceTimersByTime(IDLE_ACTION_MAX_MS - 100))
    expect(late).not.toHaveBeenCalled()
    await act(() => void jest.advanceTimersByTime(100))
    expect(late).toHaveBeenCalledTimes(1)
  })

  it('slow (QUIET) waits twice as long: 50 s to 90 s', async () => {
    const play = jest.fn()
    await renderHook(() => useMamIdleActions(true, play, () => 0, true))
    await act(() => void jest.advanceTimersByTime(IDLE_ACTION_MIN_MS * 2 - 1))
    expect(play).not.toHaveBeenCalled()
    await act(() => void jest.advanceTimersByTime(1))
    expect(play).toHaveBeenCalledTimes(1)

    const late = jest.fn()
    await renderHook(() => useMamIdleActions(true, late, () => 0.999, true))
    await act(() => void jest.advanceTimersByTime(IDLE_ACTION_MAX_MS * 2 - 200))
    expect(late).not.toHaveBeenCalled()
    await act(() => void jest.advanceTimersByTime(200))
    expect(late).toHaveBeenCalledTimes(1)
  })

  it('plays at most 2 per rolling minute and skips the rest, never queueing them', async () => {
    const play = jest.fn()
    await renderHook(() => useMamIdleActions(true, play, () => 0))
    // Fires at 25 s, 50 s (two in the window), skips 75 s only if two are within 60 s.
    await act(() => void jest.advanceTimersByTime(60_000))
    expect(play).toHaveBeenCalledTimes(2)
    // The third slot (75 s) is inside the minute that holds the 25 s and 50 s: skipped.
    await act(() => void jest.advanceTimersByTime(15_000))
    expect(play).toHaveBeenCalledTimes(2)
    // 100 s: the 25 s one has aged out, so one more plays.
    await act(() => void jest.advanceTimersByTime(25_000))
    expect(play).toHaveBeenCalledTimes(3)
  })

  it('drops the pending timer when disabled and waits afresh when enabled again', async () => {
    const play = jest.fn()
    const { rerender } = await renderHook(
      ({ on }: { on: boolean }) => useMamIdleActions(on, play, () => 0),
      { initialProps: { on: true } },
    )
    await act(() => void jest.advanceTimersByTime(20_000))
    await rerender({ on: false })
    await act(() => void jest.advanceTimersByTime(120_000))
    expect(play).not.toHaveBeenCalled()
    await rerender({ on: true })
    await act(() => void jest.advanceTimersByTime(IDLE_ACTION_MIN_MS - 1))
    expect(play).not.toHaveBeenCalled()
    await act(() => void jest.advanceTimersByTime(1))
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('toggling enabled cannot beat the per-minute cap', async () => {
    const play = jest.fn()
    const { rerender } = await renderHook(
      ({ on }: { on: boolean }) => useMamIdleActions(on, play, () => 0),
      { initialProps: { on: true } },
    )
    for (let i = 0; i < 3; i++) {
      await act(() => void jest.advanceTimersByTime(IDLE_ACTION_MIN_MS))
      await rerender({ on: false })
      await rerender({ on: true })
    }
    // 25 s each: two plays, then the third falls inside the same minute.
    expect(play).toHaveBeenCalledTimes(2)
  })

  it('skips an action while the keyboard is open, and plays it once typing is over', async () => {
    const play = jest.fn()
    const keyboard = jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true)
    await renderHook(() => useMamIdleActions(true, play, () => 0))
    await act(() => void jest.advanceTimersByTime(IDLE_ACTION_MIN_MS))
    expect(play).not.toHaveBeenCalled()
    // Not queued: it waits for the next slot, which plays once typing is over.
    keyboard.mockReturnValue(false)
    await act(() => void jest.advanceTimersByTime(IDLE_ACTION_MIN_MS - 1))
    expect(play).not.toHaveBeenCalled()
    await act(() => void jest.advanceTimersByTime(1))
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('allowTyping keeps going with the keyboard open', async () => {
    const play = jest.fn()
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true)
    await renderHook(() => useMamIdleActions(true, play, () => 0, false, true))
    await act(() => void jest.advanceTimersByTime(IDLE_ACTION_MIN_MS))
    expect(play).toHaveBeenCalledTimes(1)
  })
})
