import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/api-error'
import type { Appointment } from '@/lib/consultation/consultation-validation'
import { AppointmentDisputePanel } from './AppointmentDisputePanel'

const client = vi.hoisted(() => ({ dispute: vi.fn(), openDispute: vi.fn() }))
vi.mock('../api/browser-client', () => ({ appointmentBrowserClient: client }))

const appointment: Appointment = {
  id: '10a7e5d8-7960-42fb-9706-e642f849b78f',
  slotId: '13b7dbb4-021e-4c75-ae48-bfa7126c7256',
  specialistAccountId: '9e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
  specialistDisplayName: 'Chuyên gia An',
  status: 'COMPLETED',
  modality: 'IN_APP_CHAT',
  scheduledStartAt: '2099-09-27T02:00:00Z',
  scheduledEndAt: '2099-09-27T03:00:00Z',
  timezone: 'Asia/Ho_Chi_Minh',
  requestedAt: '2099-09-25T02:00:00Z',
  decisionDeadlineAt: '2099-09-26T02:00:00Z',
  heldCreditId: '96de7b84-14ae-46cd-bfa1-8314d1366b02',
  replacesAppointmentId: null,
  replacedByAppointmentId: null,
  decidedAt: '2099-09-26T01:00:00Z',
  decisionReason: 'SPECIALIST_ACCEPTED',
  cancelledAt: null,
  cancellationReason: null,
  cancellationActor: null,
  cancellationCreditOutcome: null,
  sessionOutcome: 'COMPLETED',
  sessionOutcomeReason: 'EVIDENCE_REQUIREMENTS_MET',
  sessionPolicyVersion: 'chat-session-completion-v1',
  sessionEndedAt: '2099-09-27T03:00:00Z',
  sessionSettledAt: '2099-09-27T03:05:00Z',
  completionFactId: '20a7e5d8-7960-42fb-9706-e642f849b78f',
  creditState: 'CONSUMED',
  history: [],
  version: 4,
}

const openDispute = {
  id: '40a7e5d8-7960-42fb-9706-e642f849b78f',
  appointmentId: appointment.id,
  appointmentVersion: 4,
  status: 'OPEN' as const,
  openedByRole: 'USER' as const,
  reasonCode: 'OUTCOME_INCORRECT' as const,
  evidenceType: null,
  evidenceOccurredAt: null,
  openedAt: '2099-09-27T04:00:00Z',
  eligibleUntil: '2099-09-28T03:05:00Z',
  settlementGated: true,
  resolutionOutcome: null,
  resolutionReason: null,
  resolvedAt: null,
  priorAppointmentStatus: null,
  priorSessionOutcome: null,
  resultingAppointmentStatus: null,
  resultingSessionOutcome: null,
  creditAction: null,
  version: 0,
  evidenceImages: [] as unknown[],
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    await screen.findByRole('button', { name: 'Báo lỗi buổi tư vấn' }),
  )
}

describe('AppointmentDisputePanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    client.dispute.mockRejectedValue(
      new ApiError({
        message: 'not found',
        code: 'APPOINTMENT_DISPUTE_NOT_FOUND',
        status: 404,
      }),
    )
  })

  it('reuses one command key after an ambiguous committed response failure', async () => {
    const user = userEvent.setup()
    client.openDispute
      .mockRejectedValueOnce(
        new ApiError({
          message: 'timeout',
          code: 'REQUEST_TIMEOUT',
          status: 504,
        }),
      )
      .mockResolvedValueOnce(openDispute)

    render(
      <AppointmentDisputePanel
        appointment={appointment}
        role="USER"
        generatedAt="2099-09-27T04:00:00Z"
      />,
    )
    await openDialog(user)
    await user.click(screen.getByRole('radio', { name: /Có sự cố kỹ thuật/ }))
    const submit = screen.getByRole('button', { name: 'Gửi yêu cầu xem xét' })
    await user.click(submit)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nội dung vẫn được giữ',
    )
    await user.click(submit)

    await screen.findByText('Yêu cầu đang được xem xét')
    const firstKey = client.openDispute.mock.calls[0][3]
    expect(client.openDispute.mock.calls[1][3]).toBe(firstKey)
    expect(client.openDispute).toHaveBeenCalledTimes(2)
  })

  it('sends the reason alone until a reason is chosen, then closes on success', async () => {
    const user = userEvent.setup()
    client.openDispute.mockResolvedValueOnce(openDispute)
    render(
      <AppointmentDisputePanel
        appointment={appointment}
        role="USER"
        generatedAt="2099-09-27T04:00:00Z"
      />,
    )
    await openDialog(user)
    const submit = screen.getByRole('button', { name: 'Gửi yêu cầu xem xét' })
    expect(submit).toBeDisabled()
    expect(screen.queryByLabelText('Thời điểm xảy ra')).not.toBeInTheDocument()

    await user.click(
      screen.getByRole('radio', { name: /Kết quả phiên chưa đúng/ }),
    )
    await user.click(submit)

    expect(client.openDispute).toHaveBeenCalledWith(
      appointment.id,
      'USER',
      {
        reasonCode: 'OUTCOME_INCORRECT',
        evidenceType: null,
        evidenceOccurredAt: null,
      },
      expect.any(String),
    )
    expect(
      await screen.findByLabelText('Trạng thái yêu cầu xem xét'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Báo lỗi buổi tư vấn' }),
    ).not.toBeInTheDocument()
  })

  it('sends optional evidence as an instant inside the session window', async () => {
    const user = userEvent.setup()
    client.openDispute.mockResolvedValueOnce(openDispute)
    render(
      <AppointmentDisputePanel
        appointment={appointment}
        role="SPECIALIST"
        generatedAt="2099-09-27T04:00:00Z"
      />,
    )
    await openDialog(user)
    await user.click(screen.getByRole('radio', { name: /Có sự cố kỹ thuật/ }))
    await user.selectOptions(
      screen.getByLabelText(/Loại sự cố/),
      'CONNECTION_INCIDENT',
    )
    const submit = screen.getByRole('button', { name: 'Gửi yêu cầu xem xét' })

    // The window is 09:00-10:00 in Asia/Ho_Chi_Minh; 11:00 is outside it.
    fireEvent.change(screen.getByLabelText('Thời điểm xảy ra'), {
      target: { value: '2099-09-27T11:00' },
    })
    await user.click(submit)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'trong giờ diễn ra buổi tư vấn',
    )
    expect(client.openDispute).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Thời điểm xảy ra'), {
      target: { value: '2099-09-27T09:30' },
    })
    await user.click(submit)
    expect(client.openDispute).toHaveBeenCalledWith(
      appointment.id,
      'SPECIALIST',
      {
        reasonCode: 'TECHNICAL_FAILURE',
        evidenceType: 'CONNECTION_INCIDENT',
        evidenceOccurredAt: '2099-09-27T02:30:00.000Z',
      },
      expect.any(String),
    )
  })

  it('shows a resolved credit release without exposing raw evidence', async () => {
    client.dispute.mockResolvedValue({
      ...openDispute,
      status: 'RESOLVED',
      resolutionOutcome: 'RELEASE_USER_CREDIT',
      resolutionReason: 'TECHNICAL_FAILURE_CONFIRMED',
      resolvedAt: '2099-09-27T05:00:00Z',
      priorAppointmentStatus: 'COMPLETED',
      priorSessionOutcome: 'COMPLETED',
      resultingAppointmentStatus: 'COMPLETED',
      resultingSessionOutcome: 'COMPLETED',
      creditAction: 'ADJUSTED_RELEASED',
      version: 1,
    })
    render(
      <AppointmentDisputePanel
        appointment={appointment}
        role="USER"
        generatedAt="2099-09-29T04:00:00Z"
      />,
    )
    expect(
      await screen.findByText('Đã trả lại buổi tư vấn'),
    ).toBeInTheDocument()
    await waitFor(() => expect(client.openDispute).not.toHaveBeenCalled())
    expect(
      screen.queryByText(/ACCESS_LOG|CONNECTION_INCIDENT/),
    ).not.toBeInTheDocument()
  })

  it('offers the conduct reason to the user only', async () => {
    const user = userEvent.setup()
    const { unmount } = render(
      <AppointmentDisputePanel
        appointment={appointment}
        role="USER"
        generatedAt="2099-09-27T04:00:00Z"
      />,
    )
    await openDialog(user)
    expect(
      screen.getByRole('radio', { name: /Thái độ của chuyên gia/ }),
    ).toBeInTheDocument()
    unmount()
    render(
      <AppointmentDisputePanel
        appointment={appointment}
        role="SPECIALIST"
        generatedAt="2099-09-27T04:00:00Z"
      />,
    )
    await openDialog(user)
    expect(
      screen.queryByRole('radio', { name: /Thái độ của chuyên gia/ }),
    ).not.toBeInTheDocument()
  })

  it('lets the user add evidence images to their open dispute only', async () => {
    client.dispute.mockResolvedValue({
      ...openDispute,
      reasonCode: 'SPECIALIST_CONDUCT',
    })
    const { unmount } = render(
      <AppointmentDisputePanel
        appointment={appointment}
        role="USER"
        generatedAt="2099-09-27T04:00:00Z"
      />,
    )
    expect(
      await screen.findByRole('button', { name: 'Chọn ảnh' }),
    ).toBeInTheDocument()
    unmount()
    render(
      <AppointmentDisputePanel
        appointment={appointment}
        role="SPECIALIST"
        generatedAt="2099-09-27T04:00:00Z"
      />,
    )
    await screen.findByText('Yêu cầu đang được xem xét')
    expect(
      screen.queryByRole('button', { name: 'Chọn ảnh' }),
    ).not.toBeInTheDocument()
  })

  it('MB-1686 shows a retry, not a new report, when the status read fails', async () => {
    client.dispute
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(openDispute)
    const user = userEvent.setup()
    render(
      <AppointmentDisputePanel
        appointment={appointment}
        role="USER"
        generatedAt="2099-09-27T04:00:00Z"
      />,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa thể tải trạng thái xem xét',
    )
    expect(
      screen.queryByRole('button', { name: 'Báo lỗi buổi tư vấn' }),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(
      await screen.findByRole('region', { name: 'Trạng thái yêu cầu xem xét' }),
    ).toBeInTheDocument()
  })
})
