import type {
  MamLoopingBehavior,
  MamOneShot,
} from '@/features/mam/mam-contract'

import { PHQ9_COUNT } from './river-map'

// What Mầm does on the boat. Value-independent by design (ADR 0009): the only thing an answer changes is
// calm mode, once PHQ-9 item 9 stands above "Không có gì". No celebration one-shot may ever appear here.

export const IDLE_FIRST_MS = 9000
export const IDLE_REPEAT_MS = 12000
export const DROWSY_MS = 45000

// No 'wave': its wide grin landed on "Cảm thấy chán nản, buồn rầu hoặc vô vọng".
const FORWARD_CYCLE = ['point', 'look_around', 'scratch', 'stretch'] as const
const IDLE_CYCLE = ['scratch', 'look_around', 'stretch'] as const

export const isCalmMode = (phq9Item9: number | undefined) =>
  (phq9Item9 ?? 0) >= 1

export type RiverMamEvent =
  | { type: 'pick' }
  | { type: 'sail'; from: number; to: number }
  | { type: 'idle'; round: number }

export function riverMamOneShot(
  event: RiverMamEvent,
  calm: boolean,
): MamOneShot {
  if (event.type === 'pick') return 'nod'
  if (event.type === 'idle')
    return calm ? 'look_around' : IDLE_CYCLE[event.round % IDLE_CYCLE.length]
  // Going back, or over the bridge between the parts: a quiet look, never a flourish.
  if (
    calm ||
    event.to < event.from ||
    (event.from < PHQ9_COUNT && event.to >= PHQ9_COUNT)
  )
    return 'look_around'
  return FORWARD_CYCLE[event.to % FORWARD_CYCLE.length]
}

export function riverMamBehavior(state: {
  calm: boolean
  submitting: boolean
  submitFailed: boolean
}): MamLoopingBehavior {
  if (state.calm || state.submitFailed) return 'gentle'
  return state.submitting ? 'thinking' : 'idle'
}
