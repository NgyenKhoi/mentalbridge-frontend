import { browserApiClient } from '@/lib/api/browser-client'

export type MessageReportState = 'OPEN' | 'RESOLVED'
export type MessageReportResolution = 'NO_ACTION' | 'MESSAGE_REMOVED'
export type MessageReportReason =
  | 'HARASSMENT'
  | 'PRIVACY_CONCERN'
  | 'SELF_HARM_OR_CRISIS_CONCERN'
  | 'SPAM'
  | 'SEXUAL_OR_VIOLENT_CONTENT'
  | 'OTHER'

// Mirrors MessageReportSummary/Detail in contracts/openapi/realtime-service-v1.yaml.
export type MessageReportSummary = Readonly<{
  reportId: string
  conversationId: string
  messageId: string
  reason: MessageReportReason
  state: MessageReportState
  resolution: MessageReportResolution | null
  createdAt: string
  updatedAt: string
}>

export type MessageReportDetail = MessageReportSummary &
  Readonly<{
    context: string | null
    message: Readonly<{
      messageId: string
      senderId: string
      content: string
      sentAt: string
      state: 'VISIBLE' | 'DELETED'
      deletedAt: string | null
    }> | null
  }>

const base = '/realtime/admin/appointment-chat/reports'

export const messageReportsBrowserClient = {
  async list(state: MessageReportState) {
    return (
      await browserApiClient.get<{
        items: MessageReportSummary[]
        count: number
      }>(base, { params: { state, limit: 50 } })
    ).data
  },
  async detail(reportId: string) {
    return (
      await browserApiClient.get<MessageReportDetail>(
        `${base}/${encodeURIComponent(reportId)}`,
      )
    ).data
  },
  async resolve(
    reportId: string,
    body: { resolution: MessageReportResolution; reason: string },
    idempotencyKey: string,
  ) {
    return (
      await browserApiClient.patch<{
        reportId: string
        state: 'RESOLVED'
        resolution: MessageReportResolution
        duplicate: boolean
      }>(`${base}/${encodeURIComponent(reportId)}`, body, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
    ).data
  },
}
