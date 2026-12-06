// Lets another feature (Mầm's safety reply) open the crisis sheet the widget owns.
const listeners = new Set<() => void>()

export const onCrisisSupportOpen = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const openCrisisSupport = () => listeners.forEach((fn) => fn())
