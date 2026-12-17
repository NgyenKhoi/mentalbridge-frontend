import type {
  CompanionContextKind,
  CompanionContextInput,
  CompanionContextSources,
  CompanionConversation,
  CompanionConversationSummary,
  CompanionQuota,
  CompanionSend,
  CompanionSendInput,
  CompanionSuggestion,
} from './companion-contract'

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const rfc3339 =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const exact = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).every((key) => keys.includes(key))
// MB-810 title fields are optional so pre-title responses still parse.
const validTitle = (value: unknown) =>
  typeof value === 'string' && value.length >= 1 && value.length <= 80
const validTitleVersion = (value: unknown) =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value)
const dateTime = (value: unknown): value is string =>
  typeof value === 'string' &&
  rfc3339.test(value) &&
  !Number.isNaN(Date.parse(value))
const contextKinds = new Set<CompanionContextKind>([
  'JOURNAL',
  'SUPPORT_PLAN',
  'REASSESSMENT',
  'RESOURCE',
])

const parseContextSources = (
  value: unknown,
): CompanionContextSources | null => {
  if (
    !object(value) ||
    !exact(value, ['plan', 'diary', 'screening', 'resourceIds']) ||
    typeof value.plan !== 'boolean' ||
    typeof value.diary !== 'boolean' ||
    typeof value.screening !== 'boolean' ||
    !Array.isArray(value.resourceIds) ||
    value.resourceIds.length > 20 ||
    new Set(value.resourceIds).size !== value.resourceIds.length ||
    !value.resourceIds.every((id) => typeof id === 'string' && uuid.test(id))
  )
    return null
  return value as CompanionContextSources
}

const suggestionDestinations = new Set<CompanionSuggestion['destination']>([
  'RESOURCE',
  'RESOURCE_LIBRARY',
  'JOURNAL',
  'EMOTION_CHECK_IN',
  'SUPPORT_PLAN',
  'SPECIALIST_DISCOVERY',
])

// Absent or null means no button; RESOURCE alone carries an id and title.
const validSuggestion = (value: unknown): boolean => {
  if (value === undefined || value === null) return true
  if (
    !object(value) ||
    !exact(value, ['destination', 'resourceId', 'resourceTitle']) ||
    !suggestionDestinations.has(
      value.destination as CompanionSuggestion['destination'],
    )
  )
    return false
  return value.destination === 'RESOURCE'
    ? typeof value.resourceId === 'string' &&
        uuid.test(value.resourceId) &&
        typeof value.resourceTitle === 'string' &&
        value.resourceTitle.length >= 1 &&
        value.resourceTitle.length <= 200
    : value.resourceId === null && value.resourceTitle === null
}

const parseQuota = (value: unknown): CompanionQuota | null => {
  if (
    !object(value) ||
    !exact(value, [
      'plan',
      'policyVersion',
      'remaining',
      'resetAt',
      'limitDisplayed',
    ]) ||
    !['FREE', 'PLUS', 'PREMIUM'].includes(String(value.plan)) ||
    !['companion-quota-v1', 'companion-quota-v2'].includes(
      String(value.policyVersion),
    ) ||
    !dateTime(value.resetAt) ||
    typeof value.limitDisplayed !== 'boolean' ||
    (value.remaining !== null &&
      (!Number.isInteger(value.remaining) || Number(value.remaining) < 0)) ||
    (value.plan === 'PREMIUM' &&
      (value.remaining !== null || value.limitDisplayed !== false)) ||
    (value.plan !== 'PREMIUM' &&
      (value.remaining === null || value.limitDisplayed !== true))
  )
    return null
  return value as CompanionQuota
}

export const parseConversation = (
  value: unknown,
): CompanionConversation | null => {
  if (
    !object(value) ||
    !exact(value, [
      'conversationId',
      'title',
      'titleVersion',
      'context',
      'messages',
      'createdAt',
      'updatedAt',
      'expiresAt',
    ]) ||
    typeof value.conversationId !== 'string' ||
    !uuid.test(value.conversationId) ||
    !validTitle(value.title) ||
    (value.titleVersion !== undefined &&
      !validTitleVersion(value.titleVersion)) ||
    !object(value.context) ||
    !exact(value.context, ['sources', 'updatedAt']) ||
    !parseContextSources(value.context.sources) ||
    !dateTime(value.context.updatedAt) ||
    !Array.isArray(value.messages) ||
    value.messages.length > 400 ||
    !dateTime(value.createdAt) ||
    !dateTime(value.updatedAt) ||
    !dateTime(value.expiresAt)
  )
    return null
  for (const message of value.messages) {
    if (
      !object(message) ||
      !exact(message, [
        'messageId',
        'role',
        'content',
        'createdAt',
        'contextKinds',
        'suggestion',
        'safetyReply',
        'channel',
      ]) ||
      (message.safetyReply !== undefined && message.safetyReply !== true) ||
      (message.channel !== undefined && message.channel !== 'VOICE') ||
      typeof message.messageId !== 'string' ||
      !uuid.test(message.messageId) ||
      !['USER', 'ASSISTANT'].includes(String(message.role)) ||
      typeof message.content !== 'string' ||
      message.content.length < 1 ||
      message.content.length > 2_000 ||
      !dateTime(message.createdAt) ||
      !Array.isArray(message.contextKinds) ||
      message.contextKinds.length > 4 ||
      !message.contextKinds.every(
        (kind) =>
          typeof kind === 'string' &&
          contextKinds.has(kind as CompanionContextKind),
      ) ||
      !validSuggestion(message.suggestion)
    )
      return null
  }
  return value as CompanionConversation
}

export const parseConversationList = (
  value: unknown,
): Readonly<{ items: CompanionConversationSummary[] }> | null => {
  if (
    !object(value) ||
    !exact(value, ['items']) ||
    !Array.isArray(value.items) ||
    value.items.length > 50
  )
    return null
  const items = value.items.map((item): CompanionConversationSummary | null => {
    if (
      !object(item) ||
      !exact(item, [
        'conversationId',
        'title',
        'titleVersion',
        'createdAt',
        'updatedAt',
        'expiresAt',
      ]) ||
      typeof item.conversationId !== 'string' ||
      !uuid.test(item.conversationId) ||
      !validTitle(item.title) ||
      (item.titleVersion !== undefined &&
        !validTitleVersion(item.titleVersion)) ||
      !dateTime(item.createdAt) ||
      !dateTime(item.updatedAt) ||
      !dateTime(item.expiresAt)
    )
      return null
    return item as CompanionConversationSummary
  })
  if (items.some((item) => item === null)) return null
  return { items: items as CompanionConversationSummary[] }
}

export const parseSend = (value: unknown): CompanionSend | null => {
  if (
    !object(value) ||
    !exact(value, [
      'conversationId',
      'title',
      'titleVersion',
      'userMessageId',
      'assistantMessageId',
      'assistant',
      'createdAt',
      'contextKinds',
      'quota',
      'suggestion',
      'safetyReply',
    ]) ||
    (value.safetyReply !== undefined && value.safetyReply !== true) ||
    typeof value.conversationId !== 'string' ||
    !uuid.test(value.conversationId) ||
    (value.title !== undefined && !validTitle(value.title)) ||
    (value.titleVersion !== undefined &&
      !validTitleVersion(value.titleVersion)) ||
    typeof value.userMessageId !== 'string' ||
    !uuid.test(value.userMessageId) ||
    typeof value.assistantMessageId !== 'string' ||
    !uuid.test(value.assistantMessageId) ||
    typeof value.assistant !== 'string' ||
    value.assistant.length < 1 ||
    value.assistant.length > 1500 ||
    !dateTime(value.createdAt) ||
    !Array.isArray(value.contextKinds) ||
    value.contextKinds.length > 4 ||
    !value.contextKinds.every(
      (kind) =>
        typeof kind === 'string' &&
        contextKinds.has(kind as CompanionContextKind),
    ) ||
    !parseQuota(value.quota) ||
    !validSuggestion(value.suggestion)
  )
    return null
  return value as CompanionSend
}

export const parseSendInput = (value: unknown): CompanionSendInput | null => {
  if (
    !object(value) ||
    !exact(value, ['message']) ||
    typeof value.message !== 'string' ||
    value.message.trim().length < 1 ||
    value.message.length > 2_000
  )
    return null
  return { message: value.message.trim() }
}

export const parseContextInput = (
  value: unknown,
): CompanionContextInput | null => {
  if (!object(value) || !exact(value, ['sources'])) return null
  const sources = parseContextSources(value.sources)
  return sources ? { sources } : null
}

export const isConversationId = (value: unknown): value is string =>
  typeof value === 'string' && uuid.test(value)

export const isIdempotencyKey = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 16 && value.length <= 128
