import { requestAchievementEvaluation } from '@/lib/api/achievement-evaluation'
import type {
  CompanionConversation,
  CompanionContextInput,
  CompanionSend,
  CompanionSendInput,
} from '@/lib/companion/companion-contract'
import {
  parseConversation,
  parseConversationList,
  parseSend,
} from '@/lib/companion/companion-validation'

export class CompanionBrowserError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'CompanionBrowserError'
  }
}

const read = async (response: Response) => {
  try {
    return (await response.json()) as unknown
  } catch {
    return null
  }
}

const problem = (value: unknown) =>
  typeof value === 'object' && value !== null
    ? (value as { code?: unknown; title?: unknown })
    : null

async function parsed<T>(
  response: Response,
  parser: (value: unknown) => T | null,
  // Code for a body that is not a problem document (send: the outcome is unknown).
  // A definite 4xx stays a failure; 409 (a request in progress) is still ambiguous.
  unreadableCode = 'COMPANION_UNAVAILABLE',
): Promise<T> {
  const value = await read(response)
  const result = response.ok ? parser(value) : null
  if (result) return result
  const issue = problem(value)
  const ambiguous =
    response.status < 400 || response.status >= 500 || response.status === 409
  throw new CompanionBrowserError(
    typeof issue?.title === 'string'
      ? issue.title
      : 'AI Companion tạm thời không khả dụng.',
    typeof issue?.code === 'string'
      ? issue.code
      : ambiguous
        ? unreadableCode
        : 'COMPANION_UNAVAILABLE',
    response.status || 503,
  )
}

export const companionBrowserClient = {
  async list() {
    return parsed(
      await fetch('/api/ai-companion/conversations', { cache: 'no-store' }),
      parseConversationList,
    )
  },
  async create(
    input: { opening?: 'FROM_JOURNAL' | 'FROM_RESULT' } = {},
  ): Promise<CompanionConversation> {
    return parsed(
      await fetch('/api/ai-companion/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input.opening ? { opening: input.opening } : {}),
      }),
      parseConversation,
    )
  },
  async get(id: string): Promise<CompanionConversation> {
    return parsed(
      await fetch(`/api/ai-companion/conversations/${id}`, {
        cache: 'no-store',
      }),
      parseConversation,
    )
  },
  async send(
    id: string,
    body: CompanionSendInput,
    key: string,
    signal?: AbortSignal,
  ): Promise<CompanionSend> {
    const sent = await parsed(
      await fetch(`/api/ai-companion/conversations/${id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': key,
        },
        body: JSON.stringify(body),
        signal,
      }),
      parseSend,
      'COMPANION_OUTCOME_UNKNOWN',
    )
    requestAchievementEvaluation()
    return sent
  },
  async updateContext(
    id: string,
    body: CompanionContextInput,
  ): Promise<CompanionConversation> {
    return parsed(
      await fetch(`/api/ai-companion/conversations/${id}/context`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      parseConversation,
    )
  },
  async remove(id: string) {
    const response = await fetch(`/api/ai-companion/conversations/${id}`, {
      method: 'DELETE',
    })
    if (response.status === 204) return
    const value = await read(response)
    const issue = problem(value)
    throw new CompanionBrowserError(
      typeof issue?.title === 'string'
        ? issue.title
        : 'Không thể xóa cuộc trò chuyện.',
      typeof issue?.code === 'string' ? issue.code : 'COMPANION_UNAVAILABLE',
      response.status || 503,
    )
  },
}
