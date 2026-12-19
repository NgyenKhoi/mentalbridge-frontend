import {
  create,
  type AxiosAdapter,
  type InternalAxiosRequestConfig,
} from 'axios'
import { createConversationSettingsApi } from './conversation-settings-api'
import { consentCollectionSchema } from '@/assessment/assessment-contract'

const id = '10000000-0000-4000-8000-000000000001'
const version = 'A'.repeat(43)
const instant = '2026-11-29T12:00:00Z'
function fixture(value: unknown) {
  const requests: InternalAxiosRequestConfig[] = []
  const adapter: AxiosAdapter = async (config) => {
    requests.push(config)
    return { data: value, status: 200, statusText: 'OK', headers: {}, config }
  }
  return { requests, api: createConversationSettingsApi(create({ adapter })) }
}
it('renames with a strong title token and exact idempotent intent', async () => {
  const { api, requests } = fixture({
    conversationId: id,
    title: 'Chuyện hôm nay',
    titleVersion: 'B'.repeat(43),
  })
  await api.rename(id, version, '  Chuyện hôm nay  ', 'rename-existing-intent')
  await api.rename(id, version, '  Chuyện hôm nay  ', 'rename-existing-intent')
  expect(requests[0]!.headers.get('If-Match')).toBe(`"${version}"`)
  expect(requests.map((item) => item.headers.get('Idempotency-Key'))).toEqual([
    'rename-existing-intent',
    'rename-existing-intent',
  ])
  expect(JSON.parse(requests[0]!.data)).toEqual({ title: 'Chuyện hôm nay' })
  await expect(
    api.rename(id, '*', 'New title', 'another-intent'),
  ).rejects.toThrow()
  await expect(
    api.rename(id, version, 'x'.repeat(81), 'another-intent'),
  ).rejects.toThrow('INVALID_COMMAND')
  expect(requests).toHaveLength(2)
})
it('checks the conversation response and keeps clearing sources available as a bounded replacement', async () => {
  const conversation = {
    conversationId: id,
    title: 'Private',
    context: {
      sources: { plan: false, diary: false, screening: false, resourceIds: [] },
      updatedAt: instant,
    },
    messages: [],
    createdAt: instant,
    updatedAt: instant,
    expiresAt: instant,
  }
  const { api, requests } = fixture(conversation)
  await api.context(id, conversation.context.sources)
  expect(JSON.parse(requests[0]!.data)).toEqual({
    sources: conversation.context.sources,
  })
  await expect(
    api.detail('20000000-0000-4000-8000-000000000002'),
  ).rejects.toThrow('CONVERSATION_MISMATCH')
})
it('stores an explicit L2 decision and reads all three supported consent levels without breaking assessment', async () => {
  const context = {
    decisionId: id,
    consentType: 'AI_CONTEXT_PROCESSING',
    policyVersion: 'ai-context-processing-capstone-v1',
    granted: true,
    decidedAt: instant,
  }
  const { api, requests } = fixture(context)
  await api.consent(true, 'explicit-context-consent')
  expect(JSON.parse(requests[0]!.data)).toEqual({
    consentType: context.consentType,
    policyVersion: context.policyVersion,
    granted: true,
  })
  expect(
    consentCollectionSchema.safeParse({
      decisions: [
        context,
        {
          ...context,
          consentType: 'AI_PROCESSING',
          policyVersion: 'ai-processing-capstone-v2',
        },
        {
          ...context,
          consentType: 'PRIVACY_POLICY',
          policyVersion: 'privacy-capstone-v3',
        },
      ],
    }).success,
  ).toBe(true)
  expect(
    consentCollectionSchema.safeParse({
      decisions: [{ ...context, consentType: 'ADMIN_APPROVAL' }],
    }).success,
  ).toBe(false)
})
