// Ported from mentalbridge/features/mam/mam-suppression.test.tsx; keep in sync (the DOM hooks are not on mobile).
import { act, renderHook } from '@testing-library/react-native'

import {
  isMamFeatureHiding,
  isMamFeatureSuppressed,
  subscribeMamFeatureSuppression,
  useMamSuppress,
} from './mam-suppression'

describe('useMamSuppress', () => {
  it('a plain zone suppresses without hiding', async () => {
    const { unmount } = await renderHook(() => useMamSuppress(true))
    expect(isMamFeatureSuppressed()).toBe(true)
    expect(isMamFeatureHiding()).toBe(false)
    await unmount()
    expect(isMamFeatureSuppressed()).toBe(false)
  })

  it('a hide zone suppresses and hides, and releases on cleanup', async () => {
    const { unmount } = await renderHook(() => useMamSuppress(true, 'hide'))
    expect(isMamFeatureSuppressed()).toBe(true)
    expect(isMamFeatureHiding()).toBe(true)
    await unmount()
    expect(isMamFeatureSuppressed()).toBe(false)
    expect(isMamFeatureHiding()).toBe(false)
  })

  it('ref-counts: one source releasing keeps the other, per mode', async () => {
    const plain = await renderHook(() => useMamSuppress(true))
    const hide = await renderHook(() => useMamSuppress(true, 'hide'))
    await plain.unmount()
    expect(isMamFeatureHiding()).toBe(true)
    expect(isMamFeatureSuppressed()).toBe(true)
    await hide.unmount()
    expect(isMamFeatureHiding()).toBe(false)
    expect(isMamFeatureSuppressed()).toBe(false)
  })

  it('registers nothing while inactive and follows the flag', async () => {
    const { rerender, unmount } = await renderHook(
      (props: { on: boolean }) => useMamSuppress(props.on, 'hide'),
      { initialProps: { on: false } },
    )
    expect(isMamFeatureHiding()).toBe(false)
    await rerender({ on: true })
    expect(isMamFeatureHiding()).toBe(true)
    await rerender({ on: false })
    expect(isMamFeatureHiding()).toBe(false)
    await unmount()
  })

  it('notifies subscribers on both edges', async () => {
    const listener = jest.fn()
    const off = subscribeMamFeatureSuppression(listener)
    const { unmount } = await renderHook(() => useMamSuppress(true, 'hide'))
    await act(async () => {
      await unmount()
    })
    expect(listener).toHaveBeenCalledTimes(2)
    off()
  })
})
