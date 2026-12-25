import type { MamLoopingBehavior, MamOneShot } from '@/mam/core/mam-contract'

const PHQ9_COUNT = 9
const FORWARD_CYCLE = ['point', 'look_around', 'scratch', 'stretch'] as const
const IDLE_CYCLE = ['scratch', 'look_around', 'stretch'] as const

export type RiverMamEvent =
  | { type: 'pick' }
  | { type: 'sail'; from: number; to: number }
  | { type: 'idle'; round: number }

export const isCalmMode = (phq9Item9: number | undefined) =>
  (phq9Item9 ?? 0) >= 1

/** PHQ-9 safety persists through GAD-7; a GAD-7 item numbered 9 never resets it. */
export const screeningCalmMode = (
  instrument: 'PHQ9' | 'GAD7',
  phq9SafetyPositive: boolean,
  currentItem9Answer: number | undefined,
) =>
  phq9SafetyPositive ||
  (instrument === 'PHQ9' && isCalmMode(currentItem9Answer))

export function riverMamOneShot(
  event: RiverMamEvent,
  calm: boolean,
): MamOneShot {
  if (event.type === 'pick') return 'nod'
  if (event.type === 'idle')
    return calm ? 'look_around' : IDLE_CYCLE[event.round % IDLE_CYCLE.length]!
  if (
    calm ||
    event.to < event.from ||
    (event.from < PHQ9_COUNT && event.to >= PHQ9_COUNT)
  )
    return 'look_around'
  return FORWARD_CYCLE[event.to % FORWARD_CYCLE.length]!
}

export function riverMamBehavior(state: {
  calm: boolean
  submitting: boolean
  submitFailed: boolean
}): MamLoopingBehavior {
  if (state.calm || state.submitFailed) return 'gentle'
  return state.submitting ? 'thinking' : 'idle'
}
