import type { AxiosInstance } from 'axios'

import {
  AI_L2,
  decideAiLevel,
  readAiConsent,
  readAiNotice,
} from './mam-consent'

const client = (get: jest.Mock) => ({ get }) as unknown as AxiosInstance

describe('the AI consent levels', () => {
  const decision = (
    consentType: string,
    policyVersion: string,
    granted: boolean,
  ) => ({
    decisionId: '20000000-0000-4000-8000-000000000001',
    consentType,
    policyVersion,
    granted,
    decidedAt: '2026-11-01T00:00:00Z',
  })
  const answer = (decisions: unknown[]) =>
    jest.fn(async () => ({ data: { decisions } }))

  it('is granted only on the current policy version', async () => {
    await expect(
      readAiConsent(
        client(
          answer([
            decision(
              'AI_CONTEXT_PROCESSING',
              'ai-context-processing-capstone-v1',
              true,
            ),
          ]),
        ),
      ),
    ).resolves.toEqual({ l1: false, l2: true })
    await expect(
      readAiConsent(
        client(
          answer([
            decision('AI_CONTEXT_PROCESSING', 'older-version', true),
            decision(
              'AI_CONTEXT_PROCESSING',
              'ai-context-processing-capstone-v1',
              false,
            ),
          ]),
        ),
      ),
    ).resolves.toEqual({ l1: false, l2: false })
  })
  it('records one decision per level with its own idempotency key and reads the notice text', async () => {
    const post = jest.fn(async () => ({ data: {} }))
    const get = jest.fn(async () => ({
      data: { title: 'T', content: 'Nội dung' },
    }))
    const api = { get, post } as unknown as AxiosInstance
    await decideAiLevel(api, AI_L2, true, 'key-2')
    expect(post).toHaveBeenCalledWith(
      '/api/v1/consent-decisions',
      { ...AI_L2, granted: true },
      expect.objectContaining({ headers: { 'Idempotency-Key': 'key-2' } }),
    )
    await expect(readAiNotice(api, 'l2')).resolves.toEqual({
      title: 'T',
      content: 'Nội dung',
    })
    const broken = { get: jest.fn(async () => Promise.reject(new Error('x'))) }
    await expect(
      readAiNotice(broken as unknown as AxiosInstance, 'l1'),
    ).resolves.toBeNull()
  })
})
