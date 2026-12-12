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

HTMLCanvasElement.prototype.getContext = (() =>
  null) as unknown as HTMLCanvasElement['getContext']

const base = {
  phase: 'PHQ9' as const,
  questionIndex: 0,
  totalInPhase: 9,
  stepIndex: 0,
  answered: [],
  calm: false,
  submitting: false,
  submitFailed: false,
  pickTick: 0,
  mamVisible: true,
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
