/** Window event: the notification bell must reload now (socket may be down). */
export const NOTIFICATIONS_RELOAD_EVENT = 'mb:notifications-reload'

let inflight = false
let pending = false

async function evaluate() {
  inflight = true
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
  } finally {
    inflight = false
    if (pending) {
      pending = false
      void evaluate()
    }
  }
}

/** Ask the server to check the caller's achievements now; calls made while one runs collapse into one follow-up. */
export function requestAchievementEvaluation() {
  if (typeof window === 'undefined') return
  if (inflight) pending = true
  else void evaluate()
}
