import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createMamTravel, isMamCardOnScreen } from './mam-travel'
import { buildFlightPlan } from './mam-welcome-flight'

const SIZE = 96
const DOCK = new DOMRect(24, 700, SIZE, SIZE)

function box(rect: DOMRect) {
  const element = document.createElement('div')
  element.getBoundingClientRect = () => rect
  document.body.appendChild(element)
  return element
}

function setup() {
  const calls: string[] = []
  const hooks = {
    mode: vi.fn((mode: string) => calls.push(`mode:${mode}`)),
    behavior: vi.fn((behavior: string | null) =>
      calls.push(`behavior:${behavior}`),
    ),
    oneShot: vi.fn((kind: string | null) => calls.push(`shot:${kind}`)),
    attention: vi.fn(),
    perch: vi.fn(),
    asleep: vi.fn((asleep: boolean) => calls.push(`asleep:${asleep}`)),
  }
  const travel = createMamTravel(hooks)
  const root = box(DOCK)
  const layer = box(DOCK)
  travel.attach({ root, size: SIZE })
  travel.setLayer(layer)
  const header = box(new DOMRect(0, 0, 1024, 76))
  header.className = 'ref-topbar'
  return { travel, hooks, calls, layer, root }
}

const run = (ms: number) => vi.advanceTimersByTimeAsync(ms)

describe('Mầm travel', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
  })
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('dives out of the dock, then climbs in two steps and reports the perch', async () => {
    const { travel, hooks, calls, layer } = setup()
    const card = box(new DOMRect(300, 400, 600, 120))
    void travel.climb(card)

    await run(240)
    // Still diving (in-back): below the dock, not behind the card yet.
    expect(travel.mode()).toBe('dock')
    expect(travel.values.y.get()).toBeGreaterThan(0)
    expect(calls[0]).toBe('behavior:curious')

    await run(660) // 900 ms in: the climb is not over (it takes about 1.2 s)
    expect(travel.mode()).toBe('perch')
    expect(hooks.perch).toHaveBeenLastCalledWith(null)
    expect(layer.style.clipPath).toContain('inset(')

    await run(600)
    // Perched: 0.64·S above the card edge, at its right side, bubble may open.
    expect(travel.values.y.get()).toBeCloseTo(400 - 0.64 * SIZE - 700, 0)
    expect(travel.values.x.get()).toBeCloseTo(900 - SIZE - 28 - 24, 0)
    expect(hooks.perch).toHaveBeenLastCalledWith({
      left: 900 - SIZE - 28,
      top: 400 - 0.64 * SIZE,
      cardTop: 400,
      size: SIZE,
    })
    expect(hooks.attention).toHaveBeenCalledWith(-0.6)
    expect(calls.at(-1)).toBe('behavior:null')
  })

  it('perches on a marked inner surface, not the target top edge', async () => {
    const { travel, hooks } = setup()
    // A section whose heading row (top 300) sits above its first card (top 400).
    const section = box(new DOMRect(300, 300, 600, 400))
    const card = box(new DOMRect(300, 400, 600, 120))
    card.setAttribute('data-mam-perch', '')
    section.appendChild(card)
    void travel.climb(section)
    await run(1800)
    expect(travel.values.y.get()).toBeCloseTo(400 - 0.64 * SIZE - 700, 0)
    expect(hooks.perch).toHaveBeenLastCalledWith(
      expect.objectContaining({ cardTop: 400 }),
    )
  })

  it('goes home with a thanks beat, or without one', async () => {
    const thanked = setup()
    const card = box(new DOMRect(300, 400, 600, 120))
    void thanked.travel.climb(card)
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
    expect(thanked.travel.values.y.get()).toBeCloseTo(0)
    expect(thanked.layer.style.clipPath).toBe('')

    const plain = setup()
    void plain.travel.climb(card)
    await run(1800)
    plain.calls.length = 0
    void plain.travel.home(false)
    await run(2000)
    expect(plain.calls).not.toContain('behavior:happy')
    expect(plain.calls.at(-1)).toBe('behavior:null')
  })

  it('snaps home at once, cancelling the climb', async () => {
    const { travel, layer } = setup()
    const card = box(new DOMRect(300, 400, 600, 120))
    void travel.climb(card)
    await run(500)
    travel.snap()
    expect(travel.mode()).toBe('dock')
    expect(travel.values.x.get()).toBe(0)
    expect(travel.values.y.get()).toBe(0)
    expect(layer.style.clipPath).toBe('')
    await run(3000)
    // The cancelled sequence never resumes.
    expect(travel.mode()).toBe('dock')
    expect(travel.values.y.get()).toBe(0)
  })

  it('retreats before climbing a second card', async () => {
    const { travel, calls, hooks } = setup()
    const first = box(new DOMRect(300, 400, 600, 120))
    const second = box(new DOMRect(300, 600, 600, 120))
    void travel.climb(first)
    await run(1800)
    calls.length = 0
    void travel.climb(second)
    await run(150)
    expect(calls).toContain('behavior:gentle')
    expect(hooks.perch).toHaveBeenLastCalledWith(null)
    await run(1800)
    expect(travel.values.y.get()).toBeCloseTo(600 - 0.64 * SIZE - 700, 0)
    expect(hooks.perch).toHaveBeenLastCalledWith(
      expect.objectContaining({ cardTop: 600 }),
    )
  })

  it('follows the card on scroll and reports once when it scrolls out of reach', async () => {
    const { travel, hooks } = setup()
    let rect = new DOMRect(300, 400, 600, 120)
    const card = box(rect)
    card.getBoundingClientRect = () => rect
    const lost = vi.fn()
    travel.onLost(lost)
    void travel.climb(card)
    await run(1800)

    rect = new DOMRect(300, 300, 600, 120)
    window.dispatchEvent(new Event('scroll'))
    await run(40)
    expect(travel.values.y.get()).toBeCloseTo(300 - 0.64 * SIZE - 700, 0)
    expect(hooks.perch).toHaveBeenLastCalledWith(
      expect.objectContaining({ cardTop: 300 }),
    )
    expect(lost).not.toHaveBeenCalled()

    // A few px under the line (smooth-scroll rounding) is still perched.
    Object.defineProperty(window, 'scrollY', { value: 200, configurable: true })
    rect = new DOMRect(300, 76 + 0.64 * SIZE + 16 - 3, 600, 120)
    window.dispatchEvent(new Event('scroll'))
    await run(40)
    expect(lost).not.toHaveBeenCalled()

    // The top edge goes under the header: the page is scrolled, so it closes.
    Object.defineProperty(window, 'scrollY', { value: 200, configurable: true })
    rect = new DOMRect(300, 100, 600, 120)
    window.dispatchEvent(new Event('scroll'))
    window.dispatchEvent(new Event('scroll'))
    await run(40)
    expect(lost).toHaveBeenCalledTimes(1)
  })

  it('reports an unmounted card', async () => {
    const { travel } = setup()
    const card = box(new DOMRect(300, 400, 600, 120))
    const lost = vi.fn()
    travel.onLost(lost)
    void travel.climb(card)
    await run(1800)
    card.remove()
    window.dispatchEvent(new Event('resize'))
    await run(40)
    expect(lost).toHaveBeenCalledTimes(1)
  })

  it('yawns upright for 2.5 s, then lies down asleep, and wakes with a happy beat', async () => {
    const { travel, calls } = setup()
    void travel.sleep()
    await run(100)
    // Drowsy plays upright: not asleep, not lying down.
    expect(calls).toEqual(['shot:drowsy'])
    await run(2300)
    expect(calls).toEqual(['shot:drowsy'])
    expect(travel.values.rotate.get()).toBe(0)
    // Then the lie-down, with the asset already on its sleep face.
    await run(200)
    expect(calls).toEqual([
      'shot:drowsy',
      'asleep:true',
      'behavior:sleep',
      'shot:null',
    ])
    await run(900)
    expect(travel.values.rotate.get()).toBeCloseTo(-78, 0)

    calls.length = 0
    void travel.wake()
    await run(3000)
    // The Rive wake replaces the old curious step; hop, squash and happy stay.
    expect(calls).toEqual([
      'behavior:null',
      'shot:wake',
      'asleep:false',
      'behavior:happy',
      'behavior:null',
    ])
    expect(travel.values.rotate.get()).toBeCloseTo(0)
  })

  it('input during the yawn stands Mầm back up instead of lying down', async () => {
    const { travel, calls } = setup()
    void travel.sleep()
    await run(1000)
    travel.stir()
    // Owner animation map #13: Mầm perks up with the wake one-shot.
    expect(calls).toEqual(['shot:drowsy', 'shot:wake'])
    await run(4000)
    expect(travel.isAsleep()).toBe(false)
    expect(travel.values.rotate.get()).toBe(0)
    expect(calls).toEqual(['shot:drowsy', 'shot:wake'])
    // Nothing to stir once it is not yawning.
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

  it('a wake cut short by a snap clears its Rive one-shot too', async () => {
    const { travel, calls } = setup()
    void travel.sleep()
    await run(3400)
    calls.length = 0
    void travel.wake()
    await run(300)
    travel.snap()
    expect(calls.at(-1)).toBe('behavior:null')
    expect(calls).toContain('shot:null')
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
    expect(quiet.travel.values.rotate.get()).toBe(0)
  })

  it('a drag follows the pointer, a throw flies, and Mầm hops home to the dock', async () => {
    const { travel, calls } = setup()
    expect(travel.dragStart(70, 750)).toBe(true)
    expect(travel.mode()).toBe('drag')
    // Held by the pointer: the looping dangle, for the whole drag.
    expect(calls.at(-1)).toBe('behavior:dangle')
    travel.dragMove(400, 300)
    expect(travel.values.x.get()).toBeCloseTo(400 - 70)
    expect(travel.values.y.get()).toBeCloseTo(300 - 750 + 0, 0)
    // Dragged left while moving right: tilts against the motion.
    expect(travel.values.rotate.get()).toBeLessThan(0)

    travel.dragEnd()
    expect(travel.mode()).toBe('fly')
    expect(calls).toContain('behavior:happy')
    await run(20_000)
    expect(travel.mode()).toBe('dock')
    expect(travel.values.x.get()).toBeCloseTo(0, 0)
    expect(travel.values.y.get()).toBeCloseTo(0, 0)
    expect(calls.at(-1)).toBe('behavior:null')
  })

  it('owner map #5: no one-shot while she flies, then hop_down as she hops home', async () => {
    const { travel, calls } = setup()
    travel.dragStart(70, 750)
    travel.dragMove(400, 300)
    travel.dragEnd()
    expect(calls).not.toContain('shot:hop_down')
    await run(20_000)
    expect(calls.filter((c) => c === 'shot:hop_down')).toHaveLength(1)
    // It starts after the landing's happy look, before the last step home.
    expect(calls.indexOf('shot:hop_down')).toBeGreaterThan(
      calls.lastIndexOf('behavior:gentle'),
    )
    expect(travel.mode()).toBe('dock')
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

  it('a fast throw lands harder and shakes off, a slow one does not', async () => {
    const fast = setup()
    fast.travel.dragStart(70, 750, performance.now())
    await run(16)
    fast.travel.dragMove(500, 300)
    fast.travel.dragEnd(500, 300)
    let minSy = 1
    fast.travel.values.scaleY.on('change', (v) => (minSy = Math.min(minSy, v)))
    let swings = 0
    fast.travel.values.rotate.on('change', (v) => v > 4 && (swings += 1))
    await run(20_000)
    expect(minSy).toBeLessThanOrEqual(0.7)
    expect(swings).toBeGreaterThan(0)
    // Dizzy is only the failed renderer: the host never asks for it.
    expect(fast.calls.every((c) => !c.includes('dizzy'))).toBe(true)
    expect(fast.travel.mode()).toBe('dock')

    const slow = setup()
    slow.travel.dragStart(70, 750, performance.now())
    await run(300)
    slow.travel.dragMove(80, 740)
    await run(300)
    slow.travel.dragEnd(80, 740)
    let slowSy = 1
    slow.travel.values.scaleY.on(
      'change',
      (v) => (slowSy = Math.min(slowSy, v)),
    )
    await run(20_000)
    expect(slowSy).toBeGreaterThan(0.75)
  })

  it('cannot start a drag away from the dock', async () => {
    const { travel } = setup()
    void travel.climb(box(new DOMRect(300, 400, 600, 120)))
    await run(1800)
    expect(travel.dragStart(10, 10)).toBe(false)
  })
  // ---- Round 1 review: cancellation, dismissal, drag bookkeeping ----------

  // Counts every motion-value write, so "no later writes" is checkable.
  const writes = (travel: ReturnType<typeof setup>['travel']) => {
    let count = 0
    for (const key of ['x', 'y', 'rotate', 'scaleX', 'scaleY'] as const)
      travel.values[key].on('change', () => {
        count += 1
      })
    return () => count
  }

  it('a tip hop interrupted by a climb does not overwrite the dive', async () => {
    const { travel } = setup()
    const card = box(new DOMRect(300, 400, 600, 120))
    void travel.tipHop()
    await run(80)
    void travel.climb(card)
    await run(200)
    // The stale hop would have started its own tween and reached the card by now.
    expect(travel.mode()).toBe('dock')
    expect(travel.values.y.get()).toBeGreaterThan(0)
    await run(1800)
    expect(travel.mode()).toBe('perch')
    expect(travel.values.y.get()).toBeCloseTo(400 - 0.64 * SIZE - 700, 0)
  })

  it('disposing during a tip hop stops every later write', async () => {
    const { travel } = setup()
    void travel.tipHop()
    await run(80)
    travel.dispose()
    const count = writes(travel)
    await run(2000)
    expect(count()).toBe(0)
  })

  it.each([
    ['rotation', 400],
    ['squash', 900],
  ])(
    'a wake interrupted during its %s stops at the snap',
    async (_part, at) => {
      const { travel, hooks } = setup()
      void travel.sleep()
      await run(3400)
      void travel.wake(false)
      await run(at)
      travel.snap()
      const count = writes(travel)
      const calls = hooks.behavior.mock.calls.length
      await run(3000)
      expect(count()).toBe(0)
      expect(hooks.behavior.mock.calls.length).toBe(calls)
      expect(travel.values.rotate.get()).toBe(0)
    },
  )

  it('disposing during a wake stops every later write', async () => {
    const { travel } = setup()
    void travel.sleep()
    await run(3400)
    void travel.wake(false)
    await run(400)
    travel.dispose()
    const count = writes(travel)
    await run(3000)
    expect(count()).toBe(0)
  })

  it('a snap during the sleep transform lands in the settled sleep pose', async () => {
    const { travel, hooks } = setup()
    void travel.sleep()
    await run(2800)
    travel.snap()
    expect(travel.isAsleep()).toBe(true)
    expect(travel.values.rotate.get()).toBe(-78)
    expect(travel.values.y.get()).toBeCloseTo(SIZE * 0.2)
    expect(hooks.behavior).toHaveBeenLastCalledWith('sleep')
    const count = writes(travel)
    await run(2000)
    expect(count()).toBe(0)
  })

  it('dismissal during the dive cancels the climb and Mầm returns to y = 0', async () => {
    const { travel, hooks } = setup()
    const card = box(new DOMRect(300, 400, 600, 120))
    void travel.climb(card)
    await run(100)
    void travel.home(false)
    await run(2500)
    expect(travel.mode()).toBe('dock')
    expect(travel.values.y.get()).toBeCloseTo(0)
    expect(hooks.perch.mock.calls.some(([perch]) => perch !== null)).toBe(false)
  })

  it('dismissal during the preparatory scroll cancels the climb', async () => {
    const { travel, hooks } = setup()
    Object.defineProperty(window, 'scrollY', { value: 300, configurable: true })
    window.scrollBy = vi.fn() as unknown as typeof window.scrollBy
    const card = box(new DOMRect(300, 100, 600, 120))
    // Under the header and still moving for a while: makeRoom keeps waiting.
    const t0 = performance.now()
    card.getBoundingClientRect = () =>
      new DOMRect(
        300,
        100 + Math.min(53, (performance.now() - t0) * 0.05),
        600,
        120,
      )
    void travel.climb(card)
    await run(500) // past the dive, inside makeRoom
    expect(travel.mode()).toBe('dock')
    void travel.home(false)
    await run(2500)
    expect(travel.mode()).toBe('dock')
    expect(travel.values.y.get()).toBeCloseTo(0)
    expect(hooks.perch.mock.calls.some(([perch]) => perch !== null)).toBe(false)
  })

  it('a drag starts at the press point, so the first fast move already carries Mầm', () => {
    const { travel } = setup()
    // Pressed at (50, 750) on the dock at (24, 700); one move to (300, 500).
    expect(travel.dragStart(50, 750)).toBe(true)
    travel.dragMove(300, 500)
    expect(travel.values.x.get()).toBeCloseTo(250)
    expect(travel.values.y.get()).toBeCloseTo(-250)
  })

  it('a fast first move releases into a throw that carries the movement', async () => {
    const { travel } = setup()
    travel.dragStart(50, 750, performance.now())
    await run(16)
    travel.dragMove(300, 500)
    const dragged = travel.values.x.get()
    travel.dragEnd(300, 500)
    expect(travel.mode()).toBe('fly')
    await run(100)
    expect(travel.values.x.get()).toBeGreaterThan(dragged + 20)
  })

  it('holding still past 90 ms before the release is a plain drop', async () => {
    const { travel } = setup()
    travel.dragStart(70, 750, performance.now())
    await run(16)
    travel.dragMove(400, 300)
    await run(500)
    const held = travel.values.x.get()
    travel.dragEnd(400, 300)
    await run(100)
    // No sideways speed left over from the old flick.
    expect(Math.abs(travel.values.x.get() - held)).toBeLessThan(1)
  })

  describe('drop on a card (MB-819)', () => {
    it('lets go without a throw, drops out of sight and climbs the card from where it was dropped', async () => {
      const { travel, hooks, calls } = setup()
      const card = box(new DOMRect(300, 400, 600, 120))
      travel.dragStart(70, 750)
      travel.dragMove(500, 450)
      travel.dragDrop()
      expect(travel.mode()).toBe('home')
      expect(calls).not.toContain('behavior:happy')
      const dropped = travel.values.y.get()
      void travel.climb(card)
      await run(240)
      // Falling from the drop point, not snapped back to the dock first.
      expect(travel.mode()).toBe('home')
      expect(travel.values.y.get()).toBeGreaterThan(dropped)
      await run(2400)
      expect(travel.mode()).toBe('perch')
      expect(hooks.perch).toHaveBeenLastCalledWith(
        expect.objectContaining({ cardTop: 400 }),
      )
    })

    it('goes straight home when the summon closed before the climb began', () => {
      const { travel } = setup()
      travel.dragStart(70, 750)
      travel.dragMove(500, 450)
      travel.dragDrop()
      void travel.home(false)
      expect(travel.mode()).toBe('dock')
      expect(travel.values.y.get()).toBeCloseTo(0)
    })

    it('does nothing without a drag', () => {
      const { travel } = setup()
      travel.dragDrop()
      expect(travel.mode()).toBe('dock')
    })
  })

  describe('a card Mầm may point at (MB-819)', () => {
    beforeEach(() => {
      Object.defineProperty(window, 'innerHeight', {
        value: 800,
        configurable: true,
      })
      Object.defineProperty(window, 'innerWidth', {
        value: 1024,
        configurable: true,
      })
      box(new DOMRect(0, 0, 1024, 76)).className = 'ref-topbar'
    })

    it.each([
      ['below the header', new DOMRect(100, 300, 600, 120), true],
      ['its top edge under the header', new DOMRect(100, 40, 600, 120), false],
      ['below the viewport', new DOMRect(100, 900, 600, 120), false],
      ['no box', new DOMRect(), false],
    ])('%s', (_name, rect, expected) => {
      expect(isMamCardOnScreen(box(rect))).toBe(expected)
    })

    it('needs the card on the page and painted', () => {
      const card = box(new DOMRect(100, 300, 600, 120))
      card.style.visibility = 'hidden'
      expect(isMamCardOnScreen(card)).toBe(false)
      card.style.visibility = ''
      card.remove()
      expect(isMamCardOnScreen(card)).toBe(false)
    })

    it('reads the marked inner surface as the top edge', () => {
      const section = box(new DOMRect(100, 20, 600, 500))
      const inner = box(new DOMRect(100, 300, 600, 120))
      inner.setAttribute('data-mam-perch', '')
      section.appendChild(inner)
      expect(isMamCardOnScreen(section)).toBe(true)
    })
  })
})

describe('Mầm welcome flight (MB-894)', () => {
  const plan = buildFlightPlan({
    vw: 1440,
    vh: 900,
    dockRect: { left: 256, top: 780 },
    size: SIZE,
  })
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  function start() {
    const { hooks, calls } = setup()
    const puff = vi.fn()
    const flying = createMamTravel({ ...hooks, puff })
    flying.attach({ root: box(DOCK), size: SIZE })
    return { travel: flying, hooks, calls, puff }
  }

  it('flies to the end: pilot, wave, hop_down, home, puffs while airborne', async () => {
    const { travel, calls, puff } = start()
    let done: boolean | null = null
    void travel.welcome(plan).then((value) => (done = value))
    await vi.advanceTimersByTimeAsync(50)
    expect(travel.mode()).toBe('welcome')
    expect(travel.values.planeX.get()).toBeLessThan(0)
    await vi.advanceTimersByTimeAsync(plan.duration + 100)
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
    expect(travel.values.x.get()).toBeCloseTo(0, 5)
    expect(travel.values.y.get()).toBeCloseTo(0, 5)
  })

  it('snap cancels it at once and nothing keeps running', async () => {
    const { travel, hooks, puff } = start()
    let done: boolean | null = null
    void travel.welcome(plan).then((value) => (done = value))
    await vi.advanceTimersByTimeAsync(2000)
    const puffs = puff.mock.calls.length
    travel.snap()
    expect(travel.mode()).toBe('dock')
    expect(hooks.oneShot).toHaveBeenLastCalledWith(null)
    await vi.advanceTimersByTimeAsync(plan.duration)
    expect(done).toBe(false)
    expect(puff.mock.calls.length).toBe(puffs)
    expect(travel.values.x.get()).toBeCloseTo(0, 5)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('dispose settles a running flight as not finished', async () => {
    const { travel } = start()
    let done: boolean | null = null
    void travel.welcome(plan).then((value) => (done = value))
    await vi.advanceTimersByTimeAsync(500)
    travel.dispose()
    await vi.advanceTimersByTimeAsync(0)
    expect(done).toBe(false)
  })

  it('does not start away from the dock or while asleep', async () => {
    const { travel } = start()
    travel.dragStart(10, 10)
    expect(await travel.welcome(plan)).toBe(false)
    expect(travel.mode()).toBe('drag')
  })
})

describe('Mầm timed scene (MB-896)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })
  const frame = (ms: number) => ({
    x: ms / 100,
    y: -ms / 10,
    rot: 2,
    sx: 1,
    sy: 1,
  })

  it('follows the sampler in scene mode, then lands exactly on the dock', async () => {
    const { travel, calls } = setup()
    let done: boolean | null = null
    void travel.scene(1000, frame).then((value) => (done = value))
    await vi.advanceTimersByTimeAsync(500)
    expect(travel.mode()).toBe('scene')
    expect(travel.values.x.get()).toBeGreaterThan(2)
    expect(travel.values.y.get()).toBeLessThan(-20)
    expect(travel.values.rotate.get()).toBe(2)
    await vi.advanceTimersByTimeAsync(600)
    expect(done).toBe(true)
    expect(travel.mode()).toBe('dock')
    expect(calls.filter((c) => c.startsWith('mode:'))).toEqual([
      'mode:scene',
      'mode:dock',
    ])
    expect(travel.values.x.get()).toBeCloseTo(0, 5)
    expect(travel.values.y.get()).toBeCloseTo(0, 5)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('snap and dispose cut it short and leave nothing running', async () => {
    const { travel } = setup()
    let done: boolean | null = null
    void travel.scene(1000, frame).then((value) => (done = value))
    await vi.advanceTimersByTimeAsync(300)
    travel.snap()
    await vi.advanceTimersByTimeAsync(50)
    expect(done).toBe(false)
    expect(travel.mode()).toBe('dock')
    expect(vi.getTimerCount()).toBe(0)
    let again: boolean | null = null
    void travel.scene(1000, frame).then((value) => (again = value))
    await vi.advanceTimersByTimeAsync(100)
    travel.dispose()
    await vi.advanceTimersByTimeAsync(0)
    expect(again).toBe(false)
  })

  it('does not start away from the dock', async () => {
    const { travel } = setup()
    travel.dragStart(10, 10)
    expect(await travel.scene(1000, frame)).toBe(false)
    expect(travel.mode()).toBe('drag')
  })
})
