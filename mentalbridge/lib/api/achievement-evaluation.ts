/** Window event: the notification bell must reload now (socket may be down). */
export const NOTIFICATIONS_RELOAD_EVENT = 'mb:notifications-reload'

const DEBOUNCE_MS = 600
let timer: ReturnType<typeof setTimeout> | undefined

async function evaluate() {
  try {
    const response = await fetch('/api/achievements/evaluations', {
      method: 'POST',
      cache: 'no-store',
    })
    if (!response.ok) return
    const body: unknown = await response.json()
    const notified = (body as { notified?: unknown } | null)?.notified
    if (typeof notified === 'number' && notified > 0)
      window.dispatchEvent(new Event(NOTIFICATIONS_RELOAD_EVENT))
  } catch {
    // Best effort: the live pointer or the next focus refetch still covers it.
  }
}

/** Ask the server to check the caller's achievements; bursts collapse to one call. */
export function requestAchievementEvaluation() {
  if (typeof window === 'undefined') return
  clearTimeout(timer)
  timer = setTimeout(() => void evaluate(), DEBOUNCE_MS)
}
