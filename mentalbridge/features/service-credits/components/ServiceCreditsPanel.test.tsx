import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ServiceCreditsPanel from './ServiceCreditsPanel'
import { browserServiceCredits } from '../api/browser-client'

vi.mock('../api/browser-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/browser-client')>()
  return { ...actual, browserServiceCredits: { get: vi.fn() } }
})

const get = vi.mocked(browserServiceCredits.get)
const demo = {
  accountId: 'f5297ec9-bbc9-4d51-8212-62778245335c',
  packageCode: 'PLUS' as const,
  source: 'DEMO' as const,
  sourceReference: 'controlled-demo-377',
  periodStart: '2026-09-20T00:00:00Z',
  periodEnd: '2026-10-20T00:00:00Z',
  policyVersion: 'consultation-credit-v2' as const,
  balance: {
    available: 4,
    held: 0,
    consumed: 0,
    forfeited: 0,
    total: 4,
    releasedTransitions: 0,
  },
  reservationCapacity: {
    active: 2,
    maximum: 2,
    remaining: 0,
  },
  history: [
    {
      eventId: 'bb2a8b90-cbe9-4f1c-8a04-ef957fb9c673',
      creditId: '98435d70-438e-4fa5-b642-0456ea3f8747',
      eventType: 'PROVISIONED' as const,
      source: 'DEMO' as const,
      packageCode: 'PLUS' as const,
      policyVersion: 'consultation-credit-v2' as const,
      appointmentId: null,
      occurredAt: '2026-09-20T01:00:00Z',
    },
  ],
  generatedAt: '2026-09-20T01:00:01Z',
}

describe('ServiceCreditsPanel', () => {
  beforeEach(() => get.mockReset())

  it('shows the provider balance and labels demo provenance truthfully', async () => {
    const user = userEvent.setup()
    get.mockResolvedValue(demo)
    render(<ServiceCreditsPanel />)
    expect(await screen.findByText('Gói Plus dùng thử')).toBeInTheDocument()
    expect(screen.getByText('Còn lại').nextSibling).toHaveTextContent('4')
    expect(screen.getByRole('button', { name: /Tải lại/ })).toBeInTheDocument()
    // The history is a quiet disclosure under the cards, not a header action.
    const summary = screen.getByText('Xem lịch sử buổi tư vấn', {
      selector: 'summary',
    })
    await user.click(summary)
    expect(summary.closest('details')).toHaveAttribute('open')
    expect(
      screen.getByRole('heading', { name: 'Lịch sử buổi tư vấn' }),
    ).toBeVisible()
    expect(
      screen.getByRole('heading', { name: '2/2 lịch' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/đang diễn ra/)).toBeInTheDocument()
    expect(screen.getByText(/chỉ cấp thêm phần chênh lệch/)).toBeInTheDocument()
  })

  it('words the status banner from the same held count as the stat', async () => {
    get.mockResolvedValue({ ...demo, balance: { ...demo.balance, held: 2 } })
    const { unmount } = render(<ServiceCreditsPanel />)
    expect(
      await screen.findByText(/Bạn đang giữ 2 buổi cho lịch hẹn[.]/),
    ).toBeInTheDocument()
    expect(screen.getByText('Đang giữ lịch').nextSibling).toHaveTextContent('2')
    unmount()
    get.mockResolvedValue(demo)
    render(<ServiceCreditsPanel />)
    expect(
      await screen.findByText(/chưa có lịch hẹn tư vấn nào đang chờ/),
    ).toBeInTheDocument()
  })

  it('reloads the owner balance after a transient failure', async () => {
    get.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(demo)
    const user = userEvent.setup()
    render(<ServiceCreditsPanel />)
    await user.click(await screen.findByRole('button', { name: 'Thử lại' }))
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Gói Plus dùng thử')).toBeInTheDocument()
  })

  it('renders revoked credit history after subscription cancellation', async () => {
    get.mockResolvedValue({
      ...demo,
      packageCode: 'FREE',
      source: 'DEFAULT_FREE',
      sourceReference: null,
      periodStart: null,
      periodEnd: null,
      balance: {
        available: 0,
        held: 0,
        consumed: 0,
        forfeited: 0,
        total: 0,
        releasedTransitions: 0,
      },
      reservationCapacity: { active: 0, maximum: 0, remaining: 0 },
      history: [
        {
          ...demo.history[0],
          eventType: 'REVOKED',
          source: 'PAID',
          appointmentId: null,
        },
      ],
    })
    const user = userEvent.setup()
    render(<ServiceCreditsPanel />)
    await user.click(
      await screen.findByText('Xem lịch sử buổi tư vấn', {
        selector: 'summary',
      }),
    )
    expect(screen.getByText('Đã thu hồi khi hủy gói')).toBeInTheDocument()
  })
})
