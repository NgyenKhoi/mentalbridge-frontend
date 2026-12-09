import { matchesAppointmentFilter } from '@/features/appointments/model/appointment-view'
import type { Appointment } from '@/lib/consultation/consultation-validation'

export type ExpertFilter = 'all' | 'upcoming'

/** One specialist and every openable session the user has with them. */
export type ExpertGroup = Readonly<{
  /** Grouping key: the specialist's account id. */
  id: string
  name: string
  initials: string
  /** Newest session first. */
  sessions: readonly Appointment[]
  latest: Appointment
  upcomingCount: number
}>

export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'CG'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[parts.length - 2][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function isUpcoming(appointment: Appointment, now: number) {
  return matchesAppointmentFilter(appointment, 'upcoming', now)
}

const byStartDesc = (a: Appointment, b: Appointment) =>
  Date.parse(b.scheduledStartAt) - Date.parse(a.scheduledStartAt)

/** Groups by specialist; the expert with the most recent session comes first. */
export function groupByExpert(
  appointments: readonly Appointment[],
  now: number,
): ExpertGroup[] {
  return groupBy(
    appointments,
    now,
    (a) => a.specialistAccountId,
    (a) => a.specialistDisplayName,
    'Chuyên gia',
  )
}

/**
 * The specialist's side: one group per client. Consultation has no client
 * account, so Care's continuity list supplies it; an appointment Care does not
 * know stays a group of its own rather than joining a stranger's.
 */
export function groupByClient(
  appointments: readonly Appointment[],
  now: number,
  clients: Readonly<
    Record<string, Readonly<{ accountId: string; name: string }>>
  >,
): ExpertGroup[] {
  return groupBy(
    appointments,
    now,
    (a) => clients[a.id]?.accountId ?? `appointment-${a.id}`,
    (a) => clients[a.id]?.name,
    'Khách hàng',
  )
}

function groupBy(
  appointments: readonly Appointment[],
  now: number,
  keyOf: (appointment: Appointment) => string,
  nameOf: (appointment: Appointment) => string | undefined,
  fallbackName: string,
): ExpertGroup[] {
  const byKey = new Map<string, Appointment[]>()
  for (const appointment of appointments) {
    const list = byKey.get(keyOf(appointment)) ?? []
    list.push(appointment)
    byKey.set(keyOf(appointment), list)
  }
  return [...byKey.entries()]
    .map(([id, list]) => {
      const sessions = [...list].sort(byStartDesc)
      const name =
        sessions.map(nameOf).find((value) => value?.trim()) ?? fallbackName
      return {
        id,
        name,
        initials: initialsOf(name),
        sessions,
        latest: sessions[0],
        upcomingCount: sessions.filter((s) => isUpcoming(s, now)).length,
      }
    })
    .sort((a, b) => byStartDesc(a.latest, b.latest))
}

export function filterExperts(
  groups: readonly ExpertGroup[],
  filter: ExpertFilter,
  query: string,
) {
  const q = query.trim().toLowerCase()
  return groups.filter(
    (group) =>
      (filter === 'all' || group.upcomingCount > 0) &&
      (!q || group.name.toLowerCase().includes(q)),
  )
}

/** The earliest session that has not ended yet, across all experts. */
export function nextUpcoming(groups: readonly ExpertGroup[], now: number) {
  let best: { group: ExpertGroup; appointment: Appointment } | null = null
  for (const group of groups) {
    for (const appointment of group.sessions) {
      if (!isUpcoming(appointment, now)) continue
      if (
        !best ||
        Date.parse(appointment.scheduledStartAt) <
          Date.parse(best.appointment.scheduledStartAt)
      ) {
        best = { group, appointment }
      }
    }
  }
  return best
}

/** The session a conversation opens on: the next one ahead, else the newest. */
export function defaultSession(group: ExpertGroup, now: number) {
  const ahead = group.sessions.filter((s) => isUpcoming(s, now))
  return ahead.length > 0 ? ahead[ahead.length - 1] : group.latest
}

/**
 * Resolves `?appointmentId=` (deep links from notifications) and
 * `?specialist=` to an expert and a selected session. An appointment id wins;
 * unknown ids fall back to the directory (null).
 */
export function resolveConversation(
  groups: readonly ExpertGroup[],
  params: { specialist?: string | null; appointmentId?: string | null },
  now: number,
): { group: ExpertGroup; selected: Appointment } | null {
  if (params.appointmentId) {
    for (const group of groups) {
      const selected = group.sessions.find((s) => s.id === params.appointmentId)
      if (selected) return { group, selected }
    }
  }
  const group = groups.find((g) => g.id === params.specialist)
  return group ? { group, selected: defaultSession(group, now) } : null
}
