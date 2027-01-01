import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { mergeAppointmentChatMessages } from '../model/chat-messages'
import AppointmentChatPanel from './AppointmentChatPanel'

const api = vi.hoisted(() => ({
  chatEligibility: vi.fn(),
  chatHistory: vi.fn(),
  socketCredential: vi.fn(),
  removeChatMessage: vi.fn(),
  reportChatMessage: vi.fn(),
}))

const realtime = vi.hoisted(() => ({
  connect: vi.fn(),
  stop: vi.fn(),
  resume: vi.fn(),
  subscribe: vi.fn().mockResolvedValue('sent'),
  sendMessage: vi.fn().mockResolvedValue('sent'),
  checkIn: vi.fn().mockResolvedValue('sent'),
  heartbeat: vi.fn().mockReturnValue('sent'),
}))
const transport = vi.hoisted(() => ({
  options: undefined as
    | {
        onState?: (state: {
          phase: string
          reconnectAttempt: number
          recovery: string
          issue?: { code: string; message: string; retryable: boolean }
        }) => void
        onAcknowledgement?: (ack: { commandId: string }) => void
        onEvent?: (event: {
          schemaVersion: 1
          eventId: string
          eventType: 'message.created'
          correlationId: string
          occurredAt: string
          payload: {
            messageId: string
            conversationId: string
            senderId: string
            clientMessageId: string
            type: 'TEXT'
            content: string | null
            sentAt: string
            state: 'VISIBLE' | 'DELETED'
            deletedAt: string | null
            schemaVersion: 1
          }
        }) => void
      }
    | undefined,
}))

vi.mock('../api/chat-browser-client', () => api)
vi.mock('@/lib/realtime', () => ({
  createCheckInCommand: vi.fn(() => ({ commandType: 'conversation.check-in' })),
  createHeartbeatCommand: vi.fn(() => ({ commandType: 'presence.heartbeat' })),
  createMessageCommand: vi.fn((_id: string, content: string) => ({
    commandType: 'message.send',
    commandId: '20000000-0000-4000-8000-000000000050',
    payload: {
      clientMessageId: '20000000-0000-4000-8000-000000000051',
      content,
    },
  })),
  createSocketIoFactory: vi.fn(() => vi.fn()),
  createSubscribeCommand: vi.fn(() => ({
    commandType: 'conversation.subscribe',
  })),
  RealtimeTransport: vi.fn((options) => {
    transport.options = options
    return realtime
  }),
}))

const appointmentId = '10a7e5d8-7960-42fb-9706-e642f849b78f'
const baseDecision = {
  conversationId: appointmentId,
  appointmentId,
  userAccountId: '9e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
  specialistAccountId: '43b7dbb4-021e-4c75-ae48-bfa7126c7256',
  phase: 'WAITING' as const,
  reasonCode: 'APPOINTMENT_WAITING',
  subscribeAllowed: true,
  sendAllowed: false,
  historyAllowed: true,
  checkInAllowed: true,
  participantCheckedIn: false,
  sessionOutcome: null,
  creditState: 'HELD' as const,
  scheduledStartAt: '2099-09-27T02:00:00Z',
  scheduledEndAt: '2099-09-27T03:00:00Z',
  serverTime: '2099-09-27T01:55:00Z',
}

describe('AppointmentChatPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    realtime.sendMessage.mockReset().mockResolvedValue('sent')
    realtime.checkIn.mockReset().mockResolvedValue('sent')
    transport.options = undefined
    api.chatHistory.mockResolvedValue({
      items: [],
      nextCursor: null,
      hasMore: false,
    })
    api.socketCredential.mockResolvedValue({
      accessToken: 'a'.repeat(43),
      expiresAt: '2099-09-27T01:56:00Z',
      endpoint: 'http://localhost:3004/',
    })
    api.removeChatMessage.mockReset()
    api.reportChatMessage.mockReset()
  })

  it('keeps a realtime tombstone when delayed history returns a stale visible frame', () => {
    const visible = {
      messageId: '11111111-1111-4111-8111-111111111111',
      conversationId: appointmentId,
      senderId: baseDecision.userAccountId,
      clientMessageId: '22222222-2222-4222-8222-222222222222',
      type: 'TEXT' as const,
      content: 'stale content',
      sentAt: '2099-09-27T02:01:00Z',
      state: 'VISIBLE' as const,
      deletedAt: null,
      schemaVersion: 1 as const,
    }
    const tombstone = {
      ...visible,
      content: null,
      state: 'DELETED' as const,
      deletedAt: '2099-09-27T02:02:00Z',
    }

    expect(mergeAppointmentChatMessages([tombstone], [visible])).toEqual([
      tombstone,
    ])
  })

  it('keeps a history tombstone when a delayed socket frame is stale', () => {
    const visible = {
      messageId: '33333333-3333-4333-8333-333333333333',
      conversationId: appointmentId,
      senderId: baseDecision.specialistAccountId,
      clientMessageId: '44444444-4444-4444-8444-444444444444',
      type: 'TEXT' as const,
      content: 'late socket content',
      sentAt: '2099-09-27T02:03:00Z',
      state: 'VISIBLE' as const,
      deletedAt: null,
      schemaVersion: 1 as const,
    }
    const tombstone = {
      ...visible,
      content: null,
      state: 'DELETED' as const,
      deletedAt: '2099-09-27T02:04:00Z',
    }

    expect(
      mergeAppointmentChatMessages([visible], [tombstone, visible]),
    ).toEqual([tombstone])
  })

  it('reuses the report idempotency key after a lost response', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ACTIVE',
      sendAllowed: true,
    })
    api.chatHistory.mockResolvedValue({
      items: [
        {
          messageId: '55555555-5555-4555-8555-555555555555',
          conversationId: appointmentId,
          senderId: baseDecision.specialistAccountId,
          clientMessageId: '66666666-6666-4666-8666-666666666666',
          type: 'TEXT',
          content: 'report target',
          sentAt: '2099-09-27T02:05:00Z',
          state: 'VISIBLE',
          deletedAt: null,
          schemaVersion: 1,
        },
      ],
      nextCursor: null,
      hasMore: false,
    })
    api.reportChatMessage
      .mockRejectedValueOnce(new Error('response lost'))
      .mockResolvedValueOnce({
        reportId: '77777777-7777-4777-8777-777777777777',
        state: 'OPEN',
        duplicate: true,
      })
    render(<AppointmentChatPanel appointmentId={appointmentId} />)

    fireEvent.click(
      await screen.findByRole('button', { name: 'Tùy chọn tin nhắn' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Báo cáo tin nhắn' }))
    const submit = screen.getByRole('button', { name: 'Gửi báo cáo' })
    expect(submit).toBeDisabled()
    expect(screen.getByText('Chọn một lý do để gửi báo cáo.')).toBeVisible()
    fireEvent.click(screen.getByRole('radio', { name: 'Quấy rối' }))
    fireEvent.click(submit)
    await waitFor(() => expect(api.reportChatMessage).toHaveBeenCalledTimes(1))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa gửi được báo cáo',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))
    await waitFor(() => expect(api.reportChatMessage).toHaveBeenCalledTimes(2))

    expect(api.reportChatMessage.mock.calls[0]?.[2]).toBe(
      api.reportChatMessage.mock.calls[1]?.[2],
    )
  })

  it('sends the optional context with the report and moves through the menu with arrow keys', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ACTIVE',
      sendAllowed: true,
    })
    api.chatHistory.mockResolvedValue({
      items: [
        {
          messageId: '55555555-5555-4555-8555-555555555555',
          conversationId: appointmentId,
          senderId: baseDecision.specialistAccountId,
          clientMessageId: '66666666-6666-4666-8666-666666666666',
          type: 'TEXT',
          content: 'report target',
          sentAt: '2099-09-27T02:05:00Z',
          state: 'VISIBLE',
          deletedAt: null,
          schemaVersion: 1,
        },
      ],
      nextCursor: null,
      hasMore: false,
    })
    api.reportChatMessage.mockResolvedValue({
      reportId: '77777777-7777-4777-8777-777777777777',
      state: 'OPEN',
      duplicate: false,
    })
    render(<AppointmentChatPanel appointmentId={appointmentId} />)

    fireEvent.click(
      await screen.findByRole('button', { name: 'Tùy chọn tin nhắn' }),
    )
    const item = screen.getByRole('menuitem', { name: 'Báo cáo tin nhắn' })
    await waitFor(() => expect(item).toHaveFocus())
    fireEvent.keyDown(document, { key: 'ArrowDown' })
    expect(item).toHaveFocus()
    fireEvent.click(item)
    fireEvent.click(screen.getByRole('radio', { name: 'Tin rác' }))
    fireEvent.change(screen.getByRole('textbox', { name: /không bắt buộc/ }), {
      target: { value: '  Gửi liên tục  ' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Gửi báo cáo' }))

    await waitFor(() => expect(api.reportChatMessage).toHaveBeenCalledTimes(1))
    expect(api.reportChatMessage.mock.calls[0]?.slice(3)).toEqual([
      'SPAM',
      'Gửi liên tục',
    ])
    expect(
      await screen.findByText('Báo cáo đã được gửi để xem xét.'),
    ).toBeVisible()
  })

  it('keeps a deleted message from the other side reportable, but not your own', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ACTIVE',
      sendAllowed: true,
    })
    const deleted = {
      conversationId: appointmentId,
      type: 'TEXT' as const,
      content: '',
      sentAt: '2099-09-27T02:05:00Z',
      state: 'DELETED' as const,
      deletedAt: '2099-09-27T02:06:00Z',
      schemaVersion: 1,
    }
    api.chatHistory.mockResolvedValue({
      items: [
        {
          ...deleted,
          messageId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          senderId: baseDecision.specialistAccountId,
          clientMessageId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        },
        {
          ...deleted,
          messageId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          senderId: baseDecision.userAccountId,
          clientMessageId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        },
      ],
      nextCursor: null,
      hasMore: false,
    })
    render(<AppointmentChatPanel appointmentId={appointmentId} />)

    const triggers = await screen.findAllByRole('button', {
      name: 'Tùy chọn tin nhắn',
    })
    expect(triggers).toHaveLength(1)
    fireEvent.click(triggers[0]!)
    expect(
      screen.getByRole('menuitem', { name: 'Báo cáo tin nhắn' }),
    ).toBeVisible()
  })

  it('offers delete on your own message and closes the menu with Escape', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ACTIVE',
      sendAllowed: true,
    })
    api.chatHistory.mockResolvedValue({
      items: [
        {
          messageId: '88888888-8888-4888-8888-888888888888',
          conversationId: appointmentId,
          senderId: baseDecision.userAccountId,
          clientMessageId: '99999999-9999-4999-8999-999999999999',
          type: 'TEXT',
          content: 'own message',
          sentAt: '2099-09-27T02:05:00Z',
          state: 'VISIBLE',
          deletedAt: null,
          schemaVersion: 1,
        },
      ],
      nextCursor: null,
      hasMore: false,
    })
    render(<AppointmentChatPanel appointmentId={appointmentId} />)

    const trigger = await screen.findByRole('button', {
      name: 'Tùy chọn tin nhắn',
    })
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    fireEvent.click(trigger)
    const item = screen.getByRole('menuitem', { name: 'Xóa tin nhắn' })
    await waitFor(() => expect(item).toHaveFocus())
    expect(
      screen.queryByRole('menuitem', { name: 'Báo cáo tin nhắn' }),
    ).not.toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('returns focus to the trigger when the report dialog is cancelled', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ACTIVE',
      sendAllowed: true,
    })
    api.chatHistory.mockResolvedValue({
      items: [
        {
          messageId: '55555555-5555-4555-8555-555555555555',
          conversationId: appointmentId,
          senderId: baseDecision.specialistAccountId,
          clientMessageId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          type: 'TEXT',
          content: 'target',
          sentAt: '2099-09-27T02:05:00Z',
          state: 'VISIBLE',
          deletedAt: null,
          schemaVersion: 1,
        },
      ],
      nextCursor: null,
      hasMore: false,
    })
    render(<AppointmentChatPanel appointmentId={appointmentId} />)

    const trigger = await screen.findByRole('button', {
      name: 'Tùy chọn tin nhắn',
    })
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Báo cáo tin nhắn' }))
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('returns focus to the composer after deleting your own message', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ACTIVE',
      sendAllowed: true,
    })
    api.chatHistory.mockResolvedValue({
      items: [
        {
          messageId: '88888888-8888-4888-8888-888888888888',
          conversationId: appointmentId,
          senderId: baseDecision.userAccountId,
          clientMessageId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          type: 'TEXT',
          content: 'target',
          sentAt: '2099-09-27T02:05:00Z',
          state: 'VISIBLE',
          deletedAt: null,
          schemaVersion: 1,
        },
      ],
      nextCursor: null,
      hasMore: false,
    })
    api.removeChatMessage.mockResolvedValue({
      messageId: '88888888-8888-4888-8888-888888888888',
      deletedAt: '2099-09-27T02:06:00Z',
    })
    render(<AppointmentChatPanel appointmentId={appointmentId} />)

    fireEvent.click(
      await screen.findByRole('button', { name: 'Tùy chọn tin nhắn' }),
    )
    fireEvent.click(screen.getByRole('menuitem', { name: 'Xóa tin nhắn' }))
    const dialog = await screen.findByRole('dialog', {
      name: 'Xóa tin nhắn này?',
    })
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Xóa tin nhắn' }),
    )
    await waitFor(() => expect(api.removeChatMessage).toHaveBeenCalledOnce())
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Tin nhắn' })).toHaveFocus(),
    )
  })

  it('ignores the message menu while that message is being moderated', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ACTIVE',
      sendAllowed: true,
    })
    api.chatHistory.mockResolvedValue({
      items: [
        {
          messageId: '88888888-8888-4888-8888-888888888888',
          conversationId: appointmentId,
          senderId: baseDecision.userAccountId,
          clientMessageId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          type: 'TEXT',
          content: 'target',
          sentAt: '2099-09-27T02:05:00Z',
          state: 'VISIBLE',
          deletedAt: null,
          schemaVersion: 1,
        },
      ],
      nextCursor: null,
      hasMore: false,
    })
    api.removeChatMessage.mockReturnValue(new Promise(() => undefined))
    render(<AppointmentChatPanel appointmentId={appointmentId} />)

    const trigger = await screen.findByRole('button', {
      name: 'Tùy chọn tin nhắn',
    })
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Xóa tin nhắn' }))
    const dialog = await screen.findByRole('dialog', {
      name: 'Xóa tin nhắn này?',
    })
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Xóa tin nhắn' }),
    )
    await waitFor(() => expect(trigger).toHaveAttribute('aria-busy', 'true'))
    expect(trigger).toBeEnabled()
    fireEvent.click(trigger)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('enters the waiting room but keeps sending disabled before the start', async () => {
    api.chatEligibility.mockResolvedValue(baseDecision)
    render(<AppointmentChatPanel appointmentId={appointmentId} />)

    expect((await screen.findAllByText(/phòng chờ/i)).length).toBeGreaterThan(0)
    expect(screen.getByRole('textbox', { name: 'Tin nhắn' })).toBeDisabled()
    await waitFor(() => expect(realtime.connect).toHaveBeenCalledOnce())
    expect(realtime.subscribe).toHaveBeenCalledOnce()
  })

  it('enables the composer only while the server reports ACTIVE', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ACTIVE',
      reasonCode: 'APPOINTMENT_ACTIVE',
      sendAllowed: true,
      serverTime: '2099-09-27T02:05:00Z',
    })
    render(<AppointmentChatPanel appointmentId={appointmentId} />)

    expect(
      (await screen.findAllByText(/đang diễn ra/i)).length,
    ).toBeGreaterThan(0)
    expect(screen.getByRole('textbox', { name: 'Tin nhắn' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: 'Gửi lời chào' }))
    expect(screen.getByRole('textbox', { name: 'Tin nhắn' })).toHaveValue(
      'Chào chuyên gia, mình đã sẵn sàng bắt đầu.',
    )
  })

  it('bare thread drops the panel header and says when the room opens', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'TOO_EARLY',
      reasonCode: 'APPOINTMENT_TOO_EARLY',
      checkInAllowed: false,
      serverTime: '2099-09-27T01:00:00Z',
    })
    render(
      <AppointmentChatPanel
        appointmentId={appointmentId}
        timezone="UTC"
        timelineLabel="Phiên tham vấn lúc 02:00 – 03:00"
        bare
      />,
    )

    expect(await screen.findByText('Phòng chat chưa mở')).toBeInTheDocument()
    expect(
      screen.getByText('Phòng chờ mở lúc 01:50, 10 phút trước buổi hẹn.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Phiên tham vấn lúc 02:00 – 03:00'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Phòng chat lịch hẹn')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /thông tin buổi hẹn/i }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Tin nhắn' })).toBeDisabled()
  })

  it('bare thread names the specialist and keeps the composer while ACTIVE', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ACTIVE',
      reasonCode: 'APPOINTMENT_ACTIVE',
      sendAllowed: true,
      serverTime: '2099-09-27T02:05:00Z',
    })
    api.chatHistory.mockResolvedValue({
      items: [
        {
          messageId: '30000000-0000-4000-8000-000000000001',
          conversationId: appointmentId,
          senderId: baseDecision.specialistAccountId,
          clientMessageId: '30000000-0000-4000-8000-000000000002',
          type: 'TEXT',
          content: 'Chào bạn',
          sentAt: '2099-09-27T02:01:00Z',
          state: 'VISIBLE',
          deletedAt: null,
          schemaVersion: 1,
        },
      ],
      nextCursor: null,
      hasMore: false,
    })
    render(
      <AppointmentChatPanel
        appointmentId={appointmentId}
        specialistName="ThS. Trần Minh Khuê"
        bare
      />,
    )

    expect(await screen.findByText('Chào bạn')).toBeInTheDocument()
    expect(screen.getByText('ThS. Trần Minh Khuê')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Tin nhắn' })).toBeEnabled()
  })

  it('shows ended history as read-only without opening a socket', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ENDED_PROCESSING',
      reasonCode: 'SESSION_OUTCOME_PROCESSING',
      subscribeAllowed: false,
      checkInAllowed: false,
      serverTime: '2099-09-27T03:01:00Z',
    })
    render(<AppointmentChatPanel appointmentId={appointmentId} />)

    expect(await screen.findByText(/đang tổng hợp/i)).toBeInTheDocument()
    expect(screen.getByText(/Credit đang được giữ/i)).toBeInTheDocument()
    expect(api.chatHistory).toHaveBeenCalledWith(appointmentId)
    expect(realtime.connect).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox', { name: 'Tin nhắn' })).toBeDisabled()
  })

  it('requires an explicit check-in and then shows the recorded state', async () => {
    api.chatEligibility
      .mockResolvedValueOnce(baseDecision)
      .mockResolvedValue({ ...baseDecision, participantCheckedIn: true })
    render(<AppointmentChatPanel appointmentId={appointmentId} />)

    const button = await screen.findByRole('button', {
      name: 'Xác nhận tham gia',
    })
    await waitFor(() => expect(realtime.connect).toHaveBeenCalledOnce())
    expect(realtime.checkIn).not.toHaveBeenCalled()
    fireEvent.click(button)

    await waitFor(() => expect(realtime.checkIn).toHaveBeenCalledOnce())
    expect(await screen.findByText('Đã ghi nhận điểm danh')).toBeInTheDocument()
  })

  it('keeps socket presence alive while waiting for explicit check-in', async () => {
    api.chatEligibility.mockResolvedValue(baseDecision)
    render(<AppointmentChatPanel appointmentId={appointmentId} />)
    await waitFor(() =>
      expect(transport.options?.onState).toBeTypeOf('function'),
    )

    vi.useFakeTimers()
    try {
      act(() =>
        transport.options?.onState?.({
          phase: 'ready',
          reconnectAttempt: 0,
          recovery: 'not-needed',
        }),
      )
      await act(async () => vi.advanceTimersByTimeAsync(15_000))

      expect(realtime.heartbeat).toHaveBeenCalledOnce()
    } finally {
      vi.useRealTimers()
    }
  })

  it('visually distinguishes the current participant messages', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ACTIVE',
      reasonCode: 'APPOINTMENT_ACTIVE',
      sendAllowed: true,
    })
    api.chatHistory.mockResolvedValue({
      items: [
        {
          messageId: '11111111-1111-4111-8111-111111111111',
          conversationId: appointmentId,
          senderId: baseDecision.specialistAccountId,
          clientMessageId: '22222222-2222-4222-8222-222222222222',
          type: 'TEXT',
          content: 'Tin nhắn từ chuyên gia',
          sentAt: '2099-09-27T02:01:00Z',
          schemaVersion: 1,
        },
        {
          messageId: '33333333-3333-4333-8333-333333333333',
          conversationId: appointmentId,
          senderId: baseDecision.userAccountId,
          clientMessageId: '44444444-4444-4444-8444-444444444444',
          type: 'TEXT',
          content: 'Tin nhắn từ người dùng',
          sentAt: '2099-09-27T02:02:00Z',
          schemaVersion: 1,
        },
      ],
      nextCursor: null,
      hasMore: false,
    })

    render(
      <AppointmentChatPanel
        appointmentId={appointmentId}
        viewerRole="SPECIALIST"
      />,
    )

    expect(await screen.findByLabelText('Tin nhắn của bạn')).toHaveTextContent(
      'Tin nhắn từ chuyên gia',
    )
    expect(screen.getByLabelText('Tin nhắn từ Khách hàng')).toHaveTextContent(
      'Tin nhắn từ người dùng',
    )
  })

  it('renders an inbound realtime message from message.created', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ACTIVE',
      reasonCode: 'APPOINTMENT_ACTIVE',
      sendAllowed: true,
    })
    render(<AppointmentChatPanel appointmentId={appointmentId} />)
    await waitFor(() =>
      expect(transport.options?.onEvent).toBeTypeOf('function'),
    )

    act(() =>
      transport.options?.onEvent?.({
        schemaVersion: 1,
        eventId: '11111111-1111-4111-8111-111111111111',
        eventType: 'message.created',
        correlationId: 'inbound-message-test',
        occurredAt: '2099-09-27T02:03:00Z',
        payload: {
          messageId: '22222222-2222-4222-8222-222222222222',
          conversationId: appointmentId,
          senderId: baseDecision.specialistAccountId,
          clientMessageId: '33333333-3333-4333-8333-333333333333',
          type: 'TEXT',
          content: 'Tin nhắn realtime từ chuyên gia',
          sentAt: '2099-09-27T02:03:00Z',
          state: 'VISIBLE',
          deletedAt: null,
          schemaVersion: 1,
        },
      }),
    )

    expect(
      await screen.findByText('Tin nhắn realtime từ chuyên gia'),
    ).toBeVisible()
  })

  it.each([
    ['CANCELLED', 'Lịch hẹn đã bị hủy'],
    ['RESCHEDULED', 'Lịch hẹn đã được đổi'],
  ] as const)('shows %s history as read-only', async (phase, message) => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase,
      reasonCode:
        phase === 'CANCELLED'
          ? 'APPOINTMENT_CANCELLED'
          : 'APPOINTMENT_RESCHEDULED',
      subscribeAllowed: false,
    })
    render(<AppointmentChatPanel appointmentId={appointmentId} />)

    expect(
      await screen.findByText(new RegExp(message, 'i')),
    ).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Tin nhắn' })).toBeDisabled()
    expect(realtime.connect).not.toHaveBeenCalled()
  })

  it('shows reconnecting and a stable exhausted-connection failure', async () => {
    api.chatEligibility.mockResolvedValue(baseDecision)
    render(<AppointmentChatPanel appointmentId={appointmentId} />)
    await waitFor(() =>
      expect(transport.options?.onState).toBeTypeOf('function'),
    )

    act(() =>
      transport.options?.onState?.({
        phase: 'reconnecting',
        reconnectAttempt: 1,
        recovery: 'pending',
      }),
    )
    expect(screen.getByText(/Đang kết nối lại/i)).toBeInTheDocument()

    act(() =>
      transport.options?.onState?.({
        phase: 'disconnected',
        reconnectAttempt: 5,
        recovery: 'failed',
        issue: {
          code: 'RECONNECT_EXHAUSTED',
          message: 'Reconnect attempt limit reached.',
          retryable: true,
        },
      }),
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      /Không thể duy trì kết nối chat/i,
    )
  })

  it('specialist readonly uses a clear state instead of a disabled fake composer', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'COMPLETED',
      subscribeAllowed: false,
      checkInAllowed: false,
      creditState: 'CONSUMED',
    })
    render(
      <AppointmentChatPanel
        appointmentId={appointmentId}
        viewerRole="SPECIALIST"
      />,
    )
    expect(
      await screen.findByText('Cuộc trò chuyện hiện ở chế độ chỉ đọc.'),
    ).toBeVisible()
    expect(
      screen.queryByRole('textbox', { name: 'Tin nhắn' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Tạo bản tóm tắt' }),
    ).toHaveAttribute(
      'href',
      `/specialist/clients?appointmentId=${appointmentId}`,
    )
    expect(realtime.connect).not.toHaveBeenCalled()
  })

  it('protects Vietnamese composition and retains the draft on send failure', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ACTIVE',
      sendAllowed: true,
    })
    realtime.sendMessage.mockResolvedValue('blocked')
    render(
      <AppointmentChatPanel
        appointmentId={appointmentId}
        viewerRole="SPECIALIST"
      />,
    )
    const input = await screen.findByRole('textbox', { name: 'Tin nhắn' })
    await waitFor(() => expect(realtime.connect).toHaveBeenCalled())
    fireEvent.change(input, { target: { value: 'Tôi đang gõ tiếng Việt' } })
    fireEvent.compositionStart(input)
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 })
    expect(realtime.sendMessage).not.toHaveBeenCalled()
    fireEvent.compositionEnd(input)
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true })
    expect(realtime.sendMessage).not.toHaveBeenCalled()
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bản nháp vẫn được giữ',
    )
    expect(input).toHaveValue('Tôi đang gõ tiếng Việt')
  })

  it('serializes pending sends and clears only after acknowledgment', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ACTIVE',
      sendAllowed: true,
    })
    let resolveSend!: (result: string) => void
    realtime.sendMessage.mockReturnValue(
      new Promise((resolve) => {
        resolveSend = resolve
      }),
    )
    render(
      <AppointmentChatPanel
        appointmentId={appointmentId}
        viewerRole="SPECIALIST"
      />,
    )
    const input = await screen.findByRole('textbox', { name: 'Tin nhắn' })
    await waitFor(() => expect(realtime.connect).toHaveBeenCalled())
    fireEvent.change(input, { target: { value: 'Bản nháp chưa gửi' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(realtime.sendMessage).toHaveBeenCalledTimes(1)
    expect(input).toHaveValue('Bản nháp chưa gửi')
    expect(input).toBeDisabled()
    await act(async () => resolveSend('sent'))
    expect(input).toHaveValue('Bản nháp chưa gửi')
    act(() =>
      transport.options?.onAcknowledgement?.({
        commandId: '20000000-0000-4000-8000-000000000050',
      }),
    )
    expect(input).toHaveValue('')
  })

  it('clears protected history when the latest eligibility no longer permits it', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ENDED_PROCESSING',
      subscribeAllowed: false,
      checkInAllowed: false,
    })
    api.chatHistory.mockResolvedValue({
      items: [
        {
          messageId: 'm1',
          conversationId: appointmentId,
          senderId: baseDecision.userAccountId,
          content: 'Lịch sử riêng tư',
          sentAt: baseDecision.scheduledStartAt,
        },
      ],
      hasMore: false,
      nextCursor: null,
    })
    render(
      <AppointmentChatPanel
        appointmentId={appointmentId}
        viewerRole="SPECIALIST"
      />,
    )
    expect(await screen.findByText('Lịch sử riêng tư')).toBeVisible()
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      historyAllowed: false,
      subscribeAllowed: false,
      sendAllowed: false,
      checkInAllowed: false,
    })
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại phòng chat' }))
    await waitFor(() =>
      expect(screen.queryByText('Lịch sử riêng tư')).not.toBeInTheDocument(),
    )
    expect(realtime.connect).not.toHaveBeenCalled()
  })

  it('keeps the transcript when one refresh fails without revoking access', async () => {
    api.chatEligibility.mockResolvedValue({
      ...baseDecision,
      phase: 'ENDED_PROCESSING',
      subscribeAllowed: false,
      checkInAllowed: false,
    })
    api.chatHistory.mockResolvedValue({
      items: [
        {
          messageId: 'm1',
          conversationId: appointmentId,
          senderId: baseDecision.userAccountId,
          content: 'Lịch sử còn đó',
          sentAt: baseDecision.scheduledStartAt,
        },
      ],
      hasMore: false,
      nextCursor: null,
    })
    render(<AppointmentChatPanel appointmentId={appointmentId} />)
    expect(await screen.findByText('Lịch sử còn đó')).toBeVisible()
    api.chatEligibility.mockRejectedValueOnce(new Error('network down'))
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại phòng chat' }))
    expect(
      await screen.findByText(
        'Không thể cập nhật phòng chat. Vui lòng thử lại.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Lịch sử còn đó')).toBeVisible()
  })

  it('offers the messages before the newest page', async () => {
    const message = (id: string, content: string, minute: string) => ({
      messageId: id,
      conversationId: appointmentId,
      senderId: baseDecision.userAccountId,
      clientMessageId: id,
      type: 'TEXT' as const,
      content,
      sentAt: `2099-09-27T02:${minute}:00Z`,
      state: 'VISIBLE' as const,
      deletedAt: null,
      schemaVersion: 1 as const,
    })
    api.chatEligibility.mockResolvedValue(baseDecision)
    api.chatHistory.mockImplementation(async (_id: string, cursor?: string) =>
      cursor
        ? {
            items: [message('m1', 'tin đầu buổi', '01')],
            nextCursor: null,
            hasMore: false,
          }
        : {
            items: [message('m2', 'tin mới nhất', '30')],
            nextCursor: 'older',
            hasMore: true,
          },
    )
    render(<AppointmentChatPanel appointmentId={appointmentId} bare />)

    fireEvent.click(
      await screen.findByRole('button', { name: 'Xem tin nhắn cũ hơn' }),
    )

    expect(await screen.findByText('tin đầu buổi')).toBeInTheDocument()
    expect(api.chatHistory).toHaveBeenLastCalledWith(appointmentId, 'older')
    expect(screen.getByText('tin mới nhất')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Xem tin nhắn cũ hơn' }),
    ).not.toBeInTheDocument()
  })

  it('reconnects with a new credential after the socket session expires', async () => {
    api.chatEligibility.mockResolvedValue(baseDecision)
    render(<AppointmentChatPanel appointmentId={appointmentId} />)
    await waitFor(() =>
      expect(transport.options?.onState).toBeTypeOf('function'),
    )
    realtime.connect.mockClear()
    const report = (phase: string) =>
      act(() =>
        transport.options?.onState?.({
          phase,
          reconnectAttempt: 0,
          recovery: 'failed',
        }),
      )

    report('authentication-expired')
    expect(realtime.connect).toHaveBeenCalledOnce()
    // A fresh credential refused again must not spin.
    report('authentication-expired')
    expect(realtime.connect).toHaveBeenCalledOnce()
    report('ready')
    report('authentication-expired')
    expect(realtime.connect).toHaveBeenCalledTimes(2)
  })
})
