import { emitMamTouch, MAM_TOUCH_MOVE_MS, subscribeMamTouch } from './mam-input'

describe('emitMamTouch', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  const record = () => {
    const seen: string[] = []
    const off = subscribeMamTouch(({ x, start }) =>
      seen.push(`${start ? 'start' : 'move'}:${x}`),
    )
    return { seen, off }
  }

  it('sends a start at once and thins moves to one per 100 ms, keeping the last point', () => {
    const { seen, off } = record()
    emitMamTouch({ x: 0, y: 0, start: true })
    // Ten moves in 50 ms: held, then one trailing move with the last point.
    for (let x = 1; x <= 10; x++) {
      jest.advanceTimersByTime(5)
      emitMamTouch({ x, y: 0, start: false })
    }
    expect(seen).toEqual(['start:0'])
    jest.advanceTimersByTime(MAM_TOUCH_MOVE_MS)
    expect(seen).toEqual(['start:0', 'move:10'])
    // After a quiet spell the next move goes out at once (leading edge).
    jest.advanceTimersByTime(MAM_TOUCH_MOVE_MS)
    emitMamTouch({ x: 99, y: 0, start: false })
    expect(seen.at(-1)).toBe('move:99')
    off()
  })

  it('drops a held move when a new finger goes down', () => {
    const { seen, off } = record()
    emitMamTouch({ x: 0, y: 0, start: true })
    emitMamTouch({ x: 1, y: 0, start: false })
    emitMamTouch({ x: 2, y: 0, start: true })
    jest.advanceTimersByTime(MAM_TOUCH_MOVE_MS * 2)
    expect(seen).toEqual(['start:0', 'start:2'])
    off()
  })
})
