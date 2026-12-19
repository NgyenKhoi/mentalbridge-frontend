// @vitest-environment node
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockServer } from '@/tests/mocks/server'
import {
  emotionActionId,
  emotionCompletionFixture,
  emotionOccurrenceId,
  emotionOccurrenceFixture,
  nativeSupportPlanFixture,
} from '@/features/support-plan/testing/native-support-plan-fixture'
import { preferenceRefreshReviewFixture } from '@/features/support-plan/testing/preference-refresh-fixture'
import { supportPlanActionClient } from './support-plan-action-client'

describe('Care native action transport', () => {
  afterEach(() => vi.unstubAllEnvs())
  it('binds the resource projection to the requested date and rejects private rationale', async () => {
    vi.stubEnv('CARE_API_BASE_URL', 'http://care.test')
    let reply: unknown = {
      planState: 'NONE',
      localDate: '2026-10-21',
      actions: [],
    }
    mockServer.use(
      http.get(
        'http://care.test/api/v2/support-plans/current/resource-actions',
        ({ request }) => {
          expect(new URL(request.url).searchParams.get('localDate')).toBe(
            '2026-10-21',
          )
          expect(request.headers.get('authorization')).toBe(
            'Bearer owner-token',
          )
          expect(request.headers.get('x-correlation-id')).toBe('correlation')
          return HttpResponse.json(reply as object)
        },
      ),
    )
    expect(
      await supportPlanActionClient.resourceActions(
        'owner-token',
        '2026-10-21',
        'correlation',
      ),
    ).toEqual(reply)
    reply = { planState: 'NONE', localDate: '2026-10-20', actions: [] }
    await expect(
      supportPlanActionClient.resourceActions(
        'owner-token',
        '2026-10-21',
        'correlation',
      ),
    ).rejects.toMatchObject({ status: 502, code: 'CARE_MALFORMED_RESPONSE' })
  })
  it('forwards the occurrence ETag without a fact body and binds Content completion to that occurrence', async () => {
    vi.stubEnv('CARE_API_BASE_URL', 'http://care.test')
    const completed = {
      ...emotionOccurrenceFixture(),
      actionType: 'RESOURCE',
      state: 'COMPLETED',
      displayState: 'COMPLETED',
      version: 2,
      completionEvidence: {
        kind: 'RESOURCE_COMPLETION',
        ownerDomain: 'CONTENT',
        factId: '30000000-0000-4000-8000-000000000670:2026-10-13',
        factRevision: '7',
        occurredAt: '2026-10-13T02:00:00Z',
        verifiedAt: '2026-10-13T02:01:00Z',
      },
      outcomeRecordedAt: '2026-10-13T02:01:00Z',
    }
    let response = completed
    mockServer.use(
      http.post(
        `http://care.test/api/v2/support-plan-occurrences/${emotionOccurrenceId}/resource/reconcile`,
        async ({ request }) => {
          expect(request.headers.get('if-match')).toBe('"1"')
          expect(request.headers.get('authorization')).toBe(
            'Bearer owner-token',
          )
          expect(request.headers.get('x-correlation-id')).toBe('correlation')
          expect(await request.text()).toBe('')
          return HttpResponse.json(response)
        },
      ),
    )
    expect(
      await supportPlanActionClient.reconcileResource(
        'owner-token',
        emotionOccurrenceId,
        1,
        'correlation',
      ),
    ).toEqual(completed)
    response = { ...completed, occurrenceId: emotionActionId }
    await expect(
      supportPlanActionClient.reconcileResource(
        'owner-token',
        emotionOccurrenceId,
        1,
        'correlation',
      ),
    ).rejects.toMatchObject({ status: 502, code: 'CARE_MALFORMED_RESPONSE' })
  })
  it('checks a Journal candidate through the exact bounded owner path and rejects a swapped response', async () => {
    vi.stubEnv('CARE_API_BASE_URL', 'http://care.test')
    const journalId = '50000000-0000-4000-8000-000000000642'
    const result = {
      schemaVersion: 'journal-entry-occurrence-reconciliation-v1',
      occurrenceId: emotionOccurrenceId,
      actionId: emotionActionId,
      journalId,
      localDate: '2026-10-14',
      sourceState: 'MISSING',
      occurrenceState: 'SCHEDULED',
      version: 0,
      completedAt: null,
      completionEvidence: null,
    }
    let response = result
    mockServer.use(
      http.post(
        `http://care.test/api/v2/support-plan-occurrences/${emotionOccurrenceId}/journal/reconcile`,
        async ({ request }) => {
          expect(request.headers.get('authorization')).toBe(
            'Bearer owner-token',
          )
          expect(request.headers.get('idempotency-key')).toBeNull()
          expect(await request.json()).toEqual({ journalId })
          return HttpResponse.json(response)
        },
      ),
    )
    expect(
      await supportPlanActionClient.reconcileJournal(
        'owner-token',
        emotionOccurrenceId,
        journalId,
        'correlation',
      ),
    ).toEqual(result)
    response = { ...result, journalId: emotionActionId }
    await expect(
      supportPlanActionClient.reconcileJournal(
        'owner-token',
        emotionOccurrenceId,
        journalId,
        'correlation',
      ),
    ).rejects.toMatchObject({ status: 502, code: 'CARE_MALFORMED_RESPONSE' })
  })
  it('does not transmit fact payload and accepts deleted source with retained completion', async () => {
    vi.stubEnv('CARE_API_BASE_URL', 'http://care.test')
    const result = {
      schemaVersion: 'emotion-check-in-occurrence-reconciliation-v1',
      occurrenceId: emotionOccurrenceId,
      actionId: emotionActionId,
      localDate: '2026-10-13',
      sourceState: 'DELETED',
      occurrenceState: 'COMPLETED',
      version: 1,
      completedAt: '2026-10-13T13:01:00Z',
      completionEvidence: emotionCompletionFixture(),
    }
    mockServer.use(
      http.post(
        `http://care.test/api/v2/support-plan-occurrences/${emotionOccurrenceId}/emotion-check-in/reconcile`,
        async ({ request }) => {
          expect(request.headers.get('authorization')).toBe(
            'Bearer owner-token',
          )
          expect(request.headers.get('if-match')).toBeNull()
          expect(request.headers.get('idempotency-key')).toBeNull()
          expect(await request.text()).toBe('')
          return HttpResponse.json(result)
        },
      ),
    )
    expect(
      await supportPlanActionClient.reconcile(
        'owner-token',
        emotionOccurrenceId,
        'correlation',
      ),
    ).toEqual(result)
  })
  it('rejects mismatched occurrence identity or false completion', async () => {
    vi.stubEnv('CARE_API_BASE_URL', 'http://care.test')
    mockServer.use(
      http.post(
        `http://care.test/api/v2/support-plan-occurrences/${emotionOccurrenceId}/emotion-check-in/reconcile`,
        () =>
          HttpResponse.json({
            schemaVersion: 'emotion-check-in-occurrence-reconciliation-v1',
            occurrenceId: '90000000-0000-4000-8000-000000000641',
            actionId: emotionActionId,
            localDate: '2026-10-13',
            sourceState: 'MISSING',
            occurrenceState: 'SCHEDULED',
            version: 0,
            completedAt: null,
            completionEvidence: null,
          }),
      ),
    )
    await expect(
      supportPlanActionClient.reconcile(
        'owner-token',
        emotionOccurrenceId,
        'correlation',
      ),
    ).rejects.toMatchObject({ status: 502, code: 'CARE_MALFORMED_RESPONSE' })
  })
  it('reviews and applies the saved preference revision on the v2 plan path with the plan ETag and a retry key', async () => {
    vi.stubEnv('CARE_API_BASE_URL', 'http://care.test')
    const review = preferenceRefreshReviewFixture()
    const plan = { ...nativeSupportPlanFixture(), version: 5 }
    const base = `http://care.test/api/v2/support-plans/${plan.supportPlanId}`
    mockServer.use(
      http.post(`${base}/preference-refresh-review`, async ({ request }) => {
        expect(request.headers.get('if-match')).toBe('"4"')
        expect(await request.json()).toEqual({ personalizationRevision: 3 })
        return HttpResponse.json(review)
      }),
      http.post(`${base}/preference-refresh`, async ({ request }) => {
        expect(request.headers.get('if-match')).toBe('"4"')
        expect(request.headers.get('idempotency-key')).toBe(
          'native-refresh-retry-01',
        )
        expect(await request.json()).toEqual({ personalizationRevision: 3 })
        return HttpResponse.json(plan)
      }),
    )
    const body = { personalizationRevision: 3 }
    expect(
      await supportPlanActionClient.preferenceRefreshReview(
        'owner-token',
        plan.supportPlanId,
        4,
        body,
        'correlation',
      ),
    ).toEqual(review)
    expect(
      await supportPlanActionClient.preferenceRefresh(
        'owner-token',
        plan.supportPlanId,
        4,
        body,
        'native-refresh-retry-01',
        'correlation',
      ),
    ).toEqual(plan)
    // A plan that is not the requested one is never passed on.
    mockServer.use(
      http.post(`${base}/preference-refresh`, () =>
        HttpResponse.json({ ...plan, supportPlanId: emotionActionId }),
      ),
    )
    await expect(
      supportPlanActionClient.preferenceRefresh(
        'owner-token',
        plan.supportPlanId,
        4,
        body,
        'native-refresh-retry-01',
        'correlation',
      ),
    ).rejects.toMatchObject({ status: 502, code: 'CARE_MALFORMED_RESPONSE' })
  })
  it('posts explicit native proposal with stable retry identity, not a v1 conversion', async () => {
    vi.stubEnv('CARE_API_BASE_URL', 'http://care.test')
    const plan = {
      ...nativeSupportPlanFixture(),
      status: 'DRAFT',
      activatedAt: null,
    }
    mockServer.use(
      http.post(
        'http://care.test/api/v2/support-plans',
        async ({ request }) => {
          expect(request.headers.get('idempotency-key')).toBe(
            'native-proposal-retry-01',
          )
          expect(await request.json()).toEqual({
            sourceSupportEvaluationId: emotionActionId,
          })
          return HttpResponse.json(plan, { status: 201 })
        },
      ),
    )
    expect(
      await supportPlanActionClient.propose(
        'owner-token',
        { sourceSupportEvaluationId: emotionActionId },
        'native-proposal-retry-01',
        'correlation',
      ),
    ).toEqual(plan)
  })
  it('passes a replayed proposal that is no longer a draft to the workspace', async () => {
    vi.stubEnv('CARE_API_BASE_URL', 'http://care.test')
    const discarded = {
      ...nativeSupportPlanFixture(),
      status: 'DISCARDED',
      activatedAt: null,
      discardedAt: '2026-10-17T02:00:00Z',
    }
    let reply: Record<string, unknown> = discarded
    mockServer.use(
      http.post('http://care.test/api/v2/support-plans', () =>
        HttpResponse.json(reply, { status: 200 }),
      ),
    )
    const propose = () =>
      supportPlanActionClient.propose(
        'owner-token',
        { sourceSupportEvaluationId: emotionActionId },
        'auto-proposal-replay',
        'correlation',
      )
    expect(await propose()).toEqual(discarded)
    reply = { ...discarded, representationMode: 'V2_RESOURCE_ADAPTER' }
    await expect(propose()).rejects.toMatchObject({
      status: 502,
      code: 'CARE_MALFORMED_RESPONSE',
    })
  })
})
