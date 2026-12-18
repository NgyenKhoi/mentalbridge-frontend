import { z } from 'zod'

export const anonymousSessionClaimSchema = z
  .object({
    status: z.enum(['CLAIMED', 'PROFILE_REQUIRED']),
    profileExists: z.boolean(),
    assessments: z
      .array(z.object({ assessmentId: z.uuid() }).loose())
      .max(2),
    screeningEpisode: z
      .object({
        presentationEvaluationId: z.uuid().nullable().optional(),
        supportEvaluationId: z.uuid().nullable().optional(),
        phq9AssessmentId: z.uuid().nullable().optional(),
        gad7AssessmentId: z.uuid().nullable().optional(),
      })
      .loose()
      .nullable()
      .optional(),
  })
  .strict()

export type AnonymousSessionClaim = z.infer<
  typeof anonymousSessionClaimSchema
>
