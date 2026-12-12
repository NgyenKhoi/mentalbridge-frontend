// Ported from the data half of mentalbridge/features/mam/MamGuideConsent.tsx; keep in sync.
// The two AI levels Mầm asks about (design §11, ADR 0050): L1 lets AI answer what the user writes, L2 lets Mầm read the
// journal. The server owns both (/api/v1/consents, /api/v1/consent-decisions); nothing is remembered on the device.
import type { AxiosInstance } from 'axios'
import { z } from 'zod'

import { decode } from '@/parity/contracts'

export const AI_L1 = {
  consentType: 'AI_PROCESSING',
  policyVersion: 'ai-processing-capstone-v2',
} as const
export const AI_L2 = {
  consentType: 'AI_CONTEXT_PROCESSING',
  policyVersion: 'ai-context-processing-capstone-v1',
} as const

export type AiLevel = typeof AI_L1 | typeof AI_L2
export type AiConsent = Readonly<{ l1: boolean; l2: boolean }>
export type AiNotice = Readonly<{ title: string; content: string }>

const noticeSchema = z.object({ title: z.string(), content: z.string().min(1) })
const DISCLOSURE_PATH = {
  l1: '/api/v1/ai-processing-disclosures/current',
  l2: '/api/v1/ai-context-processing-disclosures/current',
} as const

/** The effective levels from the current decisions: granted on the current policy version. */
export async function readAiConsent(client: AxiosInstance): Promise<AiConsent> {
  const collection = decode(
    'consentCollection',
    (await client.get('/api/v1/consents')).data,
  )
  const granted = (level: AiLevel) =>
    collection.decisions.some(
      (decision) =>
        decision.consentType === level.consentType &&
        decision.policyVersion === level.policyVersion &&
        decision.granted,
    )
  return { l1: granted(AI_L1), l2: granted(AI_L2) }
}

/** Records one decision for one level (one record per level); `granted: false` withdraws it. */
export async function decideAiLevel(
  client: AxiosInstance,
  level: AiLevel,
  granted: boolean,
  key: string,
) {
  await client.post(
    '/api/v1/consent-decisions',
    { ...level, granted },
    { headers: { 'Idempotency-Key': key }, timeout: 12_000 },
  )
}

/** The notice text the user reads before ticking; null when it cannot be read (the tick then stays locked). */
export async function readAiNotice(
  client: AxiosInstance,
  level: 'l1' | 'l2',
): Promise<AiNotice | null> {
  try {
    const response = await client.get(DISCLOSURE_PATH[level], {
      params: { locale: 'vi-VN' },
    })
    const notice = noticeSchema.safeParse(response.data)
    return notice.success ? notice.data : null
  } catch {
    return null
  }
}
