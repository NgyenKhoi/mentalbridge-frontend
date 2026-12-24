import { act, render } from '@testing-library/react'
import { AnimatePresence } from 'framer-motion'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MamConfetti } from './MamConfetti'
import { PARTY_CONFETTI } from './mam-party'

const lottie = vi.hoisted(() => ({
  loadAnimation: vi.fn(() => ({
    addEventListener: vi.fn(),
    goToAndPlay: vi.fn(),
    destroy: vi.fn(),
  })),
}))
vi.mock('lottie-web/build/player/lottie_light', () => ({ default: lottie }))

let finishFetch: () => void = () => {}
beforeEach(() => {
  lottie.loadAnimation.mockClear()
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise((resolve) => {
          finishFetch = () => resolve({ ok: true, json: async () => ({}) })
        }),
    ),
  )
})
afterEach(() => vi.unstubAllGlobals())

const view = (shown: boolean) => (
  <AnimatePresence>
    {shown ? <MamConfetti key="c" startedAt={performance.now()} /> : null}
  </AnimatePresence>
)

describe('MamConfetti', () => {
  it('plays one full-page player per burst once the player and the file are in', async () => {
    render(view(true))
    await act(async () => finishFetch())
    expect(lottie.loadAnimation).toHaveBeenCalledTimes(PARTY_CONFETTI.length)
    expect(document.querySelector('[data-mam-confetti]')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
  })

  it('starts nothing when the file arrives while the layer is already fading out', async () => {
    const { rerender } = render(view(true))
    rerender(view(false))
    await act(async () => finishFetch())
    expect(lottie.loadAnimation).not.toHaveBeenCalled()
  })
})
