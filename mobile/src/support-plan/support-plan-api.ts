import type { AxiosInstance } from 'axios'
import { z } from 'zod'

import {
  appointmentListSchema,
  type AppointmentList,
} from '@/appointments/appointment-contract'

import {
  actionTypeSchema,
  canonicalSupportPlanSchema,
} from './support-plan-action-contract'

import {
  occurrenceListSchema,
  occurrenceSchema,
  planChangeRequestSchema,
  reassessmentSummaryReferenceSchema,
  replacementReviewSchema,
  supportPlanHistorySchema,
  supportPlanActionsSchema,
  supportPlanPersonalizationSchema,
  supportPlanPersonalizationRequestSchema,
  updateActionScheduleRequestSchema,
  supportPlanSchema,
  type OccurrenceEngagement,
  type PlanChangeRequest,
  type ReplacementReview,
  type SupportPlan,
  type SupportPlanHistory,
  type SupportPlanActions,
  type SupportPlanOccurrence,
  type SupportPlanOccurrenceList,
  type SupportPlanPersonalizationAuthority,
  type SupportPlanPersonalizationRequest,
  type UpdateActionScheduleRequest,
} from './support-plan-contract'

const preferenceRefreshActionSchema = z.strictObject({
  actionId: z.uuid().nullable(),
  actionType: actionTypeSchema,
  title: z.string(),
  focusId: z.uuid(),
})
const preferenceRefreshReviewSchema = z.strictObject({
  outcome: z.enum(['CHANGES_AVAILABLE', 'UNCHANGED']),
  effectiveFrom: z.iso.date(),
  timeZone: z.string().min(1),
  endedActions: z.array(preferenceRefreshActionSchema),
  addedActions: z.array(preferenceRefreshActionSchema),
  rescheduledActions: z.array(preferenceRefreshActionSchema),
  keptActions: z.array(preferenceRefreshActionSchema),
})
export type PreferenceRefreshReview = z.infer<
  typeof preferenceRefreshReviewSchema
>
type PreferenceRefreshInput = Readonly<{
  supportPlanId: string
  version: number
  revision: number
}>
const preferenceRefreshPath = (input: PreferenceRefreshInput) =>
  `/api/v2/support-plans/${encodeURIComponent(z.uuid().parse(input.supportPlanId))}/preference-refresh`

export interface SupportPlanApi {
  reviewPreferenceRefresh(
    input: PreferenceRefreshInput,
  ): Promise<PreferenceRefreshReview>
  applyPreferenceRefresh(
    input: PreferenceRefreshInput,
    idempotencyKey: string,
  ): Promise<void>
  getCurrent(): Promise<SupportPlan>
  getCurrentDraft(): Promise<SupportPlan>
  getHistory(): Promise<SupportPlanHistory>
  getActions(supportPlanId: string): Promise<SupportPlanActions>
  getCurrentDraftActions(): Promise<SupportPlanActions>
  replaceSchedule(
    plan: SupportPlan,
    actionId: string,
    request: UpdateActionScheduleRequest,
    idempotencyKey: string,
  ): Promise<SupportPlanActions>
  getAppointments(originatingPlanActionId: string): Promise<AppointmentList>
  getPersonalization(): Promise<SupportPlanPersonalizationAuthority>
  replacePersonalization(
    request: SupportPlanPersonalizationRequest,
    etag: string,
  ): Promise<SupportPlanPersonalizationAuthority>
  replaceChoices(
    plan: SupportPlan,
    slotSelections: readonly {
      slotId: string
      resourceId: string
      contentVersion: string
    }[],
  ): Promise<SupportPlan>
  activate(plan: SupportPlan, idempotencyKey: string): Promise<SupportPlan>
  changeStatus(
    plan: SupportPlan,
    status: 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'DISCARDED',
  ): Promise<SupportPlan>
  getOccurrences(
    from: string,
    through: string,
  ): Promise<SupportPlanOccurrenceList>
  replaceOccurrenceEngagement(
    occurrence: SupportPlanOccurrence,
    engagement: OccurrenceEngagement,
  ): Promise<SupportPlanOccurrence>
  getPlanChangeRequest(proposalId: string): Promise<PlanChangeRequest>
  reviewPlanChangeRequest(
    proposalId: string,
    idempotencyKey: string,
  ): Promise<PlanChangeRequest>
  decidePlanChangeRequest(
    request: PlanChangeRequest,
    decision: 'ACCEPT' | 'REJECT',
    idempotencyKey: string,
  ): Promise<PlanChangeRequest>
  reviewReplacement(
    current: SupportPlan,
    draft: SupportPlan,
  ): Promise<ReplacementReview>
  replaceCurrent(
    current: SupportPlan,
    draft: SupportPlan,
    review: ReplacementReview,
    idempotencyKey: string,
  ): Promise<SupportPlan>
}

export function createSupportPlanApi(client: AxiosInstance): SupportPlanApi {
  const personalizationAuthority = (
    value: unknown,
    etag: unknown,
  ): SupportPlanPersonalizationAuthority => {
    const parsed = supportPlanPersonalizationSchema.parse(value)
    return {
      value: parsed,
      etag:
        typeof etag === 'string' && /^"[0-9]+"$/.test(etag)
          ? etag
          : `"${parsed.revision}"`,
    }
  }

  return {
    async reviewPreferenceRefresh(input) {
      const response = await client.post(
        `${preferenceRefreshPath(input)}-review`,
        { personalizationRevision: input.revision },
        { headers: { 'If-Match': `"${input.version}"` } },
      )
      return preferenceRefreshReviewSchema.parse(response.data)
    },
    async applyPreferenceRefresh(input, idempotencyKey) {
      const response = await client.post(
        preferenceRefreshPath(input),
        { personalizationRevision: input.revision },
        {
          headers: {
            'If-Match': `"${input.version}"`,
            'Idempotency-Key': idempotencyKey,
          },
        },
      )
      const plan = canonicalSupportPlanSchema.parse(response.data)
      if (
        plan.supportPlanId !== input.supportPlanId ||
        plan.version <= input.version
      ) {
        throw new Error(
          'SupportPlan preference refresh response identity mismatch.',
        )
      }
    },
    async getCurrent() {
      const response = await client.get('/api/v1/support-plans/current')
      return supportPlanSchema.parse(response.data)
    },
    async getCurrentDraft() {
      const response = await client.get('/api/v1/support-plans/current-draft')
      return supportPlanSchema.parse(response.data)
    },
    async getHistory() {
      const response = await client.get('/api/v1/support-plans/history', {
        params: { limit: 10 },
      })
      return supportPlanHistorySchema.parse(response.data)
    },
    async getActions(supportPlanId) {
      const response = await client.get(
        `/api/v2/support-plans/${encodeURIComponent(supportPlanId)}`,
      )
      const value = supportPlanActionsSchema.parse(response.data)
      if (value.supportPlanId !== supportPlanId) {
        throw new Error('SupportPlan action projection identity mismatch.')
      }
      return value
    },
    async getCurrentDraftActions() {
      const response = await client.get('/api/v2/support-plans/current-draft')
      return supportPlanActionsSchema.parse(response.data)
    },
    async replaceSchedule(plan, actionId, request, idempotencyKey) {
      const body = updateActionScheduleRequestSchema.parse(request)
      const response = await client.put(
        `/api/v2/support-plans/${encodeURIComponent(plan.supportPlanId)}/actions/${encodeURIComponent(actionId)}/schedule`,
        body,
        {
          headers: {
            'If-Match': `"${plan.version}"`,
            'Idempotency-Key': idempotencyKey,
          },
        },
      )
      const value = supportPlanActionsSchema.parse(response.data)
      if (value.supportPlanId !== plan.supportPlanId) {
        throw new Error('SupportPlan schedule response identity mismatch.')
      }
      return value
    },
    async getAppointments(originatingPlanActionId) {
      const response = await client.get('/api/v1/appointments', {
        params: {
          originatingPlanActionId: z.uuid().parse(originatingPlanActionId),
        },
      })
      return appointmentListSchema.parse(response.data)
    },
    async getPersonalization() {
      const response = await client.get('/api/v2/support-plan-personalization')
      return personalizationAuthority(response.data, response.headers.etag)
    },
    async replacePersonalization(request, etag) {
      const body = supportPlanPersonalizationRequestSchema.parse(request)
      const response = await client.put(
        '/api/v2/support-plan-personalization',
        body,
        { headers: { 'If-Match': etag } },
      )
      return personalizationAuthority(response.data, response.headers.etag)
    },
    async replaceChoices(plan, slotSelections) {
      const response = await client.put(
        `/api/v1/support-plans/${encodeURIComponent(plan.supportPlanId)}/choices`,
        { slotSelections },
        { headers: { 'If-Match': `"${plan.version}"` } },
      )
      return supportPlanSchema.parse(response.data)
    },
    async activate(plan, idempotencyKey) {
      const response = await client.post(
        `/api/v1/support-plans/${encodeURIComponent(plan.supportPlanId)}/activate`,
        undefined,
        {
          headers: {
            'If-Match': `"${plan.version}"`,
            'Idempotency-Key': idempotencyKey,
          },
        },
      )
      return supportPlanSchema.parse(response.data)
    },
    async changeStatus(plan, status) {
      const response = await client.put(
        `/api/v1/support-plans/${encodeURIComponent(plan.supportPlanId)}/status`,
        { status },
        { headers: { 'If-Match': `"${plan.version}"` } },
      )
      return supportPlanSchema.parse(response.data)
    },
    async getOccurrences(from, through) {
      const response = await client.get('/api/v1/support-plan-occurrences', {
        params: { from, through },
      })
      return occurrenceListSchema.parse(response.data)
    },
    async replaceOccurrenceEngagement(occurrence, engagement) {
      const response = await client.put(
        `/api/v1/support-plan-occurrences/${encodeURIComponent(occurrence.occurrenceId)}/engagement`,
        engagement,
        { headers: { 'If-Match': `"${occurrence.version}"` } },
      )
      return occurrenceSchema.parse(response.data)
    },
    async getPlanChangeRequest(proposalId) {
      const response = await client.get(
        `/api/v1/plan-change-requests/by-proposal/${encodeURIComponent(proposalId)}`,
      )
      return planChangeRequestSchema.parse(response.data)
    },
    async reviewPlanChangeRequest(proposalId, idempotencyKey) {
      const response = await client.post(
        '/api/v1/plan-change-requests',
        { proposalId },
        { headers: { 'Idempotency-Key': idempotencyKey } },
      )
      return planChangeRequestSchema.parse(response.data)
    },
    async decidePlanChangeRequest(request, decision, idempotencyKey) {
      const response = await client.put(
        `/api/v1/plan-change-requests/${encodeURIComponent(request.requestId)}/decision`,
        { decision },
        {
          headers: {
            'If-Match': `"${request.version}"`,
            'Idempotency-Key': idempotencyKey,
          },
        },
      )
      return planChangeRequestSchema.parse(response.data)
    },
    async reviewReplacement(current, draft) {
      const summaryResponse = await client.get(
        '/api/v1/reassessment-summaries/current',
      )
      const summary = reassessmentSummaryReferenceSchema.parse(
        summaryResponse.data,
      )
      const response = await client.post(
        `/api/v1/support-plans/${encodeURIComponent(draft.supportPlanId)}/replacement-review`,
        {
          currentSupportPlanId: current.supportPlanId,
          currentVersion: current.version,
          reassessmentSummaryId: summary.summaryId,
        },
        { headers: { 'If-Match': `"${draft.version}"` } },
      )
      return replacementReviewSchema.parse(response.data)
    },
    async replaceCurrent(current, draft, review, idempotencyKey) {
      const summary = reassessmentSummaryReferenceSchema.parse(
        review.reassessmentSummary,
      )
      const response = await client.post(
        `/api/v1/support-plans/${encodeURIComponent(draft.supportPlanId)}/replace`,
        {
          currentSupportPlanId: current.supportPlanId,
          currentVersion: current.version,
          reassessmentSummaryId: summary.summaryId,
        },
        {
          headers: {
            'If-Match': `"${draft.version}"`,
            'Idempotency-Key': idempotencyKey,
          },
        },
      )
      return supportPlanSchema.parse(response.data)
    },
  }
}
