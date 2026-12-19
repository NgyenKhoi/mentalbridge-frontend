// The web hands events between features and the dock through window CustomEvents; mobile has no window, so each
// channel is one of these: a screen emits after the server confirmed a save, the dock host subscribes.
export function createMamBus<T>() {
  const listeners = new Set<(value: T) => void>()
  return {
    emit: (value: T) => listeners.forEach((listener) => listener(value)),
    subscribe(listener: (value: T) => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
