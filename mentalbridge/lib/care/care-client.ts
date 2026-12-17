import 'server-only'

import { ApiError } from '@/lib/api/api-error'
import { isProblemDetails } from '@/lib/api/problem-details'
import type {
  AnonymousAssessment,
  AnonymousSession,
  AnonymousSessionClaim,
  Assessment,
  AssessmentSubmissionRequest,
  Questionnaire,
  CareProfile,
  CareProfileUpdate,
  ConsentCollection,
  ConsentDecision,
  ConsentDecisionRequest,
  AiProcessingDisclosure,
  AiContextProcessingDisclosure,
  PrivacyDisclosure,
  AssessmentHistoryPage,
  AssessmentProgress,
  Instrument,
  SupportEvaluation,
  SupportEvaluationHistoryPage,
  SupportEvaluationRequest,
  SafetyDirectoryResponse,
  ReassessmentSelfReport,
  ReassessmentSelfReportCreateRequest,
  ReassessmentSelfReportReplaceRequest,
  ReassessmentContext,
  ReassessmentSummary,
  ReassessmentSummaryCreateRequest,
  ReassessmentSummaryHistoryPage,
  GuidedJourney,
  HomeNextStep,
  ScreeningEpisode,
  ScreeningEpisodeEvaluationOutcome,
  ScreeningEpisodeHistoryPage,
  ScreeningEpisodePurpose,
} from '@/features/assessment/api/care-contract'
import { readCareServerConfig } from '@/lib/config/server'
import type {
  SupportGuide,
  SupportGuideHistory,
} from '@/features/support-guide/api/support-guide-contract'
import type {
  ProposeSupportPlanDraftRequest,
  ReplaceSupportPlanChoicesRequest,
  SupportEvaluationV2,
  SupportEvaluationV2Request,
  SupportPlan,
  SupportPlanDraft,
  SupportPlanHistoryPage,
  SupportPlanOccurrence,
  SupportPlanOccurrenceList,
  ChangeSupportPlanOccurrenceStateRequest,
  ReplaceSupportPlanOccurrenceEngagementRequest,
  ChangeSupportPlanStatusRequest,
  ReplaceCurrentSupportPlanRequest,
  SupportPlanReplacementReview,
  SupportPlanV3,
  SupportPlanPersonalization,
  ReplaceSupportPlanPersonalizationRequest,
  PlanChangeRequest,
  CreatePlanChangeRequest,
  PlanChangeDecision,
  UpdateActionScheduleRequest,
} from '@/features/support-plan/api/support-plan-contract'
import {
  parseSupportGuide,
  parseSupportGuideHistory,
} from './support-guide-validation'
import { parseGuidedJourney } from './guided-journey-validation'
import { parseHomeNextStep } from './home-next-step-validation'
import {
  parseAnonymousCombinedScreeningMeaning,
  parseCombinedScreeningMeaning,
  parseScreeningEpisodeHistory,
  type AnonymousCombinedScreeningMeaning,
  type CombinedScreeningMeaning,
} from './combined-meaning-validation'

import {
  parseAnonymousAssessment,
  parseAnonymousSessionClaim,
  parseAnonymousSession,
  parseAssessment,
  parseQuestionnaire,
  parseProfile,
  parsePrivacyDisclosure,
  parseAiProcessingDisclosure,
  parseAiContextProcessingDisclosure,
  parseConsentCollection,
  parseAssessmentHistory,
  parseAssessmentProgress,
  parseSupportEvaluation,
  parseSupportEvaluationHistory,
  parseSafetyDirectory,
  parseReassessmentSelfReport,
  parseReassessmentContext,
  parseReassessmentSummary,
  parseReassessmentSummaryHistoryPage,
  parseScreeningEpisode,
  parseScreeningEpisodeEvaluationOutcome,
} from './care-validation'
import {
  parseSupportEvaluationV2,
  parseSupportPlan,
  parseSupportPlanDraft,
  parseSupportPlanHistoryPage,
  parseSupportPlanOccurrence,
  parseSupportPlanOccurrenceList,
  parseSupportPlanReplacementReview,
  parseSupportPlanV3,
  parseSupportPlanPersonalization,
} from './support-plan-validation'
import { parsePlanChangeRequest } from './plan-change-request-validation'
import type { ActivityDashboard } from '@/features/analytics/api/activity-dashboard-contract'
import type { AnalyticsRange } from '@/features/analytics/api/activity-dashboard-contract'
import { parseActivityDashboard } from '@/features/analytics/api/activity-dashboard-contract'
import type {
  ConsultationBrief,
  ConsultationBriefAiDraftJob,
  ConsultationBriefDraftRequest,
  SpecialistConsultationBrief,
  SpecialistClientContinuityList,
  ConsultationBriefScreeningContextList,
} from '@/features/appointments/api/consultation-brief-contract'
import {
  parseConsultationBrief,
  parseConsultationBriefAiDraftJob,
  parseSpecialistConsultationBrief,
  parseConsultationBriefScreeningContexts,
  parseSpecialistClientContinuityList,
} from './consultation-brief-validation'

type RequestOptions<T> = Readonly<{
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  path: string
  correlationId: string
  authorization?: string
  anonymousSessionToken?: string
  idempotencyKey?: string
  ifMatch?: number
  body?: unknown
  parseSuccess: (value: unknown) => T | null
}>

const MAX_CARE_RESPONSE_BYTES = 128 * 1_024

function upstreamUrl(baseUrl: string, path: string) {
  return new URL(path.replace(/^\//, ''), baseUrl)
}

async function readJson(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') ?? ''
  const contentLength = Number(response.headers.get('content-length'))

  if (!contentType.toLowerCase().includes('json')) {
    throw malformedResponse()
  }
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_CARE_RESPONSE_BYTES
  ) {
    throw malformedResponse()
  }

  try {
    const text = await response.text()
    if (new TextEncoder().encode(text).byteLength > MAX_CARE_RESPONSE_BYTES) {
      throw malformedResponse()
    }
    return JSON.parse(text) as unknown
  } catch (cause) {
    if (cause instanceof ApiError) throw cause
    throw malformedResponse(cause)
  }
}

function malformedResponse(cause?: unknown) {
  return new ApiError({
    message: 'Care returned an invalid response.',
    code: 'CARE_MALFORMED_RESPONSE',
    status: 502,
    cause,
  })
}

export async function careRequest<T>(options: RequestOptions<T>): Promise<T> {
  const config = readCareServerConfig()
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs)

  try {
    const response = await fetch(upstreamUrl(config.baseUrl, options.path), {
      method: options.method,
      cache: 'no-store',
      redirect: 'error',
      signal: controller.signal,
      headers: {
        Accept: 'application/json, application/problem+json',
        'X-Correlation-Id': options.correlationId,
        ...(options.body === undefined
          ? {}
          : { 'Content-Type': 'application/json' }),
        ...(options.authorization === undefined
          ? {}
          : { Authorization: `Bearer ${options.authorization}` }),
        ...(options.anonymousSessionToken === undefined
          ? {}
          : {
              'X-Anonymous-Session-Token': options.anonymousSessionToken,
            }),
        ...(options.idempotencyKey === undefined
          ? {}
          : { 'Idempotency-Key': options.idempotencyKey }),
        ...(options.ifMatch === undefined
          ? {}
          : { 'If-Match': `"${options.ifMatch}"` }),
      },
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
    })

    if (!response.ok) {
      const body = await readJson(response)
      if (isProblemDetails(body)) {
        throw new ApiError({
          message: body.title,
          code: body.code,
          status: response.status,
          correlationId: body.correlationId,
          problem: body,
        })
      }
      throw malformedResponse()
    }

    if (response.status === 204) return undefined as T

    const parsed = options.parseSuccess(await readJson(response))
    if (!parsed) throw malformedResponse()
    return parsed
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError({
        message: 'Care request timed out.',
        code: 'CARE_TIMEOUT',
        status: 504,
        cause: error,
      })
    }
    throw new ApiError({
      message: 'Care is unavailable.',
      code: 'CARE_UNAVAILABLE',
      status: 503,
      cause: error,
    })
  } finally {
    clearTimeout(timeout)
  }
}

export const careClient = {
  activityDashboard(
    accessToken: string,
    timezone: string,
    range: AnalyticsRange,
    correlationId: string,
  ): Promise<ActivityDashboard> {
    const query = new URLSearchParams({ timezone, range: String(range) })
    return careRequest({
      method: 'GET',
      path: `/api/v1/activity-dashboard?${query}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseActivityDashboard,
    })
  },

  consultationBriefScreeningContexts(
    authorization: string,
    correlationId: string,
  ): Promise<ConsultationBriefScreeningContextList> {
    return careRequest({
      method: 'GET',
      path: '/api/v1/consultation-briefs/screening-contexts',
      authorization,
      correlationId,
      parseSuccess: parseConsultationBriefScreeningContexts,
    })
  },

  consultationBrief(
    authorization: string,
    appointmentId: string,
    correlationId: string,
  ): Promise<ConsultationBrief> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/consultation-briefs/${encodeURIComponent(appointmentId)}`,
      authorization,
      correlationId,
      parseSuccess: parseConsultationBrief,
    })
  },

  createConsultationBriefAiDraftJob(
    authorization: string,
    appointmentId: string,
    version: number,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<ConsultationBriefAiDraftJob> {
    return careRequest({
      method: 'POST',
      path: `/api/v1/consultation-briefs/${encodeURIComponent(appointmentId)}/ai-draft-jobs`,
      authorization,
      correlationId,
      ifMatch: version,
      idempotencyKey,
      parseSuccess: parseConsultationBriefAiDraftJob,
    })
  },

  consultationBriefAiDraftJob(
    authorization: string,
    appointmentId: string,
    jobId: string,
    correlationId: string,
  ): Promise<ConsultationBriefAiDraftJob> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/consultation-briefs/${encodeURIComponent(appointmentId)}/ai-draft-jobs/${encodeURIComponent(jobId)}`,
      authorization,
      correlationId,
      parseSuccess: parseConsultationBriefAiDraftJob,
    })
  },

  saveConsultationBriefDraft(
    authorization: string,
    appointmentId: string,
    request: ConsultationBriefDraftRequest,
    version: number | undefined,
    correlationId: string,
  ): Promise<ConsultationBrief> {
    return careRequest({
      method: 'PUT',
      path: `/api/v1/consultation-briefs/${encodeURIComponent(appointmentId)}/draft`,
      authorization,
      correlationId,
      ifMatch: version,
      body: request,
      parseSuccess: parseConsultationBrief,
    })
  },

  consultationBriefAction(
    authorization: string,
    appointmentId: string,
    action: 'approve' | 'revoke',
    version: number,
    correlationId: string,
  ): Promise<ConsultationBrief> {
    return careRequest({
      method: 'POST',
      path: `/api/v1/consultation-briefs/${encodeURIComponent(appointmentId)}/${action}`,
      authorization,
      correlationId,
      ifMatch: version,
      parseSuccess: parseConsultationBrief,
    })
  },

  deleteConsultationBrief(
    authorization: string,
    appointmentId: string,
    version: number,
    correlationId: string,
  ): Promise<void> {
    return careRequest({
      method: 'DELETE',
      path: `/api/v1/consultation-briefs/${encodeURIComponent(appointmentId)}`,
      authorization,
      correlationId,
      ifMatch: version,
      parseSuccess: () => undefined,
    })
  },

  specialistConsultationBrief(
    authorization: string,
    appointmentId: string,
    correlationId: string,
  ): Promise<SpecialistConsultationBrief> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/specialist/consultation-briefs/${encodeURIComponent(appointmentId)}`,
      authorization,
      correlationId,
      parseSuccess: parseSpecialistConsultationBrief,
    })
  },

  specialistClientContinuity(
    authorization: string,
    correlationId: string,
  ): Promise<SpecialistClientContinuityList> {
    return careRequest({
      method: 'GET',
      path: '/api/v1/specialist/client-continuity',
      authorization,
      correlationId,
      parseSuccess: parseSpecialistClientContinuityList,
    })
  },

  lookupSafetyDirectory(
    request: {
      trigger: 'POSITIVE_ITEM_9' | 'HELP_NOW'
      provinceCode?: string
      districtCode?: string
      manualLocation?: string
      nearLocation?: { latitude: number; longitude: number }
    },
    correlationId: string,
  ): Promise<SafetyDirectoryResponse> {
    return careRequest({
      method: 'POST',
      path: '/api/v1/safety-directory-lookups',
      correlationId,
      body: request,
      parseSuccess: parseSafetyDirectory,
    })
  },

  currentPrivacyDisclosure(correlationId: string): Promise<PrivacyDisclosure> {
    return careRequest({
      method: 'GET',
      path: '/api/v1/privacy-disclosures/current?locale=vi-VN',
      correlationId,
      parseSuccess: parsePrivacyDisclosure,
    })
  },

  currentAiProcessingDisclosure(
    correlationId: string,
  ): Promise<AiProcessingDisclosure> {
    return careRequest({
      method: 'GET',
      path: '/api/v1/ai-processing-disclosures/current?locale=vi-VN',
      correlationId,
      parseSuccess: parseAiProcessingDisclosure,
    })
  },

  currentAiContextProcessingDisclosure(
    correlationId: string,
  ): Promise<AiContextProcessingDisclosure> {
    return careRequest({
      method: 'GET',
      path: '/api/v1/ai-context-processing-disclosures/current?locale=vi-VN',
      correlationId,
      parseSuccess: parseAiContextProcessingDisclosure,
    })
  },

  getProfile(accessToken: string, correlationId: string): Promise<CareProfile> {
    return careRequest({
      method: 'GET',
      path: '/api/v1/profile',
      correlationId,
      authorization: accessToken,
      parseSuccess: parseProfile,
    })
  },

  putProfile(
    accessToken: string,
    request: CareProfileUpdate,
    version: number | undefined,
    correlationId: string,
  ): Promise<CareProfile> {
    return careRequest({
      method: 'PUT',
      path: '/api/v1/profile',
      correlationId,
      authorization: accessToken,
      ifMatch: version,
      body: request,
      parseSuccess: parseProfile,
    })
  },

  getConsents(
    accessToken: string,
    correlationId: string,
  ): Promise<ConsentCollection> {
    return careRequest({
      method: 'GET',
      path: '/api/v1/consents',
      correlationId,
      authorization: accessToken,
      parseSuccess: parseConsentCollection,
    })
  },

  recordConsent(
    accessToken: string,
    request: ConsentDecisionRequest,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<ConsentDecision> {
    return careRequest({
      method: 'POST',
      path: '/api/v1/consent-decisions',
      correlationId,
      authorization: accessToken,
      idempotencyKey,
      body: request,
      parseSuccess: (value) => {
        const parsed = parseConsentCollection({ decisions: [value] })
        return parsed?.decisions[0] ?? null
      },
    })
  },

  history(
    accessToken: string,
    cursor: string | undefined,
    limit: number,
    correlationId: string,
  ): Promise<AssessmentHistoryPage> {
    const query = new URLSearchParams({ limit: String(limit) })
    if (cursor) query.set('cursor', cursor)
    return careRequest({
      method: 'GET',
      path: `/api/v1/assessments?${query}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseAssessmentHistory,
    })
  },
  currentQuestionnaire(
    instrument: Instrument,
    correlationId: string,
  ): Promise<Questionnaire> {
    const { questionnaireLocale } = readCareServerConfig()
    return careRequest({
      method: 'GET',
      path: `/api/v1/questionnaires/${instrument}/current?locale=${encodeURIComponent(questionnaireLocale)}`,
      correlationId,
      parseSuccess: parseQuestionnaire,
    })
  },

  questionnaireDefinition(
    definitionId: string,
    correlationId: string,
  ): Promise<Questionnaire> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/questionnaires/definitions/${encodeURIComponent(definitionId)}`,
      correlationId,
      parseSuccess: parseQuestionnaire,
    })
  },

  createAnonymousSession(correlationId: string): Promise<AnonymousSession> {
    return careRequest({
      method: 'POST',
      path: '/api/v1/anonymous-assessment-sessions',
      correlationId,
      parseSuccess: parseAnonymousSession,
    })
  },

  submitAnonymous(
    sessionId: string,
    sessionToken: string,
    request: AssessmentSubmissionRequest,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<AnonymousAssessment> {
    return careRequest({
      method: 'POST',
      path: `/api/v1/anonymous-assessment-sessions/${sessionId}/assessments`,
      correlationId,
      anonymousSessionToken: sessionToken,
      idempotencyKey,
      body: request,
      parseSuccess: parseAnonymousAssessment,
    })
  },

  getAnonymous(
    sessionId: string,
    sessionToken: string,
    assessmentId: string,
    correlationId: string,
  ): Promise<AnonymousAssessment> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/anonymous-assessment-sessions/${sessionId}/assessments/${assessmentId}`,
      correlationId,
      anonymousSessionToken: sessionToken,
      parseSuccess: parseAnonymousAssessment,
    })
  },

  getAnonymousCombinedMeaning(
    sessionId: string,
    sessionToken: string,
    assessmentIds: readonly [string, string],
    correlationId: string,
  ): Promise<AnonymousCombinedScreeningMeaning> {
    const query = new URLSearchParams({
      phq9AssessmentId: assessmentIds[0],
      gad7AssessmentId: assessmentIds[1],
    })
    return careRequest({
      method: 'GET',
      path: `/api/v1/anonymous-assessment-sessions/${sessionId}/combined-meaning?${query}`,
      correlationId,
      anonymousSessionToken: sessionToken,
      parseSuccess: (value) =>
        parseAnonymousCombinedScreeningMeaning(value, assessmentIds),
    })
  },

  claimAnonymousSession(
    accessToken: string,
    sessionId: string,
    sessionToken: string,
    correlationId: string,
  ): Promise<AnonymousSessionClaim> {
    return careRequest({
      method: 'POST',
      path: '/api/v1/screening-episodes/anonymous-session-claims',
      correlationId,
      authorization: accessToken,
      anonymousSessionToken: sessionToken,
      body: { sessionId },
      parseSuccess: parseAnonymousSessionClaim,
    })
  },

  submitAuthenticated(
    accessToken: string,
    request: AssessmentSubmissionRequest,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<Assessment> {
    return careRequest({
      method: 'POST',
      path: '/api/v1/assessments',
      correlationId,
      authorization: accessToken,
      idempotencyKey,
      body: request,
      parseSuccess: parseAssessment,
    })
  },

  startScreeningEpisode(
    accessToken: string,
    purpose: ScreeningEpisodePurpose,
    correlationId: string,
  ): Promise<ScreeningEpisode> {
    return careRequest({
      method: 'POST',
      path: '/api/v1/screening-episodes',
      correlationId,
      authorization: accessToken,
      body: { purpose },
      parseSuccess: parseScreeningEpisode,
    })
  },

  currentScreeningEpisode(
    accessToken: string,
    purpose: ScreeningEpisodePurpose,
    correlationId: string,
  ): Promise<ScreeningEpisode> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/screening-episodes/current?purpose=${purpose}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseScreeningEpisode,
    })
  },

  screeningEpisodeHistory(
    accessToken: string,
    cursor: string | undefined,
    limit: number,
    correlationId: string,
  ): Promise<ScreeningEpisodeHistoryPage> {
    const query = new URLSearchParams({ limit: String(limit) })
    if (cursor) query.set('cursor', cursor)
    return careRequest({
      method: 'GET',
      path: `/api/v1/screening-episodes/history?${query}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseScreeningEpisodeHistory,
    })
  },

  submitScreeningEpisodeAssessment(
    accessToken: string,
    episodeId: string,
    instrument: Instrument,
    request: AssessmentSubmissionRequest,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<Assessment> {
    return careRequest({
      method: 'POST',
      path: `/api/v1/screening-episodes/${encodeURIComponent(episodeId)}/assessments/${instrument}`,
      correlationId,
      authorization: accessToken,
      idempotencyKey,
      body: request,
      parseSuccess: parseAssessment,
    })
  },

  evaluateScreeningEpisode(
    accessToken: string,
    episodeId: string,
    correlationId: string,
  ): Promise<ScreeningEpisodeEvaluationOutcome> {
    return careRequest({
      method: 'POST',
      path: `/api/v1/screening-episodes/${encodeURIComponent(episodeId)}/support-evaluation`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseScreeningEpisodeEvaluationOutcome,
    })
  },

  getAuthenticated(
    accessToken: string,
    assessmentId: string,
    correlationId: string,
  ): Promise<Assessment> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/assessments/${assessmentId}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseAssessment,
    })
  },

  progress(
    accessToken: string,
    assessmentId: string,
    correlationId: string,
  ): Promise<AssessmentProgress> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/assessments/${assessmentId}/progress`,
      correlationId,
      authorization: accessToken,
      parseSuccess: (value) => parseAssessmentProgress(value, assessmentId),
    })
  },

  evaluateSupport(
    accessToken: string,
    request: SupportEvaluationRequest,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<SupportEvaluation> {
    return careRequest({
      method: 'POST',
      path: '/api/v1/support-evaluations',
      correlationId,
      authorization: accessToken,
      idempotencyKey,
      body: request,
      parseSuccess: (value) => parseSupportEvaluation(value, request),
    })
  },

  getSupportEvaluation(
    accessToken: string,
    supportEvaluationId: string,
    expected: SupportEvaluationRequest,
    correlationId: string,
  ): Promise<SupportEvaluation> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/support-evaluations/${supportEvaluationId}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: (value) => parseSupportEvaluation(value, expected),
    })
  },

  supportEvaluationHistory(
    accessToken: string,
    cursor: string | undefined,
    limit: number,
    correlationId: string,
  ): Promise<SupportEvaluationHistoryPage> {
    const query = new URLSearchParams({ limit: String(limit) })
    if (cursor) query.set('cursor', cursor)
    return careRequest({
      method: 'GET',
      path: `/api/v1/support-evaluations?${query}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseSupportEvaluationHistory,
    })
  },

  getCombinedScreeningMeaning(
    accessToken: string,
    supportEvaluationId: string,
    correlationId: string,
  ): Promise<CombinedScreeningMeaning> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/support-evaluations/${encodeURIComponent(supportEvaluationId)}/combined-meaning`,
      correlationId,
      authorization: accessToken,
      parseSuccess: (value) =>
        parseCombinedScreeningMeaning(value, supportEvaluationId),
    })
  },

  createReassessmentSelfReport(
    accessToken: string,
    request: ReassessmentSelfReportCreateRequest,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<ReassessmentSelfReport> {
    return careRequest({
      method: 'POST',
      path: '/api/v1/reassessment-self-reports',
      correlationId,
      authorization: accessToken,
      idempotencyKey,
      body: request,
      parseSuccess: parseReassessmentSelfReport,
    })
  },

  currentReassessmentSelfReport(
    accessToken: string,
    correlationId: string,
  ): Promise<ReassessmentSelfReport> {
    return careRequest({
      method: 'GET',
      path: '/api/v1/reassessment-self-reports/current',
      correlationId,
      authorization: accessToken,
      parseSuccess: parseReassessmentSelfReport,
    })
  },

  replaceReassessmentSelfReport(
    accessToken: string,
    selfReportId: string,
    version: number,
    request: ReassessmentSelfReportReplaceRequest,
    correlationId: string,
  ): Promise<ReassessmentSelfReport> {
    return careRequest({
      method: 'PUT',
      path: `/api/v1/reassessment-self-reports/${encodeURIComponent(selfReportId)}`,
      correlationId,
      authorization: accessToken,
      ifMatch: version,
      body: request,
      parseSuccess: parseReassessmentSelfReport,
    })
  },

  deleteReassessmentSelfReport(
    accessToken: string,
    selfReportId: string,
    version: number,
    correlationId: string,
  ): Promise<void> {
    return careRequest({
      method: 'DELETE',
      path: `/api/v1/reassessment-self-reports/${encodeURIComponent(selfReportId)}`,
      correlationId,
      authorization: accessToken,
      ifMatch: version,
      parseSuccess: () => undefined,
    })
  },

  reassessmentContext(
    accessToken: string,
    correlationId: string,
  ): Promise<ReassessmentContext> {
    return careRequest({
      method: 'GET',
      path: '/api/v1/reassessment-summaries/context',
      correlationId,
      authorization: accessToken,
      parseSuccess: parseReassessmentContext,
    })
  },

  composeReassessmentSummary(
    accessToken: string,
    request: ReassessmentSummaryCreateRequest,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<ReassessmentSummary> {
    return careRequest({
      method: 'POST',
      path: '/api/v1/reassessment-summaries',
      correlationId,
      authorization: accessToken,
      idempotencyKey,
      body: request,
      parseSuccess: parseReassessmentSummary,
    })
  },

  reassessmentSummaryHistory(
    accessToken: string,
    cursor: string | undefined,
    limit: number,
    correlationId: string,
  ): Promise<ReassessmentSummaryHistoryPage> {
    const query = new URLSearchParams({ limit: String(limit) })
    if (cursor) query.set('cursor', cursor)
    return careRequest({
      method: 'GET',
      path: `/api/v1/reassessment-summaries?${query}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseReassessmentSummaryHistoryPage,
    })
  },

  currentReassessmentSummary(
    accessToken: string,
    correlationId: string,
  ): Promise<ReassessmentSummary> {
    return careRequest({
      method: 'GET',
      path: '/api/v1/reassessment-summaries/current',
      correlationId,
      authorization: accessToken,
      parseSuccess: parseReassessmentSummary,
    })
  },

  currentGuidedJourney(
    accessToken: string,
    correlationId: string,
  ): Promise<GuidedJourney> {
    return careRequest({
      method: 'GET',
      path: '/api/v1/guided-journey/current',
      correlationId,
      authorization: accessToken,
      parseSuccess: parseGuidedJourney,
    })
  },

  homeNextStep(
    accessToken: string,
    timezone: string | undefined,
    correlationId: string,
  ): Promise<HomeNextStep> {
    const query = new URLSearchParams()
    if (timezone !== undefined) query.set('timezone', timezone)
    return careRequest({
      method: 'GET',
      path: `/api/v1/home-next-step${query.size ? `?${query}` : ''}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseHomeNextStep,
    })
  },

  ensureScreeningEpisodeSupportGuide(
    accessToken: string,
    episodeId: string,
    correlationId: string,
  ): Promise<SupportGuide> {
    return careRequest({
      method: 'POST',
      path: `/api/v1/screening-episodes/${encodeURIComponent(episodeId)}/support-guide`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseSupportGuide,
    })
  },

  supportGuideHistory(
    accessToken: string,
    cursor: string | undefined,
    limit: number,
    correlationId: string,
  ): Promise<SupportGuideHistory> {
    const query = new URLSearchParams({ limit: String(limit) })
    if (cursor) query.set('cursor', cursor)
    return careRequest({
      method: 'GET',
      path: `/api/v1/support-guides?${query}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseSupportGuideHistory,
    })
  },

  supportGuide(
    accessToken: string,
    supportGuideId: string,
    correlationId: string,
  ): Promise<SupportGuide> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/support-guides/${encodeURIComponent(supportGuideId)}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseSupportGuide,
    })
  },

  evaluateSupportV2(
    accessToken: string,
    request: SupportEvaluationV2Request,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<SupportEvaluationV2> {
    return careRequest({
      method: 'POST',
      path: '/api/v2/support-evaluations',
      correlationId,
      authorization: accessToken,
      idempotencyKey,
      body: request,
      parseSuccess: parseSupportEvaluationV2,
    })
  },

  proposeSupportPlanDraft(
    accessToken: string,
    request: ProposeSupportPlanDraftRequest,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<SupportPlanDraft> {
    return careRequest({
      method: 'POST',
      path: '/api/v1/support-plans',
      correlationId,
      authorization: accessToken,
      idempotencyKey,
      body: request,
      parseSuccess: parseSupportPlanDraft,
    })
  },

  createPlanChangeRequest(
    accessToken: string,
    request: CreatePlanChangeRequest,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<PlanChangeRequest> {
    return careRequest({
      method: 'POST',
      path: '/api/v1/plan-change-requests',
      correlationId,
      authorization: accessToken,
      idempotencyKey,
      body: request,
      parseSuccess: parsePlanChangeRequest,
    })
  },

  planChangeRequestByProposal(
    accessToken: string,
    proposalId: string,
    correlationId: string,
  ): Promise<PlanChangeRequest> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/plan-change-requests/by-proposal/${encodeURIComponent(proposalId)}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parsePlanChangeRequest,
    })
  },

  specialistPlanChangeRequestByProposal(
    accessToken: string,
    proposalId: string,
    correlationId: string,
  ): Promise<PlanChangeRequest> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/specialist/plan-change-requests/by-proposal/${encodeURIComponent(proposalId)}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parsePlanChangeRequest,
    })
  },

  decidePlanChangeRequest(
    accessToken: string,
    requestId: string,
    version: number,
    request: PlanChangeDecision,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<PlanChangeRequest> {
    return careRequest({
      method: 'PUT',
      path: `/api/v1/plan-change-requests/${encodeURIComponent(requestId)}/decision`,
      correlationId,
      authorization: accessToken,
      ifMatch: version,
      idempotencyKey,
      body: request,
      parseSuccess: parsePlanChangeRequest,
    })
  },

  currentSupportPlanDraft(
    accessToken: string,
    correlationId: string,
  ): Promise<SupportPlanDraft> {
    return careRequest({
      method: 'GET',
      path: '/api/v1/support-plans/current-draft',
      correlationId,
      authorization: accessToken,
      parseSuccess: parseSupportPlanDraft,
    })
  },

  supportPlanPersonalization(
    accessToken: string,
    correlationId: string,
  ): Promise<SupportPlanPersonalization> {
    return careRequest({
      method: 'GET',
      path: '/api/v2/support-plan-personalization',
      correlationId,
      authorization: accessToken,
      parseSuccess: parseSupportPlanPersonalization,
    })
  },

  replaceSupportPlanPersonalization(
    accessToken: string,
    request: ReplaceSupportPlanPersonalizationRequest,
    revision: number,
    correlationId: string,
  ): Promise<SupportPlanPersonalization> {
    return careRequest({
      method: 'PUT',
      path: '/api/v2/support-plan-personalization',
      correlationId,
      authorization: accessToken,
      ifMatch: revision,
      body: request,
      parseSuccess: parseSupportPlanPersonalization,
    })
  },

  supportPlan(
    accessToken: string,
    supportPlanId: string,
    correlationId: string,
  ): Promise<SupportPlan> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/support-plans/${encodeURIComponent(supportPlanId)}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseSupportPlan,
    })
  },

  supportPlanActions(
    accessToken: string,
    supportPlanId: string,
    correlationId: string,
  ): Promise<SupportPlanV3> {
    return careRequest({
      method: 'GET',
      path: `/api/v2/support-plans/${encodeURIComponent(supportPlanId)}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseSupportPlanV3,
    })
  },

  currentSupportPlanDraftActions(
    accessToken: string,
    correlationId: string,
  ): Promise<SupportPlanV3> {
    return careRequest({
      method: 'GET',
      path: '/api/v2/support-plans/current-draft',
      correlationId,
      authorization: accessToken,
      parseSuccess: parseSupportPlanV3,
    })
  },

  replaceSupportPlanActionSchedule(
    accessToken: string,
    supportPlanId: string,
    actionId: string,
    request: UpdateActionScheduleRequest,
    version: number,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<SupportPlanV3> {
    return careRequest({
      method: 'PUT',
      path: `/api/v2/support-plans/${encodeURIComponent(supportPlanId)}/actions/${encodeURIComponent(actionId)}/schedule`,
      correlationId,
      authorization: accessToken,
      ifMatch: version,
      idempotencyKey,
      body: request,
      parseSuccess: parseSupportPlanV3,
    })
  },

  supportPlanHistory(
    accessToken: string,
    limit: number,
    cursor: string | undefined,
    correlationId: string,
  ): Promise<SupportPlanHistoryPage> {
    const query = new URLSearchParams({ limit: String(limit) })
    if (cursor) query.set('cursor', cursor)
    return careRequest({
      method: 'GET',
      path: `/api/v1/support-plans/history?${query}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseSupportPlanHistoryPage,
    })
  },

  replaceSupportPlanChoices(
    accessToken: string,
    supportPlanId: string,
    request: ReplaceSupportPlanChoicesRequest,
    version: number,
    correlationId: string,
  ): Promise<SupportPlan> {
    return careRequest({
      method: 'PUT',
      path: `/api/v1/support-plans/${encodeURIComponent(supportPlanId)}/choices`,
      correlationId,
      authorization: accessToken,
      ifMatch: version,
      body: request,
      parseSuccess: parseSupportPlan,
    })
  },

  activateSupportPlan(
    accessToken: string,
    supportPlanId: string,
    version: number,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<SupportPlan> {
    return careRequest({
      method: 'POST',
      path: `/api/v1/support-plans/${encodeURIComponent(supportPlanId)}/activate`,
      correlationId,
      authorization: accessToken,
      ifMatch: version,
      idempotencyKey,
      parseSuccess: parseSupportPlan,
    })
  },

  reviewSupportPlanReplacement(
    accessToken: string,
    supportPlanId: string,
    version: number,
    request: ReplaceCurrentSupportPlanRequest,
    correlationId: string,
  ): Promise<SupportPlanReplacementReview> {
    return careRequest({
      method: 'POST',
      path: `/api/v1/support-plans/${encodeURIComponent(supportPlanId)}/replacement-review`,
      correlationId,
      authorization: accessToken,
      ifMatch: version,
      body: request,
      parseSuccess: parseSupportPlanReplacementReview,
    })
  },

  replaceSupportPlan(
    accessToken: string,
    supportPlanId: string,
    version: number,
    request: ReplaceCurrentSupportPlanRequest,
    idempotencyKey: string,
    correlationId: string,
  ): Promise<SupportPlan> {
    return careRequest({
      method: 'POST',
      path: `/api/v1/support-plans/${encodeURIComponent(supportPlanId)}/replace`,
      correlationId,
      authorization: accessToken,
      ifMatch: version,
      idempotencyKey,
      body: request,
      parseSuccess: parseSupportPlan,
    })
  },

  supportPlanOccurrences(
    accessToken: string,
    from: string,
    through: string,
    correlationId: string,
  ): Promise<SupportPlanOccurrenceList> {
    const query = new URLSearchParams({ from, through })
    return careRequest({
      method: 'GET',
      path: `/api/v1/support-plan-occurrences?${query}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseSupportPlanOccurrenceList,
    })
  },

  supportPlanOccurrence(
    accessToken: string,
    occurrenceId: string,
    correlationId: string,
  ): Promise<SupportPlanOccurrence> {
    return careRequest({
      method: 'GET',
      path: `/api/v1/support-plan-occurrences/${encodeURIComponent(occurrenceId)}`,
      correlationId,
      authorization: accessToken,
      parseSuccess: parseSupportPlanOccurrence,
    })
  },

  changeSupportPlanOccurrenceState(
    accessToken: string,
    occurrenceId: string,
    version: number,
    request: ChangeSupportPlanOccurrenceStateRequest,
    correlationId: string,
  ): Promise<SupportPlanOccurrence> {
    return careRequest({
      method: 'PUT',
      path: `/api/v1/support-plan-occurrences/${encodeURIComponent(occurrenceId)}/state`,
      correlationId,
      authorization: accessToken,
      ifMatch: version,
      body: request,
      parseSuccess: parseSupportPlanOccurrence,
    })
  },

  replaceSupportPlanOccurrenceEngagement(
    accessToken: string,
    occurrenceId: string,
    version: number,
    request: ReplaceSupportPlanOccurrenceEngagementRequest,
    correlationId: string,
  ): Promise<SupportPlanOccurrence> {
    return careRequest({
      method: 'PUT',
      path: `/api/v1/support-plan-occurrences/${encodeURIComponent(occurrenceId)}/engagement`,
      correlationId,
      authorization: accessToken,
      ifMatch: version,
      body: request,
      parseSuccess: parseSupportPlanOccurrence,
    })
  },

  deleteSupportPlanOccurrenceEngagement(
    accessToken: string,
    occurrenceId: string,
    version: number,
    correlationId: string,
  ): Promise<SupportPlanOccurrence> {
    return careRequest({
      method: 'DELETE',
      path: `/api/v1/support-plan-occurrences/${encodeURIComponent(occurrenceId)}/engagement`,
      correlationId,
      authorization: accessToken,
      ifMatch: version,
      parseSuccess: parseSupportPlanOccurrence,
    })
  },

  changeSupportPlanStatus(
    accessToken: string,
    supportPlanId: string,
    version: number,
    request: ChangeSupportPlanStatusRequest,
    correlationId: string,
  ): Promise<SupportPlan> {
    return careRequest({
      method: 'PUT',
      path: `/api/v1/support-plans/${encodeURIComponent(supportPlanId)}/status`,
      correlationId,
      authorization: accessToken,
      ifMatch: version,
      body: request,
      parseSuccess: parseSupportPlan,
    })
  },
}
