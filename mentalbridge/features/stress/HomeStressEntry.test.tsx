import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CompanionStressSession } from '@/lib/companion-state/contract'
import { HomeStressEntry } from './HomeStressEntry'

const hook = vi.hoisted(() => ({
  state: null as { sessions: unknown[]; chapters: unknown[] } | null,
}))
vi.mock('@/features/mam/use-companion-state', () => ({
  useCompanionState: () => ({ state: hook.state }),
}))

const session = (patch: Partial<CompanionStressSession>) => ({
  id: crypto.randomUUID(),
  localDate: '2026-12-05',
  before: 8,
  after: 5,
  factors: [],
  tool: 'STRETCH',
  createdAt: '2026-12-05T08:00:00.000Z',
  updatedAt: '2026-12-05T08:05:00.000Z',
  ...patch,
})

describe('HomeStressEntry', () => {
  beforeEach(() => {
    hook.state = null
  })

  it('invites to the session for everyone, with no screening and no rescue link yet', () => {
    render(<HomeStressEntry accountId="a" />)
    expect(screen.getByRole('heading', { name: 'Đang căng?' })).toBeVisible()
    expect(
      screen.getByText('Gỡ cùng Mầm 3 phút: đo, xả, thở rồi đo lại.'),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Gỡ ngay' })).toHaveAttribute(
      'href',
      '/go-stress',
    )
    expect(screen.queryByRole('link', { name: /Cứu nguy/ })).toBeNull()
  })

  it('adds the rescue link for the tool that helped most once two sessions went down', () => {
    hook.state = {
      chapters: [],
      sessions: [session({}), session({ before: 7, after: 4 })],
    }
    render(<HomeStressEntry accountId="a" />)
    expect(
      screen.getByRole('link', { name: 'Cứu nguy 2 phút · Giãn người' }),
    ).toHaveAttribute('href', '/go-stress?tool=STRETCH&quick=1')
  })

  describe('with an open 7-day chặng', () => {
    const open = (startedOn: string, sessions: unknown[] = []) => {
      hook.state = {
        chapters: [{ startedOn, kind: 'STRESS', who5Start: [3, 3, 3, 3, 3] }],
        sessions,
      }
    }
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-10T12:00:00'))
    })
    afterEach(() => vi.useRealTimers())

    it('shows the day and how many sessions were done since it started, with no streak wording', () => {
      open('2026-12-08', [
        session({ localDate: '2026-12-08' }),
        session({ localDate: '2026-12-09' }),
        session({ localDate: '2026-12-09', after: null }),
        session({ localDate: '2026-12-01' }),
      ])
      render(<HomeStressEntry accountId="a" />)
      expect(
        screen.getByRole('heading', { name: 'Chặng gỡ stress · ngày 3/7' }),
      ).toBeVisible()
      expect(screen.getByText('Đã gỡ 2 lần trong chặng này.')).toBeVisible()
      expect(screen.getByRole('link', { name: 'Gỡ hôm nay' })).toHaveAttribute(
        'href',
        '/go-stress',
      )
      expect(screen.queryByText(/liên tiếp|bỏ lỡ|quên/)).toBeNull()
    })

    it('is neutral before the first session of the chặng', () => {
      open('2026-12-10')
      render(<HomeStressEntry accountId="a" />)
      expect(screen.getByText('Chưa gỡ lần nào trong chặng này.')).toBeVisible()
    })

    it('keeps the rescue link while the chặng runs', () => {
      hook.state = {
        chapters: [{ startedOn: '2026-12-08', kind: 'STRESS' }],
        sessions: [session({}), session({ before: 7, after: 4 })],
      }
      render(<HomeStressEntry accountId="a" />)
      expect(
        screen.getByRole('link', { name: /Cứu nguy 2 phút/ }),
      ).toBeVisible()
    })

    it('asks for the closing questions from day seven and links the report', () => {
      open('2026-12-04')
      render(<HomeStressEntry accountId="a" />)
      expect(
        screen.getByRole('heading', { name: 'Chặng gỡ stress · ngày 7/7' }),
      ).toBeVisible()
      expect(
        screen.getByText('Hết 7 ngày rồi. Trả lời 5 câu để xem phiếu chặng.'),
      ).toBeVisible()
      expect(screen.getByRole('link', { name: 'Xem phiếu' })).toHaveAttribute(
        'href',
        '/chang/2026-12-04',
      )
      expect(screen.queryByRole('link', { name: 'Gỡ hôm nay' })).toBeNull()
    })

    it('falls back to the plain entry once the chặng is closed', () => {
      hook.state = {
        chapters: [
          {
            startedOn: '2026-12-04',
            kind: 'STRESS',
            who5End: [4, 4, 4, 4, 4],
          },
        ],
        sessions: [],
      }
      render(<HomeStressEntry accountId="a" />)
      expect(screen.getByRole('heading', { name: 'Đang căng?' })).toBeVisible()
    })
  })
})
