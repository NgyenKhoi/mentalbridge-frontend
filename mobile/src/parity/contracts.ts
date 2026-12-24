import Ajv from 'ajv/dist/2020'
import addFormats from 'ajv-formats'
import type { components as Consultation } from '../../../mentalbridge/contracts/consultation.generated'
import type { components as Care } from '../../../mentalbridge/contracts/care.generated'
import type { components as Journal } from '../../../mentalbridge/contracts/journal.generated'
import type { components as Guide } from '../../../mentalbridge/contracts/care-support-guide.generated'
import schema from './contracts.generated.json'

type C = Consultation['schemas']
type A = Care['schemas']
type J = Journal['schemas']
export type Responses = {
  conversation: J['AiConversation']
  conversationTitle: J['AiConversationTitle']
  contextDisclosure: A['AiContextProcessingDisclosure']
  consentCollection: A['ConsentCollection']
  consentDecision: A['ConsentDecision']
  catalogue: C['ServicePlanCatalogue']
  subscription: C['OwnSubscription']
  cancellation: C['SubscriptionCancellation']
  payment: C['PlanPayment']
  payments: C['PlanPaymentHistory']
  earnings: C['SpecialistEarnings']
  destination: C['PayoutDestination']
  banks: C['PayoutBankList']
  credential: C['SpecialistCredentialDocument']
  credentialLink: C['CredentialDocumentLink']
  amendment: C['ProfileAmendment']
  amendmentDetail: C['ProfileAmendmentDetail']
  eligibility: J['VoiceEligibility']
  voiceSession: J['VoiceSession']
  connection: J['VoiceConnection']
  handoff: J['VoiceContextHandoff']
  disclosure: A['VoiceDisclosure']
  voiceConsent: A['VoiceConsent']
  assessmentHistory: A['AssessmentHistoryPage']
  assessmentProgress: A['AssessmentProgress']
  reassessmentHistory: A['ReassessmentSummaryHistoryPage']
  currentPlan: A['SupportPlanV3']
  guides: Guide['schemas']['SupportGuideHistory']
  guide: Guide['schemas']['SupportGuide']
}
export type SaveDestination = C['SavePayoutDestination']
export type VoiceConsentCommand = A['VoiceConsentCommand']
export type Engagement = A['ReplaceSupportPlanOccurrenceEngagementRequest']
const ajv = new Ajv({ strict: false, allErrors: false })
addFormats(ajv)
// ISO 8601 allows fractional seconds and Java's Duration emits them (PT541H26M7.519556S); ajv-formats rejects them.
ajv.addFormat(
  'duration',
  /^P(?!$)((\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+(\.\d+)?S)?)?|(\d+W)?)$/,
)
ajv.addFormat('int64', { type: 'number', validate: Number.isSafeInteger })
ajv.addFormat('int32', { type: 'number', validate: Number.isInteger })
ajv.addSchema(schema)
const names: Record<keyof Responses, string> = {
  conversation: 'journal_AiConversation',
  conversationTitle: 'journal_AiConversationTitle',
  contextDisclosure: 'care_AiContextProcessingDisclosure',
  consentCollection: 'care_ConsentCollection',
  consentDecision: 'care_ConsentDecision',
  assessmentHistory: 'care_AssessmentHistoryPage',
  assessmentProgress: 'care_AssessmentProgress',
  reassessmentHistory: 'care_ReassessmentSummaryHistoryPage',
  currentPlan: 'care_SupportPlanV3',
  guides: 'guide_SupportGuideHistory',
  guide: 'guide_SupportGuide',
  catalogue: 'consultation_ServicePlanCatalogue',
  subscription: 'consultation_OwnSubscription',
  cancellation: 'consultation_SubscriptionCancellation',
  payment: 'consultation_PlanPayment',
  payments: 'consultation_PlanPaymentHistory',
  earnings: 'consultation_SpecialistEarnings',
  destination: 'consultation_PayoutDestination',
  banks: 'consultation_PayoutBankList',
  credential: 'consultation_SpecialistCredentialDocument',
  credentialLink: 'consultation_CredentialDocumentLink',
  amendment: 'consultation_ProfileAmendment',
  amendmentDetail: 'consultation_ProfileAmendmentDetail',
  eligibility: 'journal_VoiceEligibility',
  voiceSession: 'journal_VoiceSession',
  connection: 'journal_VoiceConnection',
  handoff: 'journal_VoiceContextHandoff',
  disclosure: 'care_VoiceDisclosure',
  voiceConsent: 'care_VoiceConsent',
}
export function decode<K extends keyof Responses>(
  kind: K,
  value: unknown,
): Responses[K] {
  const validate = ajv.getSchema<Responses[K]>(
    `mentalbridge-mobile-parity#/$defs/${names[kind]}`,
  )
  if (!validate?.(value)) throw new Error('INVALID_OWNER_RESPONSE')
  return value as Responses[K]
}
export function validateCommand(
  name:
    | 'journal_AiConversationContextInput'
    | 'journal_RenameAiConversationTitleRequest'
    | 'care_AiContextConsentDecisionRequest'
    | 'consultation_SavePayoutDestination'
    | 'care_VoiceConsentCommand'
    | 'care_ReplaceSupportPlanOccurrenceEngagementRequest',
  value: unknown,
) {
  if (!ajv.getSchema(`mentalbridge-mobile-parity#/$defs/${name}`)?.(value))
    throw new Error('INVALID_COMMAND')
}
