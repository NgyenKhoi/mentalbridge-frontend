// Ported from mentalbridge/features/mam/mam-gaze.test.ts; keep in sync.
import {
  createMamGaze,
  GAZE_RADIUS_PX,
  GAZE_RESET_MS,
  gazeTarget,
} from './mam-gaze'

const frame = () => jest.advanceTimersByTime(16)

describe('gazeTarget', () => {
  it('is horizontal, clamped to -1…1 and 0 beyond the radius', () => {
    expect(gazeTarget(0, 0)).toBe(0)
    expect(gazeTarget(80, 200)).toBeCloseTo(0.5)
    expect(gazeTarget(-80, -200)).toBeCloseTo(-0.5)
    expect(gazeTarget(300, 0)).toBe(1)
    expect(gazeTarget(-300, 0)).toBe(-1)
    expect(gazeTarget(GAZE_RADIUS_PX + 1, 0)).toBe(0)
    expect(gazeTarget(0, GAZE_RADIUS_PX + 1)).toBe(0)
  })
})

describe('createMamGaze', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    // One frame per 16 ms, like a display; the RN jest setup runs them after 0 ms.
    jest
      .spyOn(globalThis, 'requestAnimationFrame')
      .mockImplementation(
        (callback) =>
          setTimeout(() => callback(Date.now()), 16) as unknown as number,
      )
    jest
      .spyOn(globalThis, 'cancelAnimationFrame')
      .mockImplementation((id) => clearTimeout(id))
  })
  afterEach(() => {
    jest.restoreAllMocks()
    jest.useRealTimers()
  })

  const dock = () => ({ x: 100, y: 100 })

  it('eases toward the pointer and notifies at most once per animation frame', () => {
    const gaze = createMamGaze(dock)
    const seen: number[] = []
    gaze.subscribe(() => seen.push(gaze.get()))
    // A burst of moves inside one frame writes nothing yet.
    for (let x = 100; x < 180; x += 10) gaze.move(x, 100)
    expect(seen).toEqual([])
    frame()
    expect(seen).toHaveLength(1)
    expect(seen[0]).toBeGreaterThan(0)
    expect(seen[0]).toBeLessThan(0.5)
    for (let i = 0; i < 40; i++) frame()
    expect(gaze.get()).toBeCloseTo(0.4375, 2)
    // At rest it runs no frames and notifies no one.
    const settled = seen.length
    for (let i = 0; i < 10; i++) frame()
    expect(seen).toHaveLength(settled)
    gaze.dispose()
  })

  it('returns to the centre 2 s after the last move', () => {
    const gaze = createMamGaze(dock)
    gaze.move(260, 100)
    for (let i = 0; i < 40; i++) frame()
    expect(gaze.get()).toBeCloseTo(1, 1)
    jest.advanceTimersByTime(GAZE_RESET_MS - 17 * 0)
    for (let i = 0; i < 60; i++) frame()
    expect(gaze.get()).toBe(0)
    gaze.dispose()
  })

  it('does not reset while the pointer keeps moving', () => {
    const gaze = createMamGaze(dock)
    for (let step = 0; step < 4; step++) {
      gaze.move(260, 100)
      jest.advanceTimersByTime(GAZE_RESET_MS - 100)
    }
    expect(gaze.get()).toBeGreaterThan(0.9)
    gaze.dispose()
  })

  it('snaps back at once on disable and clamps a far pointer to 0', () => {
    const gaze = createMamGaze(dock)
    const listener = jest.fn()
    gaze.subscribe(listener)
    gaze.move(220, 100)
    for (let i = 0; i < 40; i++) frame()
    gaze.reset(true)
    expect(gaze.get()).toBe(0)
    const calls = listener.mock.calls.length
    for (let i = 0; i < 20; i++) frame()
    expect(listener.mock.calls.length).toBe(calls)
    gaze.move(100 + GAZE_RADIUS_PX + 50, 100)
    for (let i = 0; i < 40; i++) frame()
    expect(gaze.get()).toBe(0)
    gaze.dispose()
  })
})

describe('pointer near (owner animation map #7)', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  const dock = () => ({ x: 100, y: 100 })

  it('is true while the pointer is within the radius, false beyond it, and notifies only on a flip', () => {
    const gaze = createMamGaze(dock)
    const flips = jest.fn()
    gaze.subscribeNear(flips)
    expect(gaze.near()).toBe(false)
    // Straight over the dock: the eyes stay centred, she is still near.
    gaze.move(100, 100)
    frame()
    expect(gaze.near()).toBe(true)
    expect(gaze.get()).toBe(0)
    gaze.move(150, 100)
    frame()
    expect(flips).toHaveBeenCalledTimes(1)
    gaze.move(100 + GAZE_RADIUS_PX + 40, 100)
    frame()
    expect(gaze.near()).toBe(false)
    expect(flips).toHaveBeenCalledTimes(2)
    gaze.dispose()
  })

  it('ends 2 s after the last move and at once on a snap (disable)', () => {
    const gaze = createMamGaze(dock)
    gaze.move(120, 100)
    frame()
    expect(gaze.near()).toBe(true)
    jest.advanceTimersByTime(GAZE_RESET_MS)
    expect(gaze.near()).toBe(false)
    gaze.move(120, 100)
    frame()
    expect(gaze.near()).toBe(true)
    gaze.reset(true)
    expect(gaze.near()).toBe(false)
    gaze.dispose()
  })
})
