// Ported from mentalbridge/features/mam/mam-travel.test.ts; keep in sync (the climb measures a card in window coordinates instead of reading the DOM).
import {
  createMamTravel,
  mamCardHasRoom,
  MAM_NO_CLIP,
  MAM_TRAVEL_VALUES,
  type MamClimbRect,
  type MamTravelValues,
} from './mam-travel'
import { buildFlightPlan } from './mam-welcome-flight'

const SIZE = 96
const DOCK = { left: 24, top: 700 }

/** A value that remembers what was written, like the shared value the host passes in. */
function trackedValue(initial = 0) {
  let current = initial
  let writes = 0
  const listeners: ((next: number) => void)[] = []
  return {
    set(next: number) {
      current = next
      writes += 1
      listeners.forEach((listener) => listener(next))
    },
    get: () => current,
    writes: () => writes,
    on: (listener: (next: number) => void) => void listeners.push(listener),
  }
}

function setup(hookOverrides: { puff?: jest.Mock } = {}) {
  const calls: string[] = []
  const hooks = {
    mode: jest.fn((mode: string) => calls.push(`mode:${mode}`)),
    behavior: jest.fn((behavior: string | null) =>
      calls.push(`behavior:${behavior}`),
    ),
    oneShot: jest.fn((kind: string | null) => calls.push(`shot:${kind}`)),
    attention: jest.fn(),
    perch: jest.fn(),
    asleep: jest.fn((asleep: boolean) => calls.push(`asleep:${asleep}`)),
    ...hookOverrides,
  }
  const values = Object.fromEntries(
    MAM_TRAVEL_VALUES.map((key) => [
      key,
      trackedValue(key === 'planeOpacity' || key === 'scaleX' ? 1 : 0),
    ]),
  ) as unknown as Record<
    (typeof MAM_TRAVEL_VALUES)[number],
    ReturnType<typeof trackedValue>
  >
  const travel = createMamTravel(hooks, values as unknown as MamTravelValues)
  const scrollListeners = new Set<() => void>()
  travel.attach({
    origin: () => DOCK,
    size: SIZE,
    width: () => 1024,
    height: () => 800,
    visibleTop: () => 76,
    onScroll: (listener) => {
      scrollListeners.add(listener)
      return () => scrollListeners.delete(listener)
    },
  })
  const scroll = () => scrollListeners.forEach((listener) => listener())
  return { travel, hooks, calls, values, scroll, scrollListeners }
}

const run = (ms: number) => jest.advanceTimersByTimeAsync(ms)

beforeEach(() => {
  jest.useFakeTimers()
  // One frame per 16 ms, like a display; the RN jest setup runs them after 0 ms.
  jest
    .spyOn(globalThis, 'requestAnimationFrame')
    .mockImplementation(
      (callback) =>
        setTimeout(() => callback(performance.now()), 16) as unknown as number,
    )
  jest
    .spyOn(globalThis, 'cancelAnimationFrame')
    .mockImplementation((id) => clearTimeout(id))
})
afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('Mầm travel: sleep and wake', () => {
  it('yawns upright for 2.5 s, then lies down asleep, and wakes with a happy beat', async () => {
    const { travel, calls, values } = setup()
    void travel.sleep()
    await run(100)
    expect(calls).toEqual(['shot:drowsy'])
    await run(2300)
    expect(calls).toEqual(['shot:drowsy'])
    expect(values.rotate.get()).toBe(0)
    await run(200)
    expect(calls).toEqual([
      'shot:drowsy',
      'asleep:true',
      'behavior:sleep',
      'shot:null',
    ])
    await run(900)
    expect(values.rotate.get()).toBeCloseTo(-78, 0)

    calls.length = 0
    void travel.wake()
    await run(3000)
    expect(calls).toEqual([
      'behavior:null',
      'shot:wake',
      'asleep:false',
      'behavior:happy',
      'behavior:null',
    ])
    expect(values.rotate.get()).toBeCloseTo(0)
  })

  it('input during the yawn stands Mầm back up instead of lying down', async () => {
    const { travel, calls, values } = setup()
    void travel.sleep()
    await run(1000)
    travel.stir()
    expect(calls).toEqual(['shot:drowsy', 'shot:wake'])
    await run(4000)
    expect(travel.isAsleep()).toBe(false)
    expect(values.rotate.get()).toBe(0)
    travel.stir()
    expect(calls).toHaveLength(2)
  })

  it.each([
    ['a snap', (t: ReturnType<typeof setup>['travel']) => t.snap()],
    ['a drag', (t: ReturnType<typeof setup>['travel']) => t.dragStart(70, 750)],
  ])('%s during the yawn cuts it and never lies down', async (_name, cut) => {
    const { travel, calls } = setup()
    void travel.sleep()
    await run(1000)
    cut(travel)
    expect(calls).toContain('shot:null')
    await run(4000)
    expect(travel.isAsleep()).toBe(false)
    expect(calls).not.toContain('asleep:true')
  })

  it('a quick wake skips the happy beat, and a quiet wake is instant', async () => {
    const quick = setup()
    void quick.travel.sleep()
    await run(3500)
    quick.calls.length = 0
    void quick.travel.wake(true)
    await run(2000)
    expect(quick.calls).not.toContain('behavior:happy')

    const quiet = setup()
    void quiet.travel.sleep()
    await run(3500)
    quiet.travel.wakeQuiet()
    expect(quiet.travel.isAsleep()).toBe(false)
    expect(quiet.values.rotate.get()).toBe(0)
  })

  it('a snap during the sleep transform lands in the settled sleep pose and stops writing', async () => {
    const { travel, hooks, values } = setup()
    void travel.sleep()
    await run(2800)
    travel.snap()
    expect(travel.isAsleep()).toBe(true)
    expect(values.rotate.get()).toBe(-78)
    expect(values.y.get()).toBeCloseTo(SIZE * 0.2)
    expect(hooks.behavior).toHaveBeenLastCalledWith('sleep')
    const before =
      values.x.writes() + values.y.writes() + values.rotate.writes()
    await run(2000)
    expect(values.x.writes() + values.y.writes() + values.rotate.writes()).toBe(
      before,
    )
  })

  it('disposing during a wake or a tip hop stops every later write', async () => {
    const wake = setup()
    void wake.travel.sleep()
    await run(3400)
    void wake.travel.wake(false)
    await run(400)
    wake.travel.dispose()
    const before = wake.values.y.writes()
    await run(3000)
    expect(wake.values.y.writes()).toBe(before)

    const tip = setup()
    void tip.travel.tipHop()
    await run(80)
    tip.travel.dispose()
    const tipBefore = tip.values.y.writes()
    await run(2000)
    expect(tip.values.y.writes()).toBe(tipBefore)
  })

  it('owner map #16: the tip hop plays hop_down, then point once it has landed', async () => {
    const { travel, calls } = setup()
    void travel.tipHop()
    expect(calls).toEqual(['shot:hop_down'])
    await run(400)
    expect(calls).toEqual(['shot:hop_down'])
    await run(1200)
    expect(calls).toEqual(['shot:hop_down', 'shot:point'])
  })
})

describe('Mầm travel: drag, throw and hop home', () => {
  it('a drag follows the finger, a throw flies, and Mầm hops home to the dock', async () => {
    const { travel, calls, values } = setup()
    expect(travel.dragStart(70, 750)).toBe(true)
    expect(travel.mode()).toBe('drag')
    expect(calls.at(-1)).toBe('behavior:dangle')
    travel.dragMove(400, 300)
    expect(values.x.get()).toBeCloseTo(400 - 70)
    expect(values.y.get()).toBeCloseTo(300 - 750, 0)
    expect(values.rotate.get()).toBeLessThan(0)

    travel.dragEnd()
    expect(travel.mode()).toBe('fly')
    expect(calls).toContain('behavior:happy')
    expect(calls).not.toContain('shot:hop_down')
    await run(20_000)
    expect(travel.mode()).toBe('dock')
    expect(values.x.get()).toBeCloseTo(0, 0)
    expect(values.y.get()).toBeCloseTo(0, 0)
    expect(calls.at(-1)).toBe('behavior:null')
    expect(calls.filter((c) => c === 'shot:hop_down')).toHaveLength(1)
    expect(calls.indexOf('shot:hop_down')).toBeGreaterThan(
      calls.lastIndexOf('behavior:gentle'),
    )
  })

  it('a fast throw lands harder and shakes off, a slow one does not', async () => {
    const fast = setup()
    fast.travel.dragStart(70, 750, performance.now())
    await run(16)
    fast.travel.dragMove(500, 300)
    fast.travel.dragEnd(500, 300)
    let minSy = 1
    fast.values.scaleY.on((v) => (minSy = Math.min(minSy, v)))
    let swings = 0
    fast.values.rotate.on((v) => v > 4 && (swings += 1))
    await run(20_000)
    expect(minSy).toBeLessThanOrEqual(0.7)
    expect(swings).toBeGreaterThan(0)
    expect(fast.calls.every((c) => !c.includes('dizzy'))).toBe(true)
    expect(fast.travel.mode()).toBe('dock')

    const slow = setup()
    slow.travel.dragStart(70, 750, performance.now())
    await run(300)
    slow.travel.dragMove(80, 740)
    await run(300)
    slow.travel.dragEnd(80, 740)
    let slowSy = 1
    slow.values.scaleY.on((v) => (slowSy = Math.min(slowSy, v)))
    await run(20_000)
    expect(slowSy).toBeGreaterThan(0.75)
  })

  it('a drag starts at the press point, so the first fast move already carries Mầm', () => {
    const { travel, values } = setup()
    expect(travel.dragStart(50, 750)).toBe(true)
    travel.dragMove(300, 500)
    expect(values.x.get()).toBeCloseTo(250)
    expect(values.y.get()).toBeCloseTo(-250)
  })

  it('holding still past 90 ms before the release is a plain drop', async () => {
    const { travel, values } = setup()
    travel.dragStart(70, 750, performance.now())
    await run(16)
    travel.dragMove(400, 300)
    await run(500)
    const held = values.x.get()
    travel.dragEnd(400, 300)
    await run(100)
    expect(Math.abs(values.x.get() - held)).toBeLessThan(1)
  })

  it('cannot start a drag away from the dock', () => {
    const { travel } = setup()
    travel.dragStart(10, 10)
    expect(travel.dragStart(20, 20)).toBe(false)
  })
})

describe('Mầm welcome flight (MB-894)', () => {
  const plan = buildFlightPlan({
    vw: 1440,
    vh: 900,
    dockRect: { left: 256, top: 780 },
    size: SIZE,
  })

  function start() {
    const puff = jest.fn()
    const rig = setup({ puff })
    return { ...rig, puff }
  }

  it('flies to the end: pilot, wave, hop_down, home, puffs while airborne', async () => {
    const { travel, calls, puff, values } = start()
    let done: boolean | null = null
    void travel.welcome(plan).then((value) => (done = value))
    await run(50)
    expect(travel.mode()).toBe('welcome')
    expect(values.planeX.get()).toBeLessThan(0)
    await run(plan.duration + 100)
    expect(done).toBe(true)
    expect(travel.mode()).toBe('dock')
    expect(
      calls.filter((call) => /^(behavior|shot):/.test(call)).slice(0, 5),
    ).toEqual([
      'behavior:pilot',
      'behavior:pilot_wave',
      'behavior:pilot',
      'behavior:null',
      'shot:hop_down',
    ])
    expect(calls.slice(-3)).toEqual(['mode:dock', 'behavior:null', 'shot:null'])
    expect(puff.mock.calls.length).toBeGreaterThan(20)
    expect(values.x.get()).toBeCloseTo(0, 5)
    expect(values.y.get()).toBeCloseTo(0, 5)
  })

  it('snap cancels it at once and nothing keeps running', async () => {
    const { travel, hooks, puff, values } = start()
    let done: boolean | null = null
    void travel.welcome(plan).then((value) => (done = value))
    await run(2000)
    const puffs = puff.mock.calls.length
    travel.snap()
    expect(travel.mode()).toBe('dock')
    expect(hooks.oneShot).toHaveBeenLastCalledWith(null)
    await run(plan.duration)
    expect(done).toBe(false)
    expect(puff.mock.calls.length).toBe(puffs)
    expect(values.x.get()).toBeCloseTo(0, 5)
    expect(jest.getTimerCount()).toBe(0)
  })

  it('dispose settles a running flight as not finished', async () => {
    const { travel } = start()
    let done: boolean | null = null
    void travel.welcome(plan).then((value) => (done = value))
    await run(500)
    travel.dispose()
    await run(0)
    expect(done).toBe(false)
  })

  it('does not start away from the dock', async () => {
    const { travel } = start()
    travel.dragStart(10, 10)
    expect(await travel.welcome(plan)).toBe(false)
    expect(travel.mode()).toBe('drag')
  })
})

describe('Mầm timed scene (MB-896)', () => {
  const sample = (ms: number) => ({
    x: ms / 100,
    y: -ms / 10,
    rot: 2,
    sx: 1,
    sy: 1,
  })

  it('follows the sampler in scene mode, then lands exactly on the dock', async () => {
    const { travel, calls, values } = setup()
    let done: boolean | null = null
    void travel.scene(1000, sample).then((value) => (done = value))
    await run(500)
    expect(travel.mode()).toBe('scene')
    expect(values.x.get()).toBeGreaterThan(2)
    expect(values.y.get()).toBeLessThan(-20)
    expect(values.rotate.get()).toBe(2)
    await run(600)
    expect(done).toBe(true)
    expect(travel.mode()).toBe('dock')
    expect(calls.filter((c) => c.startsWith('mode:'))).toEqual([
      'mode:scene',
      'mode:dock',
    ])
    expect(values.x.get()).toBeCloseTo(0, 5)
    expect(values.y.get()).toBeCloseTo(0, 5)
    expect(jest.getTimerCount()).toBe(0)
  })

  it('snap and dispose cut it short and leave nothing running', async () => {
    const { travel } = setup()
    let done: boolean | null = null
    void travel.scene(1000, sample).then((value) => (done = value))
    await run(300)
    travel.snap()
    await run(50)
    expect(done).toBe(false)
    expect(travel.mode()).toBe('dock')
    expect(jest.getTimerCount()).toBe(0)
    let again: boolean | null = null
    void travel.scene(1000, sample).then((value) => (again = value))
    await run(100)
    travel.dispose()
    await run(0)
    expect(again).toBe(false)
  })

  it('does not start away from the dock', async () => {
    const { travel } = setup()
    travel.dragStart(10, 10)
    expect(await travel.scene(1000, sample)).toBe(false)
    expect(travel.mode()).toBe('drag')
  })
})

/** A card whose top edge the test moves: the climb reads it through `measure`. */
function card(initial: MamClimbRect | null) {
  let rect = initial
  return {
    measure: async () => rect,
    move: (next: MamClimbRect | null) => {
      rect = next
    },
  }
}
const at = (left: number, top: number, width = 600, height = 120) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
})

describe('Mầm travel: climb to a card and perch', () => {
  it('dives out of the dock, then climbs in two steps and reports the perch', async () => {
    const { travel, hooks, calls, values } = setup()
    void travel.climb(card(at(300, 400)))

    await run(240)
    // Still diving (in-back): below the dock, not behind the card yet.
    expect(travel.mode()).toBe('dock')
    expect(values.y.get()).toBeGreaterThan(0)
    expect(calls[0]).toBe('behavior:curious')
    // Sunk below the dock she is behind its ground line, not drawn over the tab bar.
    expect(values.clipBottom.get()).toBe(DOCK.top + SIZE)

    await run(660) // 900 ms in: the climb is not over (it takes about 1.2 s)
    expect(travel.mode()).toBe('perch')
    expect(hooks.perch).toHaveBeenLastCalledWith(null)
    // Hidden below the card's top edge and above the header.
    expect(values.clipTop.get()).toBe(76)
    expect(values.clipBottom.get()).toBe(400)

    await run(600)
    // Perched: 0.64·S above the card edge, at its right side, bubble may open.
    expect(values.y.get()).toBeCloseTo(400 - 0.64 * SIZE - 700, 0)
    expect(values.x.get()).toBeCloseTo(900 - SIZE - 28 - DOCK.left, 0)
    expect(hooks.perch).toHaveBeenLastCalledWith({
      left: 900 - SIZE - 28,
      top: 400 - 0.64 * SIZE,
      cardTop: 400,
      size: SIZE,
    })
    expect(hooks.attention).toHaveBeenCalledWith(-0.6)
    expect(calls.at(-1)).toBe('behavior:null')
    // The paws rest on the edge.
    expect(values.pawScale.get()).toBe(1)
    expect(values.pawY.get()).toBeCloseTo(400 - 9 - 700, 0)
  })

  it('a tip hop interrupted by a climb does not overwrite the dive', async () => {
    const { travel, values } = setup()
    void travel.tipHop()
    await run(80)
    void travel.climb(card(at(300, 400)))
    await run(200)
    // The stale hop would have started its own tween and reached the card by now.
    expect(travel.mode()).toBe('dock')
    expect(values.y.get()).toBeGreaterThan(0)
    await run(1800)
    expect(travel.mode()).toBe('perch')
    expect(values.y.get()).toBeCloseTo(400 - 0.64 * SIZE - 700, 0)
  })

  it('goes home with a thanks beat, or without one', async () => {
    const thanked = setup()
    void thanked.travel.climb(card(at(300, 400)))
    await run(1800)
    thanked.calls.length = 0
    void thanked.travel.home(true)
    await run(2000)
    expect(thanked.calls).toEqual([
      'behavior:happy',
      'behavior:gentle',
      'mode:dock',
      'behavior:null',
    ])
    expect(thanked.values.y.get()).toBeCloseTo(0)
    expect(thanked.values.clipBottom.get()).toBe(MAM_NO_CLIP)
    expect(thanked.values.pawScale.get()).toBe(0)

    const plain = setup()
    void plain.travel.climb(card(at(300, 400)))
    await run(1800)
    plain.calls.length = 0
    void plain.travel.home(false)
    await run(2000)
    expect(plain.calls).not.toContain('behavior:happy')
    expect(plain.calls.at(-1)).toBe('behavior:null')
  })

  it('snaps home at once, cancelling the climb', async () => {
    const { travel, values, hooks } = setup()
    void travel.climb(card(at(300, 400)))
    await run(500)
    travel.snap()
    expect(travel.mode()).toBe('dock')
    expect(values.x.get()).toBe(0)
    expect(values.y.get()).toBe(0)
    expect(values.clipBottom.get()).toBe(MAM_NO_CLIP)
    expect(hooks.perch).toHaveBeenLastCalledWith(null)
    await run(3000)
    // The cancelled sequence never resumes.
    expect(travel.mode()).toBe('dock')
    expect(values.y.get()).toBe(0)
  })

  it('retreats before climbing a second card', async () => {
    const { travel, calls, hooks, values } = setup()
    void travel.climb(card(at(300, 400)))
    await run(1800)
    calls.length = 0
    void travel.climb(card(at(300, 600)))
    await run(150)
    expect(calls).toContain('behavior:gentle')
    expect(hooks.perch).toHaveBeenLastCalledWith(null)
    await run(1800)
    expect(values.y.get()).toBeCloseTo(600 - 0.64 * SIZE - 700, 0)
    expect(hooks.perch).toHaveBeenLastCalledWith(
      expect.objectContaining({ cardTop: 600 }),
    )
  })

  it('rides the card on scroll, and reports once when it goes out of reach', async () => {
    const { travel, hooks, values, scroll } = setup()
    const page = card(at(300, 400))
    const lost = jest.fn()
    travel.onLost(lost)
    void travel.climb(page)
    await run(1800)

    page.move(at(300, 300))
    scroll()
    await run(60)
    expect(values.y.get()).toBeCloseTo(300 - 0.64 * SIZE - 700, 0)
    expect(hooks.perch).toHaveBeenLastCalledWith(
      expect.objectContaining({ cardTop: 300 }),
    )
    expect(lost).not.toHaveBeenCalled()

    // A few px under the line (rounding) is still perched.
    page.move(at(300, 76 + 0.64 * SIZE + 16 - 3))
    scroll()
    await run(60)
    expect(lost).not.toHaveBeenCalled()

    // The top edge goes under the header: out of reach, once.
    page.move(at(300, 100))
    scroll()
    await run(40)
    scroll()
    await run(40)
    expect(lost).toHaveBeenCalledTimes(1)
  })

  it('keeps following a flick after the last scroll signal, then stops measuring', async () => {
    const { travel, scroll } = setup()
    const measure = jest.fn(async () => at(300, 400))
    void travel.climb({ measure })
    await run(1800)
    scroll()
    measure.mockClear()
    await run(400)
    expect(measure.mock.calls.length).toBeGreaterThan(5)
    await run(1500)
    measure.mockClear()
    await run(400)
    expect(measure).not.toHaveBeenCalled()
  })

  it('reports a card that is gone (it no longer answers)', async () => {
    const { travel, scroll } = setup()
    const page = card(at(300, 400))
    const lost = jest.fn()
    travel.onLost(lost)
    void travel.climb(page)
    await run(1800)
    page.move(null)
    scroll()
    await run(60)
    expect(lost).toHaveBeenCalledTimes(1)
  })

  it('a card that is gone before the climb ends leaves her docked', async () => {
    const { travel, values } = setup()
    void travel.climb(card(null))
    await run(1500)
    expect(travel.mode()).toBe('dock')
    // Back up in the dock, not left sunk below it.
    expect(values.y.get()).toBeCloseTo(0, 0)
  })

  it('dismissal during the dive cancels the climb and Mầm returns to y = 0', async () => {
    const { travel, hooks, values } = setup()
    void travel.climb(card(at(300, 400)))
    await run(100)
    void travel.home(false)
    await run(2500)
    expect(travel.mode()).toBe('dock')
    expect(values.y.get()).toBeCloseTo(0)
    expect(hooks.perch.mock.calls.some(([perch]) => perch !== null)).toBe(false)
  })

  it('stops listening to the screen once she is home', async () => {
    const { travel, scrollListeners } = setup()
    void travel.climb(card(at(300, 400)))
    await run(1800)
    expect(scrollListeners.size).toBe(1)
    void travel.home(false)
    await run(2000)
    expect(scrollListeners.size).toBe(0)
  })

  describe('drop on a card (MB-819)', () => {
    it('lets go without a throw, drops out of sight and climbs the card from where it was dropped', async () => {
      const { travel, hooks, calls, values } = setup()
      travel.dragStart(70, 750)
      travel.dragMove(500, 450)
      travel.dragDrop()
      expect(travel.mode()).toBe('home')
      expect(calls).not.toContain('behavior:happy')
      const dropped = values.y.get()
      void travel.climb(card(at(300, 400)))
      await run(240)
      // Falling from the drop point, not snapped back to the dock first.
      expect(travel.mode()).toBe('home')
      expect(values.y.get()).toBeGreaterThan(dropped)
      await run(2400)
      expect(travel.mode()).toBe('perch')
      expect(hooks.perch).toHaveBeenLastCalledWith(
        expect.objectContaining({ cardTop: 400 }),
      )
    })

    it('goes straight home when the summon closed before the climb began', () => {
      const { travel, values } = setup()
      travel.dragStart(70, 750)
      travel.dragMove(500, 450)
      travel.dragDrop()
      void travel.home(false)
      expect(travel.mode()).toBe('dock')
      expect(values.y.get()).toBeCloseTo(0)
    })

    it('does nothing without a drag', () => {
      const { travel } = setup()
      travel.dragDrop()
      expect(travel.mode()).toBe('dock')
    })
  })
})

describe('a card Mầm may climb to (MB-819)', () => {
  const room = { width: 1024, height: 800, visibleTop: 76 }
  it('needs the climb room under the header and the edge on screen', () => {
    expect(mamCardHasRoom(at(300, 400), room, SIZE)).toBe(true)
    // Too close under the header for her head.
    expect(mamCardHasRoom(at(300, 100), room, SIZE)).toBe(false)
    // Too near the bottom of the window.
    expect(mamCardHasRoom(at(300, 790), room, SIZE)).toBe(false)
    // An empty box is not a card.
    expect(
      mamCardHasRoom({ left: 5, top: 400, right: 5, bottom: 400 }, room, SIZE),
    ).toBe(false)
  })

  it('on a narrow window a card just under her head room still takes her (the bubble opens under her)', () => {
    const narrow = { width: 390, height: 800, visibleTop: 76 }
    // Owner capture 2026-12-06: a full-width resource card 120 px from the top answered from the dock.
    expect(mamCardHasRoom(at(10, 200, 370), narrow, SIZE)).toBe(true)
    expect(mamCardHasRoom(at(10, 100, 370), narrow, SIZE)).toBe(false)
  })
})
