import type { AxiosInstance } from 'axios'
import { z } from 'zod'

import { ApiError } from '@/api/api-error'

// Hub-only reads. Web composes them in the BFF (`app/api/resources/journey`): Care plan actions, then Content journey.
const planActionSchema = z.looseObject({
  actionId: z.string().min(1),
  title: z.string().min(1),
  resource: z.looseObject({
    resourceId: z.uuid(),
    resourceVersion: z.string(),
  }),
  schedule: z
    .looseObject({
      recurrenceType: z.enum(['ONCE', 'DAILY', 'WEEKLY']),
      daysOfWeek: z.array(z.number().int()),
      effectiveFrom: z.iso.date(),
    })
    .nullable(),
  today: z
    .looseObject({
      occurrenceId: z.uuid(),
      displayState: z.enum([
        'SCHEDULED',
        'OVERDUE',
        'COMPLETED',
        'SKIPPED',
        'CANCELLED',
      ]),
    })
    .nullable(),
})

const planDomainSchema = z.enum(['DEPRESSIVE_SYMPTOMS', 'ANXIETY_SYMPTOMS'])

export const planResourceActionsSchema = z.looseObject({
  planState: z.enum(['ACTIVE', 'PAUSED', 'NONE']),
  supportPlanId: z.uuid().optional(),
  supportPlanVersion: z.number().int().optional(),
  timeZone: z.string().optional(),
  targetDomains: z.array(planDomainSchema).optional(),
  activatedAt: z.string().optional(),
  currentDay: z.number().int().optional(),
  localDate: z.iso.date(),
  actions: z.array(planActionSchema),
})

const journeySchema = z.looseObject({
  localDate: z.iso.date(),
  progress: z.looseObject({
    dailyCompleted: z.number().int().nonnegative(),
    practiceStreakDays: z.number().int().nonnegative(),
  }),
})

export type PlanResourceActions = z.infer<typeof planResourceActionsSchema>
export type PlanResourceAction = PlanResourceActions['actions'][number]
export type ResourceJourney = z.infer<typeof journeySchema>

export interface ResourceHubApi {
  getPlanActions(localDate: string): Promise<PlanResourceActions>
  /** 409 `ACTIVE_SUPPORT_PLAN_REQUIRED` without an ACTIVE plan; the screen only asks for an active one. */
  getJourney(
    localDate: string,
    timeZone: string,
    plan?: PlanResourceActions,
  ): Promise<ResourceJourney>
}

export function createResourceHubApi(client: AxiosInstance): ResourceHubApi {
  async function getPlanActions(localDate: string) {
    const response = await client.get(
      '/api/v2/support-plans/current/resource-actions',
      { params: { localDate } },
    )
    const plan = planResourceActionsSchema.parse(response.data)
    if (plan.localDate !== localDate)
      throw new Error('Plan resource actions answered another date')
    return plan
  }
  return {
    getPlanActions,
    async getJourney(localDate, timeZone, known) {
      const plan = known ?? (await getPlanActions(localDate))
      if (
        plan.planState !== 'ACTIVE' ||
        !plan.supportPlanId ||
        plan.supportPlanVersion === undefined ||
        !plan.activatedAt ||
        !plan.targetDomains
      )
        throw new ApiError({
          code: 'ACTIVE_SUPPORT_PLAN_REQUIRED',
          message: 'Activate a support plan before starting the daily journey.',
          status: 409,
        })
      const response = await client.put(
        `/api/v1/resource-journeys/${encodeURIComponent(localDate)}`,
        {
          timeZone,
          supportPlan: {
            supportPlanId: plan.supportPlanId,
            version: plan.supportPlanVersion,
            status: 'ACTIVE',
            activatedAt: plan.activatedAt,
            ...(plan.currentDay === undefined
              ? {}
              : { currentDay: plan.currentDay }),
            domains: plan.targetDomains,
            selectedResourceIds: [
              ...new Set(plan.actions.map((a) => a.resource.resourceId)),
            ].slice(0, 12),
          },
        },
      )
      const journey = journeySchema.parse(response.data)
      if (journey.localDate !== localDate)
        throw new Error('Resource journey answered another date')
      return journey
    },
  }
}
