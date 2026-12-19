import type { ActivityDashboard as NativeActivityDashboard } from '@/analytics/activity-api'
import type { components } from '../../../mentalbridge/contracts/care.generated'
type Schemas = components['schemas']
export type ActivityDashboard = NativeActivityDashboard
export type ActivityDashboardDay = Schemas['ActivityDashboardDailyBucket']
export type AssessmentProgress = Schemas['AssessmentProgress']
export type AssessmentSummary = Schemas['AssessmentSummary']
export type Instrument = Schemas['Instrument']
export type ScreeningLevel = Schemas['ScreeningLevel']
export type ReassessmentSummary = Schemas['ReassessmentSummary']
export type ReassessmentCurrentExperience =
  Schemas['ReassessmentCurrentExperience']
export type SupportPlanV3 = Schemas['SupportPlanV3']
export type CompanionConversationSummary = {
  conversationId: string
  title: string
  createdAt: string
  updatedAt: string
}
