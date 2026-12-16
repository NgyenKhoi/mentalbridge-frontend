// Which feed media are on screen. The feed list reports it from its viewability callback and a feed video reads only
// its own answer, so scrolling never re-renders a post. `null` means no feed list is showing (a post detail, a grid):
// everything counts as in view there.
import { useSyncExternalStore } from 'react'

let inView: ReadonlySet<string> | null = null
const listeners = new Set<() => void>()

export function setFeedMediaInView(ids: ReadonlySet<string> | null) {
  if (
    inView === ids ||
    (inView &&
      ids &&
      inView.size === ids.size &&
      [...ids].every(inView.has, inView))
  )
    return
  inView = ids
  listeners.forEach((listener) => listener())
}

export const useFeedMediaInView = (mediaId: string) =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => inView === null || inView.has(mediaId),
    () => true,
  )
