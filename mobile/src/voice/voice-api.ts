import type { AxiosInstance } from 'axios'
import { z } from 'zod'
import {
  decode,
  validateCommand,
  type VoiceConsentCommand,
} from '@/parity/contracts'

export function createVoiceApi(client: AxiosInstance) {
  const path = (id: string) =>
    `/api/v1/ai-companion/voice-sessions/${z.uuid().parse(id)}`
  const headers = (key: string) => ({
    headers: { 'Idempotency-Key': key },
    timeout: 15000,
  })
  return {
    async eligibility() {
      const result = decode(
        'eligibility',
        (await client.get('/api/v1/ai-companion/voice-eligibility')).data,
      )
      if (
        result.eligible &&
        result.availableSessionSeconds >
          Math.min(result.maxSessionSeconds, result.quota.remainingSeconds)
      )
        throw new Error('INVALID_VOICE_QUOTA')
      return result
    },
    async disclosure() {
      return decode(
        'disclosure',
        (await client.get('/api/v1/ai-voice-processing-disclosure')).data,
      )
    },
    async consent() {
      return decode(
        'voiceConsent',
        (await client.get('/api/v1/consents/ai-voice-processing')).data,
      )
    },
    async saveConsent(body: VoiceConsentCommand, key: string) {
      validateCommand('care_VoiceConsentCommand', body)
      return decode(
        'voiceConsent',
        (
          await client.post(
            '/api/v1/consents/ai-voice-processing',
            body,
            headers(key),
          )
        ).data,
      )
    },
    async handoff(conversationId: string) {
      return decode(
        'handoff',
        (
          await client.post('/api/v1/ai-companion/voice-context-handoffs', {
            conversationId: z.uuid().parse(conversationId),
          })
        ).data,
      )
    },
    async start(key: string, body: { handoffToken?: string }) {
      return decode(
        'voiceSession',
        (
          await client.post(
            '/api/v1/ai-companion/voice-sessions',
            body,
            headers(key),
          )
        ).data,
      )
    },
    async session(id: string) {
      const result = decode('voiceSession', (await client.get(path(id))).data)
      if (result.voiceSessionId !== id)
        throw new Error('VOICE_SESSION_MISMATCH')
      return result
    },
    async connection(id: string, key: string) {
      const result = decode(
        'connection',
        (await client.post(path(id) + '/connection', {}, headers(key))).data,
      )
      if (
        result.voiceSessionId !== id ||
        result.roomName !== `ai-voice-${id}` ||
        Date.parse(result.tokenExpiresAt) <= Date.now() ||
        Date.parse(result.hardStopAt) <= Date.now()
      )
        throw new Error('VOICE_CONNECTION_MISMATCH')
      return result
    },
    async end(id: string, key: string) {
      const result = decode(
        'voiceSession',
        (await client.post(path(id) + '/end', {}, headers(key))).data,
      )
      if (result.voiceSessionId !== id)
        throw new Error('VOICE_SESSION_MISMATCH')
      return result
    },
  }
}
export type VoiceApi = ReturnType<typeof createVoiceApi>
export const voiceTerminal = (state: string) =>
  ['ENDED', 'FAILED', 'EXPIRED'].includes(state)
