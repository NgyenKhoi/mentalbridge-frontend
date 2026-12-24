// Ported from mentalbridge/features/mam/mam-summon-request.ts; keep in sync.
// A card asks the one dock host to explain it, and hands over the card itself so she can climb to it. The host
// ignores the request while hidden, suppressed or dizzy. (No pending press: the host mounts with the layout.)
import { createMamBus } from './core/mam-bus'
import type { MamIntent, MamTarget } from './core/mam-targets'
import type { CardRef } from './use-mam-target'

export type MamSummonRequest = Readonly<{
  target: MamTarget
  /** The card itself: Mầm measures it to climb there and closes when it leaves. */
  ref: CardRef
  intent: MamIntent
}>

export const mamSummonBus = createMamBus<MamSummonRequest>()
export const requestMamSummon = (request: MamSummonRequest) =>
  mamSummonBus.emit(request)
