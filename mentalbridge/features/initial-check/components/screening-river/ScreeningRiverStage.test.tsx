import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ScreeningRiverStage } from './ScreeningRiverStage'

const boatMam = vi.hoisted(() => ({
  props: [] as Array<{
    behavior?: string
    oneShot?: { kind: string; key: string | number } | null
  }>,
}))
vi.mock('@/features/mam/MamCharacter', () => ({
  MamCharacter: (props: (typeof boatMam.props)[number]) => {
    boatMam.props.push(props)
    return null
  },
}))

const onCrossed = vi.fn()
const base = {
  stepIndex: 0,
  answered: [],
  calm: false,
  submitting: false,
  submitFailed: false,
  pickTick: 0,
  mamVisible: true,
  reducedMotion: false,
  finishing: false,
  startAtDock: false,
  onCrossed,
}

const shots = () =>
  boatMam.props.flatMap((p) => (p.oneShot ? [p.oneShot.kind] : []))

describe('ScreeningRiverStage idle cues', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    boatMam.props.length = 0
  })
  afterEach(() => vi.useRealTimers())

  it('plays a small idle gesture after 9 s, then falls drowsy after 45 s, and wakes on the next pick', () => {
    const { rerender } = render(<ScreeningRiverStage {...base} />)
    act(() => vi.advanceTimersByTime(8900))
    expect(shots()).toEqual([])
    act(() => vi.advanceTimersByTime(200))
    expect(['scratch', 'look_around', 'stretch']).toContain(shots().at(-1))

    act(() => vi.advanceTimersByTime(36000))
    expect(shots().at(-1)).toBe('drowsy')

    rerender(<ScreeningRiverStage {...base} pickTick={1} />)
    expect(shots().at(-1)).toBe('wake')
    act(() => vi.advanceTimersByTime(1800))
    expect(shots().at(-1)).toBe('nod')
  })

  it('never falls drowsy or waves while calm', () => {
    render(<ScreeningRiverStage {...base} calm />)
    act(() => vi.advanceTimersByTime(60000))
    expect(shots().length).toBeGreaterThan(0)
    expect(new Set(shots())).toEqual(new Set(['look_around']))
    expect(boatMam.props.at(-1)?.behavior).toBe('gentle')
  })

  it('goes quiet while submitting and keeps the thinking loop', () => {
    render(<ScreeningRiverStage {...base} submitting />)
    act(() => vi.advanceTimersByTime(60000))
    expect(shots()).toEqual([])
    expect(boatMam.props.at(-1)?.behavior).toBe('thinking')
  })
})

describe('ScreeningRiverStage map', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    boatMam.props.length = 0
    onCrossed.mockClear()
  })
  afterEach(() => vi.useRealTimers())

  const station = (container: HTMLElement, i: number) =>
    container.querySelector(`[data-station="${i}"]`)!
  const bubble = (container: HTMLElement) =>
    container.querySelector('.sr-bubble') as HTMLElement
  const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms))

  it('marks each station by its state: answered blooms, the current one rings, the rest wait', () => {
    const { container, rerender } = render(
      <ScreeningRiverStage {...base} stepIndex={2} answered={[0, 1]} />,
    )
    expect(station(container, 0)).toHaveClass('done')
    expect(station(container, 1)).toHaveClass('done')
    expect(station(container, 2)).toHaveClass('cur')
    expect(station(container, 2)).not.toHaveClass('done')
    expect(station(container, 3)).not.toHaveClass('done')
    expect(station(container, 3)).not.toHaveClass('cur')

    rerender(
      <ScreeningRiverStage {...base} stepIndex={9} answered={[0, 1, 2, 9]} />,
    )
    expect(station(container, 9)).toHaveClass('done', 'cur')
    expect(station(container, 2)).toHaveClass('done')
    expect(container.querySelectorAll('.sr-st')).toHaveLength(16)
  })

  it('lights the harbor from GAD-7 item 6', () => {
    const { container, rerender } = render(
      <ScreeningRiverStage {...base} stepIndex={13} />,
    )
    expect(container.querySelector('.sr-harbor')).not.toHaveClass('near')
    rerender(<ScreeningRiverStage {...base} stepIndex={14} />)
    expect(container.querySelector('.sr-harbor')).toHaveClass('near')
  })

  it('says each cheer once, on arrival, and never more than four lines', async () => {
    const { container, rerender } = render(
      <ScreeningRiverStage {...base} reducedMotion stepIndex={2} />,
    )
    expect(bubble(container)).toHaveAttribute('data-show', 'false')
    rerender(<ScreeningRiverStage {...base} reducedMotion stepIndex={3} />)
    await settle()
    expect(bubble(container)).toHaveTextContent('Cứ từ từ nhé, mình ở đây')
    expect(bubble(container)).toHaveAttribute('data-show', 'true')

    await settle(3100)
    expect(bubble(container)).toHaveAttribute('data-show', 'false')

    // Back to item 3 and on to item 4 again: the line is not repeated.
    rerender(<ScreeningRiverStage {...base} reducedMotion stepIndex={2} />)
    await settle()
    rerender(<ScreeningRiverStage {...base} reducedMotion stepIndex={3} />)
    await settle()
    expect(bubble(container)).toHaveAttribute('data-show', 'false')

    const lines = new Set<string>()
    for (const step of [8, 9, 12, 15]) {
      rerender(<ScreeningRiverStage {...base} reducedMotion stepIndex={step} />)
      await settle()
      if (bubble(container).dataset.show === 'true')
        lines.add(bubble(container).textContent ?? '')
    }
    // Four lines in all (item 4 above, the crossing, GAD-7 item 4 and the last item), each once.
    expect([...lines]).toEqual([
      'Xong phần 1 rồi! Qua cầu nào',
      'Cố lên, còn 4 câu nữa thôi',
      'Câu cuối rồi, sắp xong rồi!',
    ])
  })

  it('says nothing while calm, over the bridge or at the end', async () => {
    const { container, rerender } = render(
      <ScreeningRiverStage {...base} calm reducedMotion stepIndex={2} />,
    )
    for (const step of [3, 8, 9, 12, 15]) {
      rerender(
        <ScreeningRiverStage {...base} calm reducedMotion stepIndex={step} />,
      )
      await settle()
      expect(bubble(container)).toHaveAttribute('data-show', 'false')
      expect(bubble(container)).toHaveTextContent('')
    }
  })

  it('crosses the bridge from item 9 to GAD-7 item 1: the boat parks, Mầm walks, the orange boat takes her on', async () => {
    const { container, rerender } = render(
      <ScreeningRiverStage {...base} stepIndex={8} />,
    )
    const hull = () =>
      container.querySelector('.sr-map > g:last-child path:nth-child(2)')
    const parked = () => container.querySelector('.sr-map > g[opacity]')
    expect(hull()).toHaveAttribute('fill', '#1e7a52')

    rerender(<ScreeningRiverStage {...base} stepIndex={9} />)
    await settle(1500)
    // Past the first sail: on the bridge, the green boat parked at the dock, Mầm not yet across.
    expect(onCrossed).not.toHaveBeenCalled()
    expect(parked()).toHaveAttribute('opacity', '1')

    await settle(9000)
    expect(onCrossed).toHaveBeenCalledTimes(1)
    expect(hull()).toHaveAttribute('fill', '#c98a2c')
    expect(bubble(container)).toHaveTextContent('Xong phần 1 rồi! Qua cầu nào')
  })

  it('snaps under reduced motion and reports the crossing at once', async () => {
    const { container, rerender } = render(
      <ScreeningRiverStage {...base} reducedMotion stepIndex={8} />,
    )
    rerender(<ScreeningRiverStage {...base} reducedMotion stepIndex={9} />)
    await settle()
    expect(onCrossed).toHaveBeenCalledTimes(1)
    expect(container.querySelector('.sr-stage')).toHaveAttribute(
      'data-motion',
      'off',
    )
  })

  it('starts a resumed screening at the reach 2 dock and sails on to GAD-7 item 1', async () => {
    render(<ScreeningRiverStage {...base} stepIndex={9} startAtDock />)
    await settle(300)
    // No bridge to cross: the resume is a short sail, not a crossing.
    await settle(2000)
    expect(onCrossed).not.toHaveBeenCalled()
  })

  it('lets birds fly and fish jump only while motion is on', async () => {
    const visible = (c: HTMLElement) =>
      c.querySelectorAll('.sr-animals g[visibility="visible"]').length
    const duck = (c: HTMLElement) =>
      c.querySelector('.sr-animals > g')!.getAttribute('transform')

    const moving = render(<ScreeningRiverStage {...base} />)
    const duckAtStart = duck(moving.container)
    await settle(2500)
    expect(visible(moving.container)).toBeGreaterThan(0)
    expect(duck(moving.container)).not.toBe(duckAtStart)
    moving.unmount()

    const still = render(<ScreeningRiverStage {...base} reducedMotion />)
    const stillAtStart = duck(still.container)
    await settle(2500)
    expect(visible(still.container)).toBe(0)
    expect(duck(still.container)).toBe(stillAtStart)
    expect(
      still.container.querySelector('.sr-fx g[visibility="visible"]'),
    ).toBeNull()
  })

  it('sails into the harbor on finish, with sparkles only when not calm', async () => {
    const sparks = (c: HTMLElement) =>
      [...c.querySelectorAll('.sr-fx circle[fill="#fff3a3"]')].filter(
        (s) => Number(s.getAttribute('opacity')) > 0,
      ).length

    const joyful = render(<ScreeningRiverStage {...base} stepIndex={15} />)
    joyful.rerender(<ScreeningRiverStage {...base} stepIndex={15} finishing />)
    await settle(3000)
    expect(sparks(joyful.container)).toBeGreaterThan(0)
    joyful.unmount()

    const calm = render(<ScreeningRiverStage {...base} stepIndex={15} calm />)
    calm.rerender(
      <ScreeningRiverStage {...base} stepIndex={15} calm finishing />,
    )
    await settle(3000)
    expect(sparks(calm.container)).toBe(0)
  })
})
