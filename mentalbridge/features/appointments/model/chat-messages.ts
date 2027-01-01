import type { ChatMessage } from '../api/chat-browser-client'

export function mergeAppointmentChatMessages(
  current: readonly ChatMessage[],
  incoming: readonly ChatMessage[],
): ChatMessage[] {
  const byId = new Map(current.map((message) => [message.messageId, message]))
  for (const message of incoming) {
    const previous = byId.get(message.messageId)
    if (previous?.state === 'DELETED' && message.state !== 'DELETED') continue
    byId.set(message.messageId, message)
  }
  return [...byId.values()].sort(
    (left, right) => Date.parse(left.sentAt) - Date.parse(right.sentAt),
  )
}
