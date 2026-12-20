import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useMamAskParam } from './use-mam-ask-param'

afterEach(() => {
  vi.restoreAllMocks()
  window.history.replaceState(null, '', '/')
})

describe('useMamAskParam', () => {
  it('asks once when requested, then clears the param without a navigation', () => {
    window.history.replaceState(null, '', '/specialists?mam=book')
    const ask = vi.fn()
    const { rerender } = renderHook(() => useMamAskParam(true, ask))
    rerender()
    expect(ask).toHaveBeenCalledTimes(1)
    expect(window.location.search).toBe('')
  })

  it('waits while Mầm may not be asked, and does nothing when not requested', () => {
    window.history.replaceState(null, '', '/support-plan?mam=tasks')
    const ask = vi.fn()
    const { rerender } = renderHook(
      ({ on }: { on: (() => void) | null }) => useMamAskParam(true, on),
      { initialProps: { on: null as (() => void) | null } },
    )
    expect(window.location.search).toBe('?mam=tasks')
    rerender({ on: ask })
    expect(ask).toHaveBeenCalledTimes(1)
    expect(window.location.search).toBe('')
    renderHook(() => useMamAskParam(false, ask))
    expect(ask).toHaveBeenCalledTimes(1)
  })
})
