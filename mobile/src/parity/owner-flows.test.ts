import {
  create,
  type AxiosAdapter,
  type InternalAxiosRequestConfig,
} from 'axios'
import { createCommerceApi, paymentLink } from '@/commerce/commerce-api'
import {
  createCredentialApi,
  validateCredentialFile,
} from '@/specialist/credential-api'
import { createVoiceApi } from '@/voice/voice-api'
import { createSupportPlanActionApi } from '@/support-plan/support-plan-action-api'
import { actionOccurrenceSchema } from '@/support-plan/support-plan-action-contract'
import { nativeOccurrence } from '@/support-plan/native-plan-test-fixtures'
import { decode } from './contracts'

const id = '10000000-0000-4000-8000-000000000001'
const other = '20000000-0000-4000-8000-000000000002'
const instant = '2026-11-29T12:00:00Z'
const payment = {
  paymentId: id,
  subscriptionId: id,
  planVersionId: id,
  planCode: 'PLUS',
  planVersion: 'v1',
  purpose: 'PURCHASE',
  provider: 'FAKE',
  status: 'PENDING',
  amountVnd: 100000,
  currency: 'VND',
  expiresAt: instant,
  createdAt: instant,
  paidAt: null,
  failedAt: null,
}
function transport(value: unknown) {
  const requests: InternalAxiosRequestConfig[] = []
  const adapter: AxiosAdapter = async (config) => {
    requests.push(config)
    return { data: value, status: 200, statusText: 'OK', headers: {}, config }
  }
  return { requests, client: create({ adapter }) }
}
describe('native owner boundaries', () => {
  it('accepts the fractional-second durations Java emits for screening progress', () => {
    const point = (assessmentId: string, totalScore: number) => ({
      assessmentId,
      questionnaireVersion: 'phq9-vi-vn-capstone-v2',
      submittedAt: '2026-12-02T06:12:00.110750Z',
      totalScore,
      screeningLevel: 'MILD',
    })
    const progress = {
      instrument: 'PHQ9',
      scoringVersion: 'phq9-standard-bands-v1',
      previous: point('f07283fd-329a-40a0-8abc-896a184a90bb', 9),
      current: point('95d254c4-cbea-4c25-96e1-b25d3df3a5d2', 5),
      rawDelta: -4,
      scoreDirection: 'DECREASED',
      bandTransition: { previous: 'MILD', current: 'MILD' },
      elapsedDuration: 'PT541H26M7.519556S',
    }
    expect(() => decode('assessmentProgress', progress)).not.toThrow()
    expect(() =>
      decode('assessmentProgress', { ...progress, elapsedDuration: 'PT1.S' }),
    ).toThrow('INVALID_OWNER_RESPONSE')
  })

  it('rejects invalid and additional payment fields instead of asserting a DTO', () => {
    expect(decode('payment', payment).status).toBe('PENDING')
    expect(() => decode('payment', { ...payment, amountVnd: -1 })).toThrow()
    expect(() => decode('payment', { ...payment, success: true })).toThrow()
  })
  it('preserves the checkout intent across an exact retry and checks the selected plan', async () => {
    const { requests, client } = transport(payment),
      api = createCommerceApi(client)
    await api.checkout(id, 'checkout-same-intent')
    await api.checkout(id, 'checkout-same-intent')
    expect(requests.map((x) => x.headers.get('Idempotency-Key'))).toEqual([
      'checkout-same-intent',
      'checkout-same-intent',
    ])
    expect(JSON.parse(requests[0]!.data)).toEqual({ planVersionId: id })
    await expect(api.checkout(other, 'checkout-same-intent')).rejects.toThrow(
      'PAYMENT_MISMATCH',
    )
  })
  it('rejects a mismatched payment read and invalid resource identity before transport', async () => {
    const { client, requests } = transport(payment),
      api = createCommerceApi(client)
    await expect(api.payment(other)).rejects.toThrow('PAYMENT_MISMATCH')
    await expect(api.payment('../another-account')).rejects.toThrow()
    expect(requests).toHaveLength(1)
  })
  it.each([
    ['https://pay.payos.vn/web/123', 'PAYOS', true],
    ['https://pay.payos.vn.evil.test/123', 'PAYOS', false],
    ['https://user:password@pay.payos.vn/123', 'PAYOS', false],
    ['javascript:alert(1)', 'MOMO', false],
    ['http://payment.momo.vn/123', 'MOMO', false],
    ['https://pay.payos.vn/123', 'FAKE', false],
  ] as const)('validates provider navigation %s', (url, provider, allowed) =>
    expect(Boolean(paymentLink(url, provider))).toBe(allowed),
  )
  it('validates destination fields before sending financial data', async () => {
    const { client, requests } = transport({}),
      api = createCommerceApi(client)
    await expect(
      api.saveDestination({
        destinationType: 'BANK_ACCOUNT',
        accountReference: '123',
        accountHolderName: 'Test',
      }),
    ).rejects.toThrow('INVALID_COMMAND')
    expect(requests).toHaveLength(0)
  })
  it('bounds credential files to supported cached originals', () => {
    const file = {
      uri: 'file:///cache/credential.pdf',
      name: 'credential.pdf',
      mimeType: 'application/pdf',
      size: 1024,
    }
    expect(validateCredentialFile(file)).toEqual(file)
    for (const patch of [
      { size: 10485761 },
      { size: 0 },
      { mimeType: 'text/html' },
      { uri: 'https://external.test/file.pdf' },
    ])
      expect(() => validateCredentialFile({ ...file, ...patch })).toThrow()
  })
  it('checks document ownership and optimistic version for badge changes', async () => {
    const document = {
      id,
      specialistAccountId: id,
      title: 'Degree',
      issuer: 'University',
      issueYear: 2020,
      credentialType: 'DEGREE',
      fileName: 'degree.pdf',
      mediaType: 'application/pdf',
      fileBytes: 1024,
      verificationStatus: 'VERIFIED',
      badgeVisible: true,
      reviewedAt: instant,
      createdAt: instant,
      version: 7,
    }
    const { client, requests } = transport(document),
      api = createCredentialApi(client, id)
    await api.badge(decode('credential', document), true)
    expect(requests[0]!.headers.get('If-Match')).toBe('"7"')
    await expect(
      createCredentialApi(client, other).badge(
        decode('credential', document),
        true,
      ),
    ).rejects.toThrow('CREDENTIAL_OWNER_MISMATCH')
  })
  it('does not open a non-HTTPS original document link', async () => {
    const { client } = transport({ url: 'http://external.test/document.pdf' })
    await expect(createCredentialApi(client, id).file(id)).rejects.toThrow()
  })
  it('rejects voice admission for another room or expired credentials', async () => {
    const future = new Date(Date.now() + 600000).toISOString()
    const connection = {
      voiceSessionId: id,
      transport: 'LIVEKIT_CLOUD',
      serverUrl: 'wss://voice.test',
      participantToken: 'ephemeral-token-only-in-memory',
      tokenExpiresAt: future,
      hardStopAt: future,
      audioOnly: true,
      roomName: `ai-voice-${id}`,
      agentIdentity: `va-${other}`,
    }
    await expect(
      createVoiceApi(transport(connection).client).connection(
        id,
        'connect-same-intent',
      ),
    ).resolves.toMatchObject({ voiceSessionId: id })
    for (const patch of [
      { roomName: `ai-voice-${other}` },
      { tokenExpiresAt: instant },
      { hardStopAt: instant },
      { audioOnly: false },
    ])
      await expect(
        createVoiceApi(
          transport({ ...connection, ...patch }).client,
        ).connection(id, 'connect-same-intent'),
      ).rejects.toThrow()
  })
  it('preserves explicit voice consent and start idempotency without logging or persistence', async () => {
    const { client, requests } = transport({
      voiceSessionId: id,
      policyVersion: 'companion-voice-policy-v1',
      state: 'AUTHORIZED',
      createdAt: instant,
      chargedSeconds: 0,
      deliveredSession: false,
    })
    const api = createVoiceApi(client)
    await api.start('same-voice-intent', {})
    await api.start('same-voice-intent', {})
    expect(requests.map((x) => x.headers.get('Idempotency-Key'))).toEqual([
      'same-voice-intent',
      'same-voice-intent',
    ])
    await expect(api.session(other)).rejects.toThrow('VOICE_SESSION_MISMATCH')
    await expect(
      api.saveConsent(
        { consentVersion: 'old-version', granted: true } as never,
        'invalid-consent-version',
      ),
    ).rejects.toThrow('INVALID_COMMAND')
  })
  it('keeps engagement on its authoritative occurrence, version and outcome', async () => {
    const occurrence = nativeOccurrence({
      state: 'SKIPPED',
      displayState: 'SKIPPED',
    })
    const { client, requests } = transport({
      ...occurrence,
      version: occurrence.version + 1,
      barrierCode: 'LOW_ENERGY',
    })
    const api = createSupportPlanActionApi(client)
    const body = {
      state: 'SKIPPED',
      hidden: false,
      helpfulness: null,
      barrierCode: 'LOW_ENERGY',
      reflection: null,
      summaryReuseApproved: false,
    } as const
    await api.replaceOccurrenceEngagement!(occurrence, body)
    expect(requests[0]!.headers.get('If-Match')).toBe(`"${occurrence.version}"`)
    await expect(
      api.replaceOccurrenceEngagement!(occurrence, {
        ...body,
        state: 'COMPLETED',
      }),
    ).rejects.toThrow('INVALID_ENGAGEMENT_STATE')
    expect(requests).toHaveLength(1)
  })
  it('accepts owner-verified Content completion and rejects the wrong owner/revision', () => {
    const row = nativeOccurrence({
      actionType: 'RESOURCE',
      state: 'COMPLETED',
      displayState: 'COMPLETED',
      outcomeRecordedAt: instant,
      completionEvidence: {
        kind: 'RESOURCE_COMPLETION',
        ownerDomain: 'CONTENT',
        factId: id,
        factRevision: '1',
        occurredAt: instant,
        verifiedAt: instant,
      },
    })
    expect(actionOccurrenceSchema.safeParse(row).success).toBe(true)
    expect(
      actionOccurrenceSchema.safeParse({
        ...row,
        completionEvidence: { ...row.completionEvidence, ownerDomain: 'CARE' },
      }).success,
    ).toBe(false)
    expect(
      actionOccurrenceSchema.safeParse({
        ...row,
        completionEvidence: { ...row.completionEvidence, factRevision: 'abc' },
      }).success,
    ).toBe(false)
  })
})
