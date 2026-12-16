// Ported from mentalbridge/features/mam/use-mam-idle.test.ts; keep in sync.
import { act, renderHook } from '@testing-library/react-native'

import { emitMamTouch } from './mam-input'
import { useMamIdle } from './use-mam-idle'

describe('useMamIdle', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  it('fires once after 60 s without input', async () => {
    const onIdle = jest.fn()
    await renderHook(() => useMamIdle(true, onIdle))
    await act(() => void jest.advanceTimersByTime(59_999))
    expect(onIdle).not.toHaveBeenCalled()
    await act(() => void jest.advanceTimersByTime(1))
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('a new touch restarts the wait, a move of a finger already down does not', async () => {
    const onIdle = jest.fn()
    await renderHook(() => useMamIdle(true, onIdle))
    await act(() => void jest.advanceTimersByTime(50_000))
    await act(() => emitMamTouch({ x: 10, y: 10, start: false }))
    await act(() => void jest.advanceTimersByTime(10_000))
    expect(onIdle).toHaveBeenCalledTimes(1)
    onIdle.mockClear()
    await act(() => emitMamTouch({ x: 10, y: 10, start: true }))
    await act(() => void jest.advanceTimersByTime(50_000))
    expect(onIdle).not.toHaveBeenCalled()
    await act(() => void jest.advanceTimersByTime(10_000))
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('waits afresh when enabled again, and never fires while disabled', async () => {
    const onIdle = jest.fn()
    const { rerender } = await renderHook(
      ({ enabled }: { enabled: boolean }) => useMamIdle(enabled, onIdle),
      { initialProps: { enabled: false } },
    )
    await act(() => void jest.advanceTimersByTime(120_000))
    expect(onIdle).not.toHaveBeenCalled()
    await rerender({ enabled: true })
    await act(() => void jest.advanceTimersByTime(30_000))
    await rerender({ enabled: false })
    await act(() => void jest.advanceTimersByTime(60_000))
    expect(onIdle).not.toHaveBeenCalled()
    await rerender({ enabled: true })
    await act(() => void jest.advanceTimersByTime(59_000))
    expect(onIdle).not.toHaveBeenCalled()
  })
})
