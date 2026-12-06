// A screen scrolled (or resized): the card Mầm sits on has moved. The shared Screen emits here; she also follows every
// touch and keeps following for a moment after the last one, which covers a flick's momentum on a screen that
// scrolls by itself.
import { createMamBus } from './core/mam-bus'

const bus = createMamBus<void>()
export const emitMamScroll = () => bus.emit()
export const subscribeMamScroll = (listener: () => void) =>
  bus.subscribe(listener)
