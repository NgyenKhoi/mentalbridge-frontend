// A screen scrolled (or resized): the card Mầm sits on has moved. The shared Screen emits here; she also follows every
// touch and keeps following for a moment after the last one, which covers a flick's momentum on a screen that
// scrolls by itself.
import { createMamBus } from './core/mam-bus'

const bus = createMamBus<void>()
let watchers = 0
const watchChanged = new Set<() => void>()
const notifyWatch = () => watchChanged.forEach((listener) => listener())

export const emitMamScroll = () => bus.emit()
export const subscribeMamScroll = (listener: () => void) => {
  const off = bus.subscribe(listener)
  watchers += 1
  notifyWatch()
  return () => {
    off()
    watchers -= 1
    notifyWatch()
  }
}

/** Whether anyone listens (she is perched on a card): the shared Screen sends scroll events only then. */
export const mamScrollWatched = () => watchers > 0
export const subscribeMamScrollWatch = (listener: () => void) => {
  watchChanged.add(listener)
  return () => {
    watchChanged.delete(listener)
  }
}
