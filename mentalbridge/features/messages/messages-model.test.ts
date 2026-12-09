import { describe, expect, it } from 'vitest'

import { appointment } from './fixtures'
import {
  filterExperts,
  groupByClient,
  groupByExpert,
  initialsOf,
  nextUpcoming,
  resolveConversation,
} from './messages-model'

const NOW = Date.parse('2026-12-04T10:00:00Z')
const hour = 3_600_000
const at = (ms: number) => new Date(ms).toISOString()

const past1 = appointment({
  id: 'p1',
  scheduledStartAt: '2026-10-01T15:00:00Z',
})
const past2 = appointment({
  id: 'p2',
  scheduledStartAt: '2026-11-01T15:00:00Z',
})
const soon = appointment({
  id: 'soon',
  status: 'CONFIRMED',
  scheduledStartAt: at(NOW + 2 * hour),
  scheduledEndAt: at(NOW + 3 * hour),
})
const later = appointment({
  id: 'later',
  status: 'CONFIRMED',
  specialistAccountId: 'spec-2',
  specialistDisplayName: 'BS. Quốc Minh',
  scheduledStartAt: at(NOW + 30 * hour),
  scheduledEndAt: at(NOW + 31 * hour),
})
const other = appointment({
  id: 'o1',
  specialistAccountId: 'spec-3',
  specialistDisplayName: 'Lê Thảo Vy',
  scheduledStartAt: '2026-09-01T15:00:00Z',
})
const all = [past1, other, soon, past2, later]

describe('groupByExpert', () => {
  it('groups by specialist account, newest session first, latest expert first', () => {
    const groups = groupByExpert(all, NOW)
    expect(groups.map((g) => g.id)).toEqual(['spec-2', 'spec-1', 'spec-3'])
    const first = groups.find((g) => g.id === 'spec-1')!
    expect(first.sessions.map((s) => s.id)).toEqual(['soon', 'p2', 'p1'])
    expect(first.latest.id).toBe('soon')
    expect(first.upcomingCount).toBe(1)
    expect(first.initials).toBe('MA')
  })

  it('falls back to a neutral name', () => {
    const [group] = groupByExpert(
      [appointment({ specialistDisplayName: '' })],
      NOW,
    )
    expect(group.name).toBe('Chuyên gia')
    expect(initialsOf('')).toBe('CG')
  })
})

describe('filterExperts and nextUpcoming', () => {
  const groups = groupByExpert(all, NOW)

  it('keeps only experts with a session ahead', () => {
    expect(filterExperts(groups, 'upcoming', '').map((g) => g.id)).toEqual([
      'spec-2',
      'spec-1',
    ])
    expect(filterExperts(groups, 'all', '')).toHaveLength(3)
  })

  it('searches the name case-insensitively and combines with the tab', () => {
    expect(filterExperts(groups, 'all', ' thảo ').map((g) => g.id)).toEqual([
      'spec-3',
    ])
    expect(filterExperts(groups, 'upcoming', 'thảo')).toEqual([])
  })

  it('spotlights the earliest session still ahead', () => {
    expect(nextUpcoming(groups, NOW)?.appointment.id).toBe('soon')
    expect(nextUpcoming(groupByExpert([past1], NOW), NOW)).toBeNull()
  })
})

describe('resolveConversation', () => {
  const groups = groupByExpert(all, NOW)

  it('opens the expert of a deep-linked appointment with that session selected', () => {
    const resolved = resolveConversation(groups, { appointmentId: 'p1' }, NOW)
    expect(resolved?.group.id).toBe('spec-1')
    expect(resolved?.selected.id).toBe('p1')
  })

  it('lets the appointment id win over a different specialist', () => {
    const resolved = resolveConversation(
      groups,
      { specialist: 'spec-3', appointmentId: 'later' },
      NOW,
    )
    expect(resolved?.group.id).toBe('spec-2')
  })

  it('opens an expert on the next session ahead, else the newest', () => {
    expect(
      resolveConversation(groups, { specialist: 'spec-1' }, NOW)?.selected.id,
    ).toBe('soon')
    expect(
      resolveConversation(groups, { specialist: 'spec-3' }, NOW)?.selected.id,
    ).toBe('o1')
  })

  it('falls back to the directory for unknown ids or no params', () => {
    expect(resolveConversation(groups, {}, NOW)).toBeNull()
    expect(
      resolveConversation(groups, { appointmentId: 'nope' }, NOW),
    ).toBeNull()
    expect(resolveConversation(groups, { specialist: 'nope' }, NOW)).toBeNull()
  })

  it('uses the specialist when the appointment id is unknown', () => {
    const resolved = resolveConversation(
      groups,
      { specialist: 'spec-3', appointmentId: 'nope' },
      NOW,
    )
    expect(resolved?.group.id).toBe('spec-3')
  })
})

describe('groupByClient', () => {
  it('groups by the Care client account and keeps unknown appointments apart', () => {
    const groups = groupByClient([past1, past2, soon, other], NOW, {
      p1: { accountId: 'client-a', name: 'Lê Quang Huy' },
      soon: { accountId: 'client-a', name: 'Lê Quang Huy' },
      p2: { accountId: 'client-b', name: 'Phạm Thu Hà' },
    })
    expect(groups.map((g) => [g.name, g.sessions.map((s) => s.id)])).toEqual([
      ['Lê Quang Huy', ['soon', 'p1']],
      ['Phạm Thu Hà', ['p2']],
      ['Khách hàng', ['o1']],
    ])
    expect(groups[0].upcomingCount).toBe(1)
  })
})
