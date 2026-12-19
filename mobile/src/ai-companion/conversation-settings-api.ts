import type { AxiosInstance } from 'axios'
import { z } from 'zod'
import { decode, validateCommand, type Responses } from '@/parity/contracts'

export type ContextSources = Responses['conversation']['context']['sources']
export function createConversationSettingsApi(client: AxiosInstance) {
  const path = (id: string) =>
    '/api/v1/ai-companion/conversations/' + z.uuid().parse(id)
  const owned = (value: unknown, id: string) => {
    const result = decode('conversation', value)
    if (result.conversationId !== id) throw new Error('CONVERSATION_MISMATCH')
    return result
  }
  return {
    async detail(id: string) {
      return owned((await client.get(path(id))).data, id)
    },
    async rename(id: string, version: string, title: string, key: string) {
      const body = { title: title.trim() }
      validateCommand('journal_RenameAiConversationTitleRequest', body)
      const token = z
        .string()
        .regex(/^[A-Za-z0-9_-]{43}$/)
        .parse(version)
      const result = decode(
        'conversationTitle',
        (
          await client.put(path(id) + '/title', body, {
            headers: { 'If-Match': `"${token}"`, 'Idempotency-Key': key },
          })
        ).data,
      )
      if (result.conversationId !== id) throw new Error('CONVERSATION_MISMATCH')
      return result
    },
    async context(id: string, sources: ContextSources) {
      const body = { sources }
      validateCommand('journal_AiConversationContextInput', body)
      return owned((await client.put(path(id) + '/context', body)).data, id)
    },
    async disclosure() {
      return decode(
        'contextDisclosure',
        (
          await client.get(
            '/api/v1/ai-context-processing-disclosures/current',
            { params: { locale: 'vi-VN' } },
          )
        ).data,
      )
    },
    async consents() {
      return decode(
        'consentCollection',
        (await client.get('/api/v1/consents')).data,
      )
    },
    async consent(granted: boolean, key: string) {
      const body = {
        consentType: 'AI_CONTEXT_PROCESSING',
        policyVersion: 'ai-context-processing-capstone-v1',
        granted,
      }
      validateCommand('care_AiContextConsentDecisionRequest', body)
      const result = decode(
        'consentDecision',
        (
          await client.post('/api/v1/consent-decisions', body, {
            headers: { 'Idempotency-Key': key },
          })
        ).data,
      )
      if (
        result.consentType !== body.consentType ||
        result.policyVersion !== body.policyVersion ||
        result.granted !== granted
      )
        throw new Error('CONSENT_MISMATCH')
      return result
    },
  }
}
