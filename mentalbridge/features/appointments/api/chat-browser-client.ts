import { browserApiClient } from '@/lib/api/browser-client'
import {
  parseAppointmentChatEligibility,
  type AppointmentChatEligibility,
} from '@/lib/consultation/consultation-validation'

export type ChatMessage = Readonly<{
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
}>

export async function chatEligibility(
  appointmentId: string,
  operation: 'subscribe' | 'send' | 'history' | 'check-in',
): Promise<AppointmentChatEligibility> {
  const backendOperation =
    operation === 'check-in' ? 'CHECK_IN' : operation.toUpperCase()
  const response = await browserApiClient.get(
    `/consultation/appointments/${encodeURIComponent(appointmentId)}/chat-eligibility`,
    { params: { operation: backendOperation } },
  )
  const parsed = parseAppointmentChatEligibility(response.data)
  if (!parsed) throw new Error('Chat eligibility response is invalid.')
  return parsed
}

export async function socketCredential() {
  const response = await browserApiClient.post<{
    accessToken: string
    expiresAt: string
    endpoint: string
  }>('/realtime/socket-credentials')
  return response.data
}

/** Newest first; `cursor` is the previous page's `nextCursor`. */
export async function chatHistory(conversationId: string, cursor?: string) {
  const response = await browserApiClient.get<{
    items: ChatMessage[]
    nextCursor: string | null
    hasMore: boolean
  }>(`/realtime/conversations/${encodeURIComponent(conversationId)}/messages`, {
    params: { limit: 100, ...(cursor ? { cursor } : {}) },
  })
  return response.data
}

export async function removeChatMessage(
  conversationId: string,
  messageId: string,
  idempotencyKey: string,
) {
  return (
    await browserApiClient.delete<{
      messageId: string
      state: 'DELETED'
      deletedAt: string
      duplicate: boolean
    }>(
      `/realtime/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`,
      { headers: { 'Idempotency-Key': idempotencyKey } },
    )
  ).data
}

export type ChatReportReason =
  | 'HARASSMENT'
  | 'PRIVACY_CONCERN'
  | 'SELF_HARM_OR_CRISIS_CONCERN'
  | 'SPAM'
  | 'SEXUAL_OR_VIOLENT_CONTENT'
  | 'OTHER'

export async function reportChatMessage(
  conversationId: string,
  messageId: string,
  idempotencyKey: string,
  reason: ChatReportReason,
  context?: string,
) {
  return (
    await browserApiClient.post<{
      reportId: string
      state: 'OPEN' | 'RESOLVED'
      duplicate: boolean
    }>(
      `/realtime/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/reports`,
      { reason, ...(context ? { context } : {}) },
      { headers: { 'Idempotency-Key': idempotencyKey } },
    )
  ).data
}
