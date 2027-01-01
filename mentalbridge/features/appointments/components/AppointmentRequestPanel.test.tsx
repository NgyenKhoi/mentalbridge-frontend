import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { FeedbackProvider } from '@/components/ui/FeedbackProvider'
import AppointmentRequestPanel from './AppointmentRequestPanel'

const appointmentClient = vi.hoisted(() => ({
  cancel: vi.fn(),
  dispute: vi.fn(() => Promise.resolve(null)),
  list: vi.fn(),
  rating: vi.fn(() => Promise.reject(new Error('no rating'))),
  request: vi.fn(),
  slots: vi.fn(),
}))

vi.mock('../api/browser-client', () => ({
  appointmentBrowserClient: appointmentClient,
}))

vi.mock('./ConsultationBriefEditor', () => ({
  ConsultationBriefEditor: ({ appointmentId }: { appointmentId: string }) => (
    <div data-testid={`consultation-brief-${appointmentId}`} />
  ),
}))

vi.mock('./SessionSummaryPanel', () => ({
  SessionSummaryPanel: ({ appointmentId }: { appointmentId: string }) => (
    <div data-testid={`session-summary-${appointmentId}`} />
  ),
}))

const timezone = 'Asia/Ho_Chi_Minh'
const slotStart = '2099-01-02T02:00:00Z'
const slotEnd = '2099-01-02T03:00:00Z'
const appointmentStart = '2099-01-03T04:00:00Z'
const decisionDeadline = '2099-01-01T05:00:00Z'
const originalTimezone = process.env.TZ

const slot = {
  id: '123e4567-e89b-42d3-a456-426614174001',
  specialistAccountId: '123e4567-e89b-42d3-a456-426614174002',
  specialistDisplayName: 'Slot specialist',
  startAt: slotStart,
  endAt: slotEnd,
  timezone,
  modality: 'IN_APP_CHAT' as const,
}

const appointment = {
  id: '123e4567-e89b-42d3-a456-426614174003',
  slotId: '123e4567-e89b-42d3-a456-426614174004',
  specialistAccountId: '123e4567-e89b-42d3-a456-426614174005',
  specialistDisplayName: 'Appointment specialist',
  status: 'REQUESTED' as const,
  modality: 'IN_APP_CHAT' as const,
  scheduledStartAt: appointmentStart,
  scheduledEndAt: '2099-01-03T05:00:00Z',
  timezone,
  requestedAt: '2099-01-01T00:00:00Z',
  decisionDeadlineAt: decisionDeadline,
  heldCreditId: '123e4567-e89b-42d3-a456-426614174006',
  replacesAppointmentId: null,
  replacedByAppointmentId: null,
  decidedAt: null,
  decisionReason: null,
  cancelledAt: null,
  cancellationReason: null,
  cancellationActor: null,
  cancellationCreditOutcome: null,
  creditState: 'HELD' as const,
  history: [],
  version: 0,
}

function formatInSnapshotTimezone(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: timezone,
  }).format(new Date(value))
}

function formatSlotTimeInSnapshotTimezone(start: string, end: string) {
  const time = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: timezone,
  })
  return `${time.format(new Date(start))} – ${time.format(new Date(end))}`
}

describe('AppointmentRequestPanel', () => {
  beforeAll(() => {
    process.env.TZ = 'America/New_York'
  })

  beforeEach(() => vi.clearAllMocks())

  it.each(['CONFIRMED', 'SESSION_ENDED'] as const)(
    'opens %s video in its dedicated room without inline media and with the visible action in its accessible name',
    async (status) => {
      appointmentClient.slots.mockResolvedValue({
        items: [],
        count: 0,
        generatedAt: '2099-01-01T00:00:00Z',
        videoEnabled: true,
      })
      appointmentClient.list.mockResolvedValue({
        items: [
          {
            ...appointment,
            modality: 'IN_APP_VIDEO',
            status,
            decidedAt: '2099-01-01T01:00:00Z',
            decisionReason: 'SPECIALIST_ACCEPTED',
            version: 1,
          },
        ],
        count: 1,
        generatedAt: '2099-01-01T00:00:00Z',
      })
      render(<AppointmentRequestPanel focusAppointmentId={appointment.id} />)
      expect(
        await screen.findByRole('link', {
          name:
            status === 'CONFIRMED'
              ? /Mở phòng tư vấn với Appointment specialist/
              : /Xem phiên tư vấn video với Appointment specialist/,
        }),
      ).toHaveAttribute('href', `/appointments/${appointment.id}/video`)
      expect(
        screen.queryByRole('region', { name: 'Cuộc gọi tư vấn' }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Tham gia phiên tư vấn' }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('link', { name: /Mở tin nhắn/ }),
      ).not.toBeInTheDocument()
    },
  )

  afterAll(() => {
    if (originalTimezone === undefined) delete process.env.TZ
    else process.env.TZ = originalTimezone
  })

  it('shows no invented appointments or slots when the account has none', async () => {
    appointmentClient.slots.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2026-10-16T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2026-10-16T00:00:00Z',
    })
    render(<AppointmentRequestPanel />)

    expect(
      await screen.findByRole('link', {
        name: 'Chọn chuyên gia và khung giờ để bắt đầu',
      }),
    ).toHaveAttribute('href', '/specialists')
    expect(
      screen.queryByRole('region', { name: 'Cuộc hẹn kế tiếp' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Tất cả (0)' })).toBeInTheDocument()
    expect(
      screen.getByText('Ngày này chưa có khung giờ trống.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/ThS\. BS\. Minh Anh/)).not.toBeInTheDocument()
  })

  it('renders slots and appointments in their timezone snapshot', async () => {
    appointmentClient.slots.mockResolvedValue({
      items: [slot],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [
        {
          ...appointment,
          status: 'IN_PROGRESS',
          decidedAt: '2099-01-01T01:00:00Z',
          decisionReason: 'SPECIALIST_ACCEPTED',
          version: 1,
        },
      ],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
    })

    render(<AppointmentRequestPanel />)

    const snapshotStart = formatSlotTimeInSnapshotTimezone(
      appointmentStart,
      appointment.scheduledEndAt,
    )
    const deviceStart = new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(appointmentStart))
    expect(snapshotStart).not.toBe(deviceStart)
    expect((await screen.findAllByText(snapshotStart)).length).toBeGreaterThan(
      0,
    )
    expect(screen.getByText('Đang diễn ra')).toBeInTheDocument()
    expect(
      screen.getByRole('link', {
        name: 'Mở tin nhắn',
      }),
    ).toHaveAttribute('href', `/messages?appointmentId=${appointment.id}`)
    expect(
      screen.queryByText(formatInSnapshotTimezone(decisionDeadline)),
    ).not.toBeInTheDocument()
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Xác nhận đặt khung giờ này' }))
    expect(
      within(
        screen.getByRole('dialog', { name: 'Chọn khung giờ tư vấn' }),
      ).getByRole('button', { name: /Slot specialist/ }),
    ).toHaveTextContent(formatSlotTimeInSnapshotTimezone(slotStart, slotEnd))
  })

  it('shows five free slots first and expands or collapses the rest of the day', async () => {
    const slots = Array.from({ length: 7 }, (_, index) => ({
      ...slot,
      id: `123e4567-e89b-42d3-a456-42661417410${index}`,
      startAt: `2099-01-02T0${index + 1}:00:00Z`,
      endAt: `2099-01-02T0${index + 2}:00:00Z`,
    }))
    appointmentClient.slots.mockResolvedValue({
      items: slots,
      count: 7,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
    })
    const user = userEvent.setup()
    render(<AppointmentRequestPanel />)

    const region = await screen.findByRole('region', { name: 'Đặt hẹn nhanh' })
    const options = () =>
      within(region).getAllByRole('button', { name: /Slot specialist/ })
    await waitFor(() => expect(options()).toHaveLength(5))

    await user.click(
      within(region).getByRole('button', { name: 'Xem thêm 2 khung giờ' }),
    )
    expect(options()).toHaveLength(7)

    // A chosen slot beyond the first five stays visible once collapsed.
    await user.click(options()[6])
    const collapse = within(region).getByRole('button', {
      name: 'Thu gọn danh sách khung giờ',
    })
    expect(collapse).toHaveAttribute('aria-expanded', 'true')
    await user.click(collapse)
    expect(options()).toHaveLength(6)
    expect(options()[5]).toHaveAttribute('aria-pressed', 'true')
  })

  it('labels an ended session by its outcome instead of "being summarised"', async () => {
    appointmentClient.slots.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [
        {
          ...appointment,
          status: 'SESSION_ENDED',
          sessionOutcome: 'USER_NO_SHOW',
        },
      ],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
    })
    render(<AppointmentRequestPanel />)

    expect((await screen.findAllByText('Bạn vắng mặt')).length).toBeGreaterThan(
      0,
    )
    expect(screen.queryByText('Đang tổng hợp kết quả')).not.toBeInTheDocument()
  })

  it('explains what happened to the buổi after a no-show and hides the preliminary notes', async () => {
    appointmentClient.slots.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [
        {
          ...appointment,
          status: 'SESSION_ENDED',
          sessionOutcome: 'USER_NO_SHOW',
        },
        {
          ...appointment,
          id: '723e4567-e89b-42d3-a456-426614174003',
          specialistDisplayName: 'Specialist absent',
          status: 'SESSION_ENDED',
          sessionOutcome: 'SPECIALIST_NO_SHOW',
        },
      ],
      count: 2,
      generatedAt: '2099-01-01T00:00:00Z',
    })
    render(<AppointmentRequestPanel />)

    expect(
      await screen.findByText(/Buổi tư vấn này không được hoàn lại/),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Buổi tư vấn đã được hoàn lại cho bạn/),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Xem ghi chú sơ bộ' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/Nội dung tóm tắt/)).not.toBeInTheDocument()
  })

  it.each(['EXPIRED', 'REJECTED'] as const)(
    'offers another time with the same specialist after a %s request',
    async (status) => {
      appointmentClient.slots.mockResolvedValue({
        items: [],
        count: 0,
        generatedAt: '2099-01-01T00:00:00Z',
        videoEnabled: false,
      })
      appointmentClient.list.mockResolvedValue({
        items: [{ ...appointment, status }],
        count: 1,
        generatedAt: '2099-01-01T00:00:00Z',
      })
      render(<AppointmentRequestPanel />)

      expect(
        await screen.findByRole('link', { name: 'Chọn giờ khác' }),
      ).toHaveAttribute(
        'href',
        `/specialists?specialist=${appointment.specialistAccountId}`,
      )
    },
  )

  it('filters the appointment list without hiding the next appointment context', async () => {
    const historicalAppointment = {
      ...appointment,
      id: '523e4567-e89b-42d3-a456-426614174003',
      specialistDisplayName: 'Historical specialist',
      status: 'COMPLETED' as const,
      creditState: 'CONSUMED' as const,
      version: 2,
    }
    appointmentClient.slots.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [appointment, historicalAppointment],
      count: 2,
      generatedAt: '2099-01-01T00:00:00Z',
    })
    const user = userEvent.setup()

    render(<AppointmentRequestPanel />)

    const historyFilter = await screen.findByRole('tab', {
      name: /Đã kết thúc/,
    })
    await user.click(historyFilter)

    expect(historyFilter).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Hiển thị 1–1 trên 1 cuộc hẹn')).toBeInTheDocument()
    expect(screen.getByText('Historical specialist')).toBeInTheDocument()
    expect(
      screen.getByRole('link', {
        name: /Xem chi tiết lịch hẹn với Historical specialist/,
      }),
    ).toHaveAttribute('href', `/appointments/${historicalAppointment.id}`)
    expect(screen.getByRole('tab', { name: 'Sắp tới (1)' })).toBeInTheDocument()
  })

  it('pages the list ten at a time and filters it by appointment day', async () => {
    const day = (index: number) =>
      new Date(Date.parse('2099-03-01T03:00:00Z') + index * 86_400_000)
    const items = Array.from({ length: 12 }, (_, index) => ({
      ...appointment,
      id: `723e4567-e89b-42d3-a456-4266141740${String(index).padStart(2, '0')}`,
      specialistDisplayName: `Specialist ${index + 1}`,
      status: 'COMPLETED' as const,
      creditState: 'CONSUMED' as const,
      timezone: 'Asia/Ho_Chi_Minh',
      scheduledStartAt: day(index).toISOString(),
      scheduledEndAt: new Date(day(index).getTime() + 3_600_000).toISOString(),
    }))
    appointmentClient.slots.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items,
      count: items.length,
      generatedAt: '2099-01-01T00:00:00Z',
    })
    const user = userEvent.setup()

    render(<AppointmentRequestPanel />)

    expect(
      await screen.findByText('Hiển thị 1–10 trên 12 cuộc hẹn'),
    ).toBeInTheDocument()
    expect(screen.getByText('Trang 1/2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Trước' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    await user.click(screen.getByRole('button', { name: 'Sau' }))
    expect(
      screen.getByText('Hiển thị 11–12 trên 12 cuộc hẹn'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sau' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )

    fireEvent.change(screen.getByLabelText('Ngày hẹn'), {
      target: { value: '2099-03-05' },
    })
    expect(screen.getByText('Specialist 5')).toBeInTheDocument()
    expect(screen.getByText('Hiển thị 1–1 trên 1 cuộc hẹn')).toBeInTheDocument()
    expect(
      screen.queryByRole('navigation', { name: 'Phân trang lịch hẹn' }),
    ).toBeNull()

    fireEvent.change(screen.getByLabelText('Ngày hẹn'), {
      target: { value: '2098-01-01' },
    })
    expect(
      screen.getByText('Không có lịch hẹn vào ngày này.'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Bỏ lọc ngày' }))
    expect(
      screen.getByText('Hiển thị 1–10 trên 12 cuộc hẹn'),
    ).toBeInTheDocument()
  })

  it('keeps the consultation brief route reachable for a confirmed chat appointment', async () => {
    const confirmed = { ...appointment, status: 'CONFIRMED' as const }
    appointmentClient.slots.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [confirmed],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
    })
    render(<AppointmentRequestPanel focusAppointmentId={confirmed.id} />)

    expect(
      await screen.findByTestId(`consultation-brief-${confirmed.id}`),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Mở tin nhắn' })).toHaveAttribute(
      'href',
      `/messages?appointmentId=${confirmed.id}`,
    )
    expect(screen.getByRole('button', { name: 'Đổi lịch' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Hủy lịch' })).toBeVisible()
  })

  it('books an available slot from a popup without navigating away', async () => {
    appointmentClient.slots.mockResolvedValue({
      items: [slot],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
    })
    appointmentClient.request.mockResolvedValue(appointment)
    const user = userEvent.setup()
    render(<AppointmentRequestPanel />)

    await user.click(
      await screen.findByRole('button', { name: 'Xác nhận đặt khung giờ này' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Chọn khung giờ tư vấn' })
    expect(dialog).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Gửi yêu cầu đặt lịch' }),
    ).toBeDisabled()

    await user.click(
      within(dialog).getByRole('button', { name: /Slot specialist/ }),
    )
    await user.click(
      screen.getByRole('button', { name: 'Gửi yêu cầu đặt lịch' }),
    )

    await waitFor(() =>
      expect(appointmentClient.request).toHaveBeenCalledWith(
        slot.id,
        slot.modality,
        expect.stringMatching(/^appointment-/),
        undefined,
        undefined,
      ),
    )
    await waitFor(() => expect(dialog).not.toHaveAttribute('open'))
  })

  it('opens booking from the page header action', async () => {
    appointmentClient.slots.mockResolvedValue({
      items: [slot],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
    })
    render(<AppointmentRequestPanel />)

    act(() =>
      window.dispatchEvent(new Event('mentalbridge:open-appointment-booking')),
    )

    expect(
      await screen.findByRole('dialog', { name: 'Chọn khung giờ tư vấn' }),
    ).toBeInTheDocument()
    expect(appointmentClient.slots).toHaveBeenCalled()
  })

  it('links every row to its own detail page instead of a dialog', async () => {
    const ended = {
      ...appointment,
      id: '523e4567-e89b-42d3-a456-426614174003',
      status: 'SESSION_ENDED' as const,
    }
    appointmentClient.slots.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [ended],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
    })
    render(<AppointmentRequestPanel />)

    expect(
      await screen.findByRole('link', {
        name: /Xem chi tiết lịch hẹn với Appointment specialist/,
      }),
    ).toHaveAttribute('href', `/appointments/${ended.id}`)
    expect(
      screen.queryByRole('button', { name: 'Xem ghi chú sơ bộ' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows a completed appointment with its summary, rating, dispute and timeline on one page', async () => {
    const completed = {
      ...appointment,
      id: '623e4567-e89b-42d3-a456-426614174003',
      status: 'COMPLETED' as const,
      modality: 'IN_APP_VIDEO' as const,
      creditState: 'CONSUMED' as const,
      sessionSettledAt: '2099-01-03T06:00:00Z',
      history: [
        {
          eventId: '923e4567-e89b-42d3-a456-426614174001',
          fromStatus: null,
          toStatus: 'REQUESTED' as const,
          actorType: 'USER' as const,
          actorId: null,
          reason: 'APPOINTMENT_REQUESTED' as const,
          creditOutcome: null,
          occurredAt: '2099-01-01T01:00:00Z',
        },
        {
          eventId: '923e4567-e89b-42d3-a456-426614174002',
          fromStatus: 'REQUESTED' as const,
          toStatus: 'CONFIRMED' as const,
          actorType: 'SPECIALIST' as const,
          actorId: null,
          reason: 'SPECIALIST_ACCEPTED' as const,
          creditOutcome: null,
          occurredAt: '2099-01-01T02:00:00Z',
        },
      ],
    }
    appointmentClient.slots.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: true,
    })
    appointmentClient.list.mockResolvedValue({
      items: [completed],
      count: 1,
      generatedAt: '2099-01-03T07:00:00Z',
    })
    render(<AppointmentRequestPanel focusAppointmentId={completed.id} />)

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Appointment specialist',
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('Đã dùng')).toBeVisible()
    expect(
      screen.getByTestId(`session-summary-${completed.id}`),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Đánh giá chuyên gia' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Báo lỗi buổi tư vấn' }),
    ).toBeInTheDocument()
    const timeline = screen.getByRole('complementary', {
      name: 'Dòng thời gian',
    })
    expect(within(timeline).getByText('2 sự kiện')).toBeVisible()
    expect(within(timeline).getByText('Chuyên gia nhận lịch')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Hủy lịch' })).toBeNull()
  })

  it.each([
    ['IN_APP_CHAT', true],
    ['IN_APP_VIDEO', false],
  ] as const)(
    'gives a completed %s row details and a rating, with messages only for chat',
    async (modality, hasMessages) => {
      appointmentClient.slots.mockResolvedValue({
        items: [],
        count: 0,
        generatedAt: '2099-01-01T00:00:00Z',
        videoEnabled: false,
      })
      appointmentClient.list.mockResolvedValue({
        items: [{ ...appointment, status: 'COMPLETED', modality }],
        count: 1,
        generatedAt: '2099-01-01T00:00:00Z',
      })
      render(<AppointmentRequestPanel />)

      expect(
        await screen.findByRole('link', {
          name: /Xem chi tiết lịch hẹn với Appointment specialist/,
        }),
      ).toHaveAttribute('href', `/appointments/${appointment.id}`)
      expect(screen.getByRole('button', { name: /Đánh giá/ })).toBeVisible()
      expect(
        screen.queryByRole('button', { name: 'Hồ sơ phiên' }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryAllByRole('link', { name: 'Mở tin nhắn' }),
      ).toHaveLength(hasMessages ? 1 : 0)
    },
  )

  it('keeps appointments usable when available slots fail to load', async () => {
    appointmentClient.slots.mockRejectedValue(new Error('slots unavailable'))
    appointmentClient.list.mockResolvedValue({
      items: [appointment],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
    })

    render(<AppointmentRequestPanel />)

    expect(
      (await screen.findAllByText('Appointment specialist')).length,
    ).toBeGreaterThan(0)
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Xác nhận đặt khung giờ này' }))
    expect(
      within(
        screen.getByRole('dialog', { name: 'Chọn khung giờ tư vấn' }),
      ).getByRole('alert'),
    ).toHaveTextContent('Chưa thể tải khung giờ.')
    expect(
      within(
        screen.getByRole('dialog', { name: 'Chọn khung giờ tư vấn' }),
      ).getByRole('button', { name: 'Thử lại' }),
    ).toBeInTheDocument()
  })

  it('keeps booking slots usable when appointments fail to load', async () => {
    appointmentClient.slots.mockResolvedValue({
      items: [slot],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockRejectedValue(
      new Error('appointments unavailable'),
    )

    render(<AppointmentRequestPanel />)

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Xác nhận đặt khung giờ này' }))
    expect(
      await within(
        screen.getByRole('dialog', { name: 'Chọn khung giờ tư vấn' }),
      ).findByRole('button', { name: /Slot specialist/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Chưa thể tải lịch hẹn.',
    )
    expect(
      screen.getByRole('button', {
        name: /Xác nhận đặt khung giờ này/,
      }),
    ).toBeInTheDocument()
  })

  it('opens a reminder deep link only for an appointment in the current account', async () => {
    appointmentClient.slots.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [{ ...appointment, status: 'CONFIRMED' }],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
    })
    const { rerender } = render(
      <AppointmentRequestPanel focusAppointmentId={appointment.id} />,
    )
    expect(
      (await screen.findAllByText('Appointment specialist')).length,
    ).toBeGreaterThan(0)
    expect(document.getElementById('appointment-from-reminder')).toBeVisible()

    rerender(
      <AppointmentRequestPanel focusAppointmentId="another-appointment" />,
    )
    expect(await screen.findByText('Không tìm thấy lịch hẹn này')).toBeVisible()
  })

  it('shows a recoverable error when loading an appointment detail fails', async () => {
    appointmentClient.slots.mockResolvedValue({ items: [] })
    appointmentClient.list.mockRejectedValueOnce(new Error('unavailable'))
    appointmentClient.list.mockResolvedValue({
      items: [appointment],
      generatedAt: '2099-01-01T00:00:00Z',
    })
    const user = userEvent.setup()
    render(<AppointmentRequestPanel focusAppointmentId={appointment.id} />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa thể tải lịch hẹn',
    )
    expect(screen.queryByText('Không tìm thấy lịch hẹn này')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))

    expect(await screen.findByText('Appointment specialist')).toBeVisible()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('cancels with the exact version and renders the persisted audit outcome after reload', async () => {
    const cancelled = {
      ...appointment,
      status: 'CANCELLED' as const,
      cancelledAt: '2099-01-01T01:00:00Z',
      cancellationReason: 'USER_CANCELLED' as const,
      cancellationActor: 'USER' as const,
      cancellationCreditOutcome: 'RELEASED' as const,
      creditState: 'AVAILABLE' as const,
      history: [
        {
          eventId: '223e4567-e89b-42d3-a456-426614174003',
          fromStatus: 'REQUESTED' as const,
          toStatus: 'CANCELLED' as const,
          actorType: 'USER' as const,
          actorId: '323e4567-e89b-42d3-a456-426614174003',
          reason: 'USER_CANCELLED' as const,
          creditOutcome: 'RELEASED' as const,
          occurredAt: '2099-01-01T01:00:00Z',
        },
      ],
      version: 1,
    }
    appointmentClient.slots.mockResolvedValue({
      items: [slot],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list
      .mockResolvedValueOnce({
        items: [appointment],
        count: 1,
        generatedAt: '2099-01-01T00:00:00Z',
      })
      .mockResolvedValueOnce({
        items: [appointment],
        count: 1,
        generatedAt: '2099-01-01T00:59:59Z',
      })
      .mockResolvedValueOnce({
        items: [appointment],
        count: 1,
        generatedAt: '2099-01-01T00:59:59Z',
      })
      .mockResolvedValue({
        items: [cancelled],
        count: 1,
        generatedAt: '2099-01-01T01:00:01Z',
      })
    appointmentClient.cancel.mockResolvedValue(cancelled)
    const user = userEvent.setup()
    render(<AppointmentRequestPanel focusAppointmentId={appointment.id} />)

    await user.click(await screen.findByRole('button', { name: 'Hủy lịch' }))

    await waitFor(() =>
      expect(appointmentClient.cancel).toHaveBeenCalledWith(
        appointment.id,
        0,
        expect.stringMatching(/^appointment-cancel-/),
      ),
    )
    const info = await screen.findByRole('region', {
      name: 'Thông tin hủy lịch',
    })
    expect(within(info).getByText('Đã hoàn lại vào gói')).toBeInTheDocument()
    expect(within(info).getByText('Bạn')).toBeInTheDocument()
  })

  it('shows the saved credit transfer and replacement link on a rescheduled original', async () => {
    const replacementId = '423e4567-e89b-42d3-a456-426614174003'
    const replacementStart = '2099-01-04T04:00:00Z'
    const original = {
      ...appointment,
      status: 'CANCELLED' as const,
      cancelledAt: '2099-01-01T01:00:00Z',
      cancellationReason: 'USER_RESCHEDULED' as const,
      cancellationActor: 'USER' as const,
      cancellationCreditOutcome: 'TRANSFERRED_TO_REPLACEMENT' as const,
      creditState: 'HELD' as const,
      replacedByAppointmentId: replacementId,
      version: 1,
    }
    const replacement = {
      ...appointment,
      id: replacementId,
      scheduledStartAt: replacementStart,
      scheduledEndAt: '2099-01-04T05:00:00Z',
      replacesAppointmentId: appointment.id,
    }
    appointmentClient.slots.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [original, replacement],
      count: 2,
      generatedAt: '2099-01-01T01:00:01Z',
    })
    render(<AppointmentRequestPanel focusAppointmentId={appointment.id} />)

    const info = await screen.findByRole('region', {
      name: 'Thông tin hủy lịch',
    })
    expect(within(info).getByText('Chuyển sang lịch mới')).toBeInTheDocument()
    expect(within(info).getByText('Bạn (đổi lịch)')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Xem lịch thay thế/ }),
    ).toHaveAttribute('href', `/appointments/${replacementId}`)
    expect(
      screen.queryByText('Buổi tư vấn đã được cập nhật'),
    ).not.toBeInTheDocument()
  })

  it('ignores a second cancel while the authoritative reload is pending', async () => {
    let finishReload: (value: unknown) => void = () => {}
    appointmentClient.slots.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list
      .mockResolvedValueOnce({
        items: [appointment],
        count: 1,
        generatedAt: '2099-01-01T00:00:00Z',
      })
      .mockImplementationOnce(
        () => new Promise((resolve) => (finishReload = resolve)),
      )
    const user = userEvent.setup()
    render(<AppointmentRequestPanel focusAppointmentId={appointment.id} />)

    const cancel = await screen.findByRole('button', { name: 'Hủy lịch' })
    await user.click(cancel)
    expect(cancel).toHaveAttribute('aria-disabled', 'true')
    expect(cancel).toHaveAttribute('aria-busy', 'true')
    expect(cancel).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Đổi lịch' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    await user.click(cancel)
    expect(appointmentClient.list).toHaveBeenCalledTimes(2)

    await act(async () =>
      finishReload({
        items: [{ ...appointment, status: 'EXPIRED' }],
        count: 1,
        generatedAt: '2099-01-01T00:00:01Z',
      }),
    )
    expect(appointmentClient.cancel).not.toHaveBeenCalled()
  })

  it('carries the old appointment id and version through a replacement request', async () => {
    appointmentClient.slots.mockResolvedValue({
      items: [slot],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [appointment],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
    })
    appointmentClient.request.mockResolvedValue({
      ...appointment,
      id: '423e4567-e89b-42d3-a456-426614174003',
      slotId: slot.id,
      replacesAppointmentId: appointment.id,
    })
    const user = userEvent.setup()
    render(<AppointmentRequestPanel focusAppointmentId={appointment.id} />)

    await user.click(await screen.findByRole('button', { name: 'Đổi lịch' }))
    expect(screen.getByText(/chỉ được hủy khi yêu cầu mới/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Slot specialist/ }))
    await user.click(
      screen.getByRole('button', { name: 'Gửi yêu cầu đổi lịch' }),
    )

    await waitFor(() =>
      expect(appointmentClient.request).toHaveBeenCalledWith(
        slot.id,
        slot.modality,
        expect.stringMatching(/^appointment-/),
        appointment.id,
        appointment.version,
      ),
    )
  })

  it('warns when rescheduling a confirmed appointment inside the 24-hour window', async () => {
    appointmentClient.slots.mockResolvedValue({
      items: [slot],
      count: 1,
      generatedAt: '2099-01-03T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [
        {
          ...appointment,
          status: 'CONFIRMED',
          decidedAt: '2099-01-02T00:00:00Z',
          decisionReason: 'SPECIALIST_ACCEPTED',
          version: 1,
        },
      ],
      count: 1,
      generatedAt: '2099-01-03T00:00:00Z',
    })
    const user = userEvent.setup()
    render(<AppointmentRequestPanel focusAppointmentId={appointment.id} />)

    await user.click(await screen.findByRole('button', { name: 'Đổi lịch' }))

    expect(
      screen.getByText(/buổi tư vấn cũ sẽ không được hoàn lại/i),
    ).toBeInTheDocument()
  })

  it('reconciles timing after crossing T-24h before submitting a replacement', async () => {
    const confirmed = {
      ...appointment,
      status: 'CONFIRMED' as const,
      decidedAt: '2099-01-01T00:30:00Z',
      decisionReason: 'SPECIALIST_ACCEPTED' as const,
      version: 1,
    }
    const reconciled = { ...confirmed, version: 2 }
    const replacement = {
      ...appointment,
      id: '423e4567-e89b-42d3-a456-426614174003',
      slotId: slot.id,
      replacesAppointmentId: appointment.id,
    }
    const cancelled = {
      ...reconciled,
      status: 'CANCELLED' as const,
      replacedByAppointmentId: replacement.id,
      cancelledAt: '2099-01-02T04:00:02Z',
      cancellationReason: 'USER_RESCHEDULED' as const,
      cancellationActor: 'USER' as const,
      cancellationCreditOutcome: 'FORFEITED' as const,
      creditState: 'FORFEITED' as const,
      version: 3,
    }
    appointmentClient.slots.mockResolvedValue({
      items: [slot],
      count: 1,
      generatedAt: '2099-01-02T03:59:59Z',
      videoEnabled: false,
    })
    appointmentClient.list
      .mockResolvedValueOnce({
        items: [confirmed],
        count: 1,
        generatedAt: '2099-01-02T03:59:59Z',
      })
      .mockResolvedValueOnce({
        items: [reconciled],
        count: 1,
        generatedAt: '2099-01-02T04:00:01Z',
      })
      .mockResolvedValueOnce({
        items: [reconciled],
        count: 1,
        generatedAt: '2099-01-02T04:00:01Z',
      })
      .mockResolvedValue({
        items: [cancelled, replacement],
        count: 2,
        generatedAt: '2099-01-02T04:00:03Z',
      })
    appointmentClient.request.mockResolvedValue(replacement)
    const user = userEvent.setup()
    render(
      <FeedbackProvider>
        <AppointmentRequestPanel focusAppointmentId={appointment.id} />
      </FeedbackProvider>,
    )

    await user.click(await screen.findByRole('button', { name: 'Đổi lịch' }))
    expect(
      screen.queryByText(/buổi tư vấn cũ sẽ không được hoàn lại/),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Slot specialist/ }))
    await user.click(
      screen.getByRole('button', { name: 'Gửi yêu cầu đổi lịch' }),
    )

    expect(
      await screen.findByText(
        /Buổi tư vấn cũ sẽ không được hoàn lại, và lịch mới cần một buổi tư vấn đủ điều kiện khác/,
      ),
    ).toBeInTheDocument()
    expect(appointmentClient.request).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Tiếp tục đổi lịch' }))

    await waitFor(() =>
      expect(appointmentClient.request).toHaveBeenCalledWith(
        slot.id,
        slot.modality,
        expect.stringMatching(/^appointment-/),
        appointment.id,
        2,
      ),
    )
    expect(
      await screen.findByText(
        'Buổi tư vấn cũ không được hoàn lại theo mốc 24 giờ; lịch mới đã dùng một buổi tư vấn đủ điều kiện khác.',
      ),
    ).toBeInTheDocument()
  })
  it('keeps the booking submit disabled when there is no free slot to choose', async () => {
    appointmentClient.slots.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
    })
    render(<AppointmentRequestPanel />)

    act(() =>
      window.dispatchEvent(new Event('mentalbridge:open-appointment-booking')),
    )

    const dialog = await screen.findByRole('dialog', {
      name: 'Chọn khung giờ tư vấn',
    })
    expect(
      await within(dialog).findByText(/Hiện chưa có khung giờ trống/),
    ).toBeVisible()
    expect(
      within(dialog).getByRole('button', { name: 'Gửi yêu cầu đặt lịch' }),
    ).toBeDisabled()
  })

  it('sends the same Idempotency-Key when a booking is retried after a lost response', async () => {
    appointmentClient.slots.mockResolvedValue({
      items: [slot],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
    })
    appointmentClient.request
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValue(appointment)
    const user = userEvent.setup()
    render(<AppointmentRequestPanel />)

    await user.click(
      await screen.findByRole('button', { name: 'Xác nhận đặt khung giờ này' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Chọn khung giờ tư vấn' })
    await user.click(
      within(dialog).getByRole('button', { name: /Slot specialist/ }),
    )
    const send = screen.getByRole('button', { name: 'Gửi yêu cầu đặt lịch' })
    await user.click(send)
    await user.click(send)

    await waitFor(() =>
      expect(appointmentClient.request).toHaveBeenCalledTimes(2),
    )
    const [first, second] = appointmentClient.request.mock.calls
    expect(second[2]).toBe(first[2])
  })

  it('sends the same Idempotency-Key when a cancellation is retried after a lost response', async () => {
    appointmentClient.slots.mockResolvedValue({
      items: [],
      count: 0,
      generatedAt: '2099-01-01T00:00:00Z',
      videoEnabled: false,
    })
    appointmentClient.list.mockResolvedValue({
      items: [appointment],
      count: 1,
      generatedAt: '2099-01-01T00:00:00Z',
    })
    appointmentClient.cancel
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValue(appointment)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    render(<AppointmentRequestPanel focusAppointmentId={appointment.id} />)

    await user.click(await screen.findByRole('button', { name: 'Hủy lịch' }))
    await waitFor(() =>
      expect(appointmentClient.cancel).toHaveBeenCalledTimes(1),
    )
    await user.click(screen.getByRole('button', { name: 'Hủy lịch' }))

    await waitFor(() =>
      expect(appointmentClient.cancel).toHaveBeenCalledTimes(2),
    )
    const [first, second] = appointmentClient.cancel.mock.calls
    expect(second[2]).toBe(first[2])
  })
})
