import { act, render } from '@testing-library/react-native'

import {
  MAM_QUIET_MS,
  MamCharacter,
  mamQuietEligible,
  type MamOneShotCommand,
} from './MamCharacter'
import { emitMamTouch } from './mam-input'

// eslint-disable-next-line @typescript-eslint/no-require-imports
const rive = require('@rive-app/react-native')

describe('mamQuietEligible', () => {
  it('lets only a settled calm pose, or a hidden one, stop rendering', () => {
    expect(mamQuietEligible('idle', null, true)).toBe(true)
    expect(mamQuietEligible('sleep', null, true)).toBe(true)
    expect(mamQuietEligible('curious', null, true)).toBe(false)
    expect(mamQuietEligible('idle', { kind: 'wave', key: 'a' }, true)).toBe(
      false,
    )
    expect(mamQuietEligible('happy', null, false)).toBe(true)
  })
})

describe('Rive rendering cost', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    rive.__reset()
  })
  afterEach(() => jest.useRealTimers())

  const advance = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms)
    })
  const view = () => rive.__lastView()

  it('caps the frame rate, pauses after a quiet spell and wakes on touch or a new one-shot', async () => {
    const tree = (oneShot: MamOneShotCommand | null) => (
      <MamCharacter size={76} oneShot={oneShot} />
    )
    const rendered = await render(tree(null))
    await advance(100)
    expect(view().frameRate).toBe(30)
    expect(view().paused).toBe(false)

    await advance(MAM_QUIET_MS)
    expect(view().paused).toBe(true)

    await act(async () => emitMamTouch({ x: 1, y: 1, start: true }))
    expect(view().paused).toBe(false)
    await advance(MAM_QUIET_MS)
    expect(view().paused).toBe(true)

    // A one-shot unpauses in the render that carries it, before the view model is written.
    await rendered.rerender(tree({ kind: 'wave', key: 'k1' }))
    expect(view().paused).toBe(false)
  })

  it('keeps running while she is in a lively pose', async () => {
    await render(<MamCharacter size={76} behavior="curious" />)
    await advance(MAM_QUIET_MS * 2)
    expect(view().paused).toBe(false)
  })
})
