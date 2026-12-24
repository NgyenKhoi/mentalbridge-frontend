import 'server-only'

import {
  parseVideoSession,
  parseVideoAccess,
  parseVideoCompletion,
} from './video-validation'

import {
  parseAdminPayoutDetail,
  parseAdminSubscriptionDetail,
  parseAdminCommercialDiscrepancies,
  parseAdminCommercialProvenance,
  type AdminPayoutDetail,
  type AdminSubscriptionDetail,
  type AdminCommercialDiscrepancyReport,
  type AdminCommercialProvenance,
} from './reconciliation-validation'
import {
  parseCredentialDocument,
  parseCredentialDocuments,
  parseCredentialLink,
  parseVerifiedCredentialBadges,
  type CredentialDocument,
  type CredentialDocumentLink,
  type VerifiedCredentialBadge,
} from '@/features/specialist-profile/api/credential-validation'

import { readConsultationServerConfig } from '@/lib/config/server'
import {
  parseAvailabilitySlot,
  parseAvailabilitySlotList,
  parseAppointment,
  parseAppointmentRating,
  parseAppointmentList,
  parseAppointmentDispute,
  parseAppointmentDisputeList,
  parseDisputeEvidenceImage,
  parseAppointmentChatEligibility,
  parseBookableSlotList,
  parsePendingProfiles,
  parseProblem,
  parseProfile,
  parseProfileAmendment,
  parseProfileAmendmentDetail,
  parseProfileAmendments,
  parseServiceCreditAccount,
  parseSpecialistDashboard,
  parseSpecialistOperationalAnalytics,
  parseSpecialistEarnings,
  parsePayoutDestination,
  parseAdminPayoutList,
  parsePayoutBankList,
  parseAdminPayoutDestinationList,
  parseAdminPayoutDestinationDetail,
  parseSpecialistDiscoveryItem,
  parseSpecialistDiscoveryPage,
  parseSpecialistSuspensionResult,
  type PendingProfiles,
  type AvailabilitySlot,
  type AvailabilitySlotList,
  type PublishAvailabilityInput,
  type SpecialistProfile,
  type SpecialistProfileInput,
  type ServiceCreditAccount,
  type SpecialistDiscoveryItem,
  type SpecialistDiscoveryPage,
  type SpecialistApprovalStatus,
  type SpecialistDecisionReason,
  type SpecialistSuspensionResult,
  type SpecialistDashboard,
  type SpecialistOperationalAnalytics,
  type SpecialistEarnings,
  type PayoutDestination,
  type SavePayoutDestinationInput,
  type AdminPayoutList,
  type PayoutBankList,
  type AdminPayoutDestinationList,
  type AdminPayoutDestinationDetail,
  type ConfirmPayoutDestinationInput,
  type CloseFailedPayoutInput,
  type RetryPayoutInput,
  type Appointment,
  type AppointmentRating,
  type AppointmentList,
  type AppointmentDispute,
  type AppointmentDisputeEvidenceImage,
  type AppointmentDisputeList,
  type OpenAppointmentDisputeInput,
  type ResolveAppointmentDisputeInput,
  type AppointmentChatEligibility,
  type AppointmentRequestInput,
  type BookableSlotList,
  parseConsultationOperationsSummary,
  type ConsultationOperationsSummary,
} from './consultation-validation'
import {
  parseSessionSummary,
  parseSessionSummaryList,
  parseReusableSessionSummaryList,
  type ReusableSessionSummaryList,
  type PublishSessionSummaryInput,
  type SessionSummary,
  type SessionSummaryList,
  type SessionSummaryReuseConsentInput,
  type UpdateAgreedNextStepInput,
} from './session-summary-validation'
import {
  parsePlanPayment,
  parseServicePlanCatalogue,
  parseAdminPaymentList,
  parsePlanPaymentHistory,
  parseOwnSubscription,
  parseSubscriptionCancellation,
  type PlanPayment,
  type ServicePlanCatalogue,
  type OwnSubscription,
  type SubscriptionCancellation,
} from './billing-validation'

const MAX_RESPONSE_BYTES = 128 * 1024

export class ConsultationServiceError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly correlationId?: string,
    cause?: unknown,
  ) {
    super(message, { cause })
  }
}

type Result<T> = Readonly<{ data: T; etag: string | null; status: number }>

async function json(response: Response) {
  const length = Number(response.headers.get('content-length'))
  if (Number.isFinite(length) && length > MAX_RESPONSE_BYTES) throw malformed()
  const text = await response.text()
  if (new TextEncoder().encode(text).byteLength > MAX_RESPONSE_BYTES)
    throw malformed()
  try {
    return JSON.parse(text) as unknown
  } catch (cause) {
    throw malformed(cause)
  }
}

function malformed(cause?: unknown) {
  return new ConsultationServiceError(
    502,
    'CONSULTATION_MALFORMED_RESPONSE',
    'Consultation returned an invalid response.',
    undefined,
    cause,
  )
}

async function request<T>(options: {
  method: 'GET' | 'PUT' | 'POST' | 'DELETE'
  path: string
  token: string
  correlationId: string
  body?: unknown
  ifMatch?: string
  idempotencyKey?: string
  parse: (value: unknown) => T | null
}): Promise<Result<T>> {
  const config = readConsultationServerConfig()
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs)
  try {
    const response = await fetch(
      new URL(options.path.replace(/^\//, ''), config.baseUrl),
      {
        method: options.method,
        cache: 'no-store',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          Accept: 'application/json, application/problem+json',
          Authorization: `Bearer ${options.token}`,
          'X-Correlation-Id': options.correlationId,
          ...(options.body === undefined || options.body instanceof FormData
            ? {}
            : { 'Content-Type': 'application/json' }),
          ...(options.ifMatch ? { 'If-Match': options.ifMatch } : {}),
          ...(options.idempotencyKey
            ? { 'Idempotency-Key': options.idempotencyKey }
            : {}),
        },
        ...(options.body === undefined
          ? {}
          : {
              body:
                options.body instanceof FormData
                  ? options.body
                  : JSON.stringify(options.body),
            }),
      },
    )
    const value = await json(response)
    if (!response.ok) {
      const problem = parseProblem(value, response.status)
      if (!problem) throw malformed()
      throw new ConsultationServiceError(
        problem.status,
        problem.code,
        problem.title,
        problem.correlationId,
      )
    }
    const parsed = options.parse(value)
    if (!parsed) throw malformed()
    return {
      data: parsed,
      etag: response.headers.get('etag'),
      status: response.status,
    }
  } catch (error) {
    if (error instanceof ConsultationServiceError) throw error
    if (controller.signal.aborted)
      throw new ConsultationServiceError(
        504,
        'CONSULTATION_TIMEOUT',
        'Consultation request timed out.',
        undefined,
        error,
      )
    throw new ConsultationServiceError(
      503,
      'CONSULTATION_UNAVAILABLE',
      'Consultation is unavailable.',
      undefined,
      error,
    )
  } finally {
    clearTimeout(timeout)
  }
}

const profileRequest = (
  method: 'GET' | 'PUT' | 'POST',
  path: string,
  token: string,
  correlationId: string,
  body?: unknown,
  ifMatch?: string,
) =>
  request<SpecialistProfile>({
    method,
    path,
    token,
    correlationId,
    body,
    ifMatch,
    parse: parseProfile,
  })

export const consultationClient = {
  publicCredentialBadges(
    token: string,
    correlationId: string,
    specialistId: string,
  ) {
    return request<VerifiedCredentialBadge[]>({
      method: 'GET',
      path: `/api/v1/specialists/${encodeURIComponent(specialistId)}/credential-badges`,
      token,
      correlationId,
      parse: parseVerifiedCredentialBadges,
    })
  },
  videoSession(token: string, correlationId: string, appointmentId: string) {
    return request({
      method: 'GET',
      path: `/api/v1/appointments/${encodeURIComponent(appointmentId)}/video-session`,
      token,
      correlationId,
      parse: parseVideoSession,
    })
  },
  videoAccess(token: string, correlationId: string, appointmentId: string) {
    return request({
      method: 'POST',
      path: `/api/v1/appointments/${encodeURIComponent(appointmentId)}/video-access`,
      token,
      correlationId,
      parse: parseVideoAccess,
    })
  },
  videoCompletion(
    token: string,
    correlationId: string,
    appointmentId: string,
    ifMatch: string,
    idempotencyKey: string,
  ) {
    return request({
      method: 'POST',
      path: `/api/v1/specialist/appointments/${encodeURIComponent(appointmentId)}/video-completion`,
      token,
      correlationId,
      ifMatch,
      idempotencyKey,
      body: { confirmation: 'CONSULTATION_FINISHED' },
      parse: parseVideoCompletion,
    })
  },
  ownAmendment(token: string, correlationId: string) {
    return request({
      method: 'GET',
      path: '/api/v1/specialist-profile/amendments/current',
      token,
      correlationId,
      parse: parseProfileAmendmentDetail,
    })
  },
  startAmendment(token: string, correlationId: string, etag: string) {
    return request({
      method: 'POST',
      path: '/api/v1/specialist-profile/amendments',
      token,
      correlationId,
      ifMatch: etag,
      parse: parseProfileAmendment,
    })
  },
  saveAmendment(
    token: string,
    correlationId: string,
    id: string,
    body: SpecialistProfileInput,
    etag: string,
  ) {
    return request({
      method: 'PUT',
      path: `/api/v1/specialist-profile/amendments/${encodeURIComponent(id)}`,
      token,
      correlationId,
      body,
      ifMatch: etag,
      parse: parseProfileAmendment,
    })
  },
  submitAmendment(
    token: string,
    correlationId: string,
    id: string,
    action: 'submit' | 'resubmit',
    etag: string,
  ) {
    return request({
      method: 'POST',
      path: `/api/v1/specialist-profile/amendments/${encodeURIComponent(id)}/${action}`,
      token,
      correlationId,
      ifMatch: etag,
      parse: parseProfileAmendment,
    })
  },
  cancelAmendment(
    token: string,
    correlationId: string,
    id: string,
    etag: string,
  ) {
    return request({
      method: 'POST',
      path: `/api/v1/specialist-profile/amendments/${encodeURIComponent(id)}/cancel`,
      token,
      correlationId,
      ifMatch: etag,
      parse: parseProfileAmendment,
    })
  },
  profileAmendments(token: string, correlationId: string, page: number) {
    return request({
      method: 'GET',
      path: `/api/v1/admin/specialist-profiles/amendments?limit=20&page=${page}`,
      token,
      correlationId,
      parse: parseProfileAmendments,
    })
  },
  amendmentDetail(token: string, correlationId: string, id: string) {
    return request({
      method: 'GET',
      path: `/api/v1/admin/specialist-profiles/amendments/${encodeURIComponent(id)}`,
      token,
      correlationId,
      parse: parseProfileAmendmentDetail,
    })
  },
  decideAmendment(
    token: string,
    correlationId: string,
    id: string,
    action: 'approve' | 'reject',
    etag: string,
    reasonCode?: SpecialistDecisionReason,
  ) {
    return request({
      method: 'POST',
      path: `/api/v1/admin/specialist-profiles/amendments/${encodeURIComponent(id)}/${action}`,
      token,
      correlationId,
      ifMatch: etag,
      ...(action === 'reject' ? { body: { reasonCode } } : {}),
      parse: parseProfileAmendment,
    })
  },
  credentialDocuments(token: string, correlationId: string) {
    return request<CredentialDocument[]>({
      method: 'GET',
      path: '/api/v1/specialist-profile/documents',
      token,
      correlationId,
      parse: parseCredentialDocuments,
    })
  },
  uploadCredential(token: string, correlationId: string, body: FormData) {
    return request<CredentialDocument>({
      method: 'POST',
      path: '/api/v1/specialist-profile/documents',
      token,
      correlationId,
      body,
      parse: parseCredentialDocument,
    })
  },
  credentialFile(
    token: string,
    correlationId: string,
    id: string,
    download: boolean,
  ) {
    return request<CredentialDocumentLink>({
      method: 'GET',
      path: `/api/v1/specialist-profile/documents/${encodeURIComponent(id)}/file?download=${download}`,
      token,
      correlationId,
      parse: parseCredentialLink,
    })
  },
  credentialBadge(
    token: string,
    correlationId: string,
    id: string,
    visible: boolean,
    ifMatch: string,
  ) {
    return request<CredentialDocument>({
      method: 'PUT',
      path: `/api/v1/specialist-profile/documents/${encodeURIComponent(id)}/badge`,
      token,
      correlationId,
      body: { visible },
      ifMatch,
      parse: parseCredentialDocument,
    })
  },
  pendingCredentialDocuments(token: string, correlationId: string) {
    return request<CredentialDocument[]>({
      method: 'GET',
      path: '/api/v1/admin/specialist-profiles/documents/pending',
      token,
      correlationId,
      parse: parseCredentialDocuments,
    })
  },
  adminSpecialistCredentialDocuments(
    token: string,
    correlationId: string,
    specialistId: string,
  ) {
    return request<CredentialDocument[]>({
      method: 'GET',
      path: `/api/v1/admin/specialist-profiles/documents/specialists/${encodeURIComponent(specialistId)}`,
      token,
      correlationId,
      parse: parseCredentialDocuments,
    })
  },
  adminCredentialFile(token: string, correlationId: string, id: string) {
    return request<CredentialDocumentLink>({
      method: 'GET',
      path: `/api/v1/admin/specialist-profiles/documents/${encodeURIComponent(id)}/file`,
      token,
      correlationId,
      parse: parseCredentialLink,
    })
  },
  reviewCredential(
    token: string,
    correlationId: string,
    id: string,
    decision: 'verify' | 'reject',
    ifMatch: string,
  ) {
    return request<CredentialDocument>({
      method: 'POST',
      path: `/api/v1/admin/specialist-profiles/documents/${encodeURIComponent(id)}/${decision}`,
      token,
      correlationId,
      ifMatch,
      parse: parseCredentialDocument,
    })
  },
  participantAppointmentDispute(
    token: string,
    correlationId: string,
    appointmentId: string,
    role: 'USER' | 'SPECIALIST',
  ) {
    const prefix = role === 'USER' ? '' : '/specialist'
    return request<AppointmentDispute>({
      method: 'GET',
      path: `/api/v1${prefix}/appointments/${encodeURIComponent(appointmentId)}/dispute`,
      token,
      correlationId,
      parse: parseAppointmentDispute,
    })
  },
  openAppointmentDispute(
    token: string,
    correlationId: string,
    appointmentId: string,
    role: 'USER' | 'SPECIALIST',
    body: OpenAppointmentDisputeInput,
    idempotencyKey: string,
  ) {
    const prefix = role === 'USER' ? '' : '/specialist'
    return request<AppointmentDispute>({
      method: 'POST',
      path: `/api/v1${prefix}/appointments/${encodeURIComponent(appointmentId)}/dispute`,
      token,
      correlationId,
      body,
      idempotencyKey,
      parse: parseAppointmentDispute,
    })
  },
  uploadDisputeEvidenceImage(
    token: string,
    correlationId: string,
    appointmentId: string,
    body: FormData,
    idempotencyKey: string,
  ) {
    return request<AppointmentDisputeEvidenceImage>({
      method: 'POST',
      path: `/api/v1/appointments/${encodeURIComponent(appointmentId)}/dispute/evidence-images`,
      token,
      correlationId,
      body,
      idempotencyKey,
      parse: parseDisputeEvidenceImage,
    })
  },
  appointmentDisputes(
    token: string,
    correlationId: string,
    status: 'OPEN' | 'RESOLVED',
  ) {
    return request<AppointmentDisputeList>({
      method: 'GET',
      path: `/api/v1/admin/appointment-disputes?status=${status}`,
      token,
      correlationId,
      parse: parseAppointmentDisputeList,
    })
  },
  resolveAppointmentDispute(
    token: string,
    correlationId: string,
    disputeId: string,
    body: ResolveAppointmentDisputeInput,
    etag: string,
    idempotencyKey: string,
  ) {
    return request<AppointmentDispute>({
      method: 'POST',
      path: `/api/v1/admin/appointment-disputes/${encodeURIComponent(disputeId)}/resolve`,
      token,
      correlationId,
      body,
      ifMatch: etag,
      idempotencyKey,
      parse: parseAppointmentDispute,
    })
  },
  specialistEarnings(token: string, correlationId: string) {
    return request<SpecialistEarnings>({
      method: 'GET',
      path: '/api/v1/specialist/earnings',
      token,
      correlationId,
      parse: parseSpecialistEarnings,
    })
  },
  saveSpecialistPayoutDestination(
    token: string,
    correlationId: string,
    body: SavePayoutDestinationInput,
  ) {
    return request<PayoutDestination>({
      method: 'PUT',
      path: '/api/v1/specialist/payout-destination',
      token,
      correlationId,
      body,
      parse: parsePayoutDestination,
    })
  },
  createSpecialistPayout(
    token: string,
    correlationId: string,
    destinationId: string,
    idempotencyKey: string,
    amountVnd?: number,
  ) {
    return request<SpecialistEarnings>({
      method: 'POST',
      path: '/api/v1/specialist/payouts',
      token,
      correlationId,
      body:
        amountVnd === undefined
          ? { destinationId }
          : { destinationId, amountVnd },
      idempotencyKey,
      parse: parseSpecialistEarnings,
    })
  },
  adminPayouts(token: string, correlationId: string, query = '') {
    return request<AdminPayoutList>({
      method: 'GET',
      path: `/api/v1/admin/payouts${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
      token,
      correlationId,
      parse: parseAdminPayoutList,
    })
  },
  specialistPayoutBanks(token: string, correlationId: string) {
    return request<PayoutBankList>({
      method: 'GET',
      path: '/api/v1/specialist/payout-banks',
      token,
      correlationId,
      parse: parsePayoutBankList,
    })
  },
  adminPayoutDestinations(token: string, correlationId: string, query = '') {
    return request<AdminPayoutDestinationList>({
      method: 'GET',
      path: `/api/v1/admin/payout-destinations${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
      token,
      correlationId,
      parse: parseAdminPayoutDestinationList,
    })
  },
  adminPayoutDestinationDetail(
    token: string,
    correlationId: string,
    destinationId: string,
  ) {
    return request<AdminPayoutDestinationDetail>({
      method: 'GET',
      path: `/api/v1/admin/payout-destinations/${encodeURIComponent(destinationId)}`,
      token,
      correlationId,
      parse: parseAdminPayoutDestinationDetail,
    })
  },
  confirmAdminPayoutDestination(
    token: string,
    correlationId: string,
    destinationId: string,
    body: ConfirmPayoutDestinationInput,
    idempotencyKey: string,
  ) {
    return request<PayoutDestination>({
      method: 'POST',
      path: `/api/v1/admin/payout-destinations/${encodeURIComponent(destinationId)}/confirm`,
      token,
      correlationId,
      body,
      idempotencyKey,
      parse: parsePayoutDestination,
    })
  },
  retryAdminPayout(
    token: string,
    correlationId: string,
    payoutId: string,
    body: RetryPayoutInput,
    idempotencyKey: string,
  ) {
    return request<AdminPayoutDetail>({
      method: 'POST',
      path: `/api/v1/admin/payouts/${encodeURIComponent(payoutId)}/retry`,
      token,
      correlationId,
      body,
      idempotencyKey,
      parse: parseAdminPayoutDetail,
    })
  },
  closeFailedAdminPayout(
    token: string,
    correlationId: string,
    payoutId: string,
    body: CloseFailedPayoutInput,
    idempotencyKey: string,
  ) {
    return request<AdminPayoutDetail>({
      method: 'POST',
      path: `/api/v1/admin/payouts/${encodeURIComponent(payoutId)}/close-failed`,
      token,
      correlationId,
      body,
      idempotencyKey,
      parse: parseAdminPayoutDetail,
    })
  },
  adminPayoutDetail(token: string, correlationId: string, payoutId: string) {
    return request<AdminPayoutDetail>({
      method: 'GET',
      path: `/api/v1/admin/payouts/${encodeURIComponent(payoutId)}`,
      token,
      correlationId,
      parse: parseAdminPayoutDetail,
    })
  },
  adminPayments(token: string, correlationId: string, query = '') {
    return request({
      method: 'GET',
      path: `/api/v1/admin/payments${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
      token,
      correlationId,
      parse: parseAdminPaymentList,
    })
  },
  adminSubscriptionDetail(
    token: string,
    correlationId: string,
    subscriptionId: string,
  ) {
    return request<AdminSubscriptionDetail>({
      method: 'GET',
      path: `/api/v1/admin/subscriptions/${encodeURIComponent(subscriptionId)}`,
      token,
      correlationId,
      parse: parseAdminSubscriptionDetail,
    })
  },
  adminCommercialDiscrepancies(token: string, correlationId: string) {
    return request<AdminCommercialDiscrepancyReport>({
      method: 'GET',
      path: '/api/v1/admin/commercial/discrepancies',
      token,
      correlationId,
      parse: parseAdminCommercialDiscrepancies,
    })
  },
  adminCommercialProvenance(token: string, correlationId: string, query = '') {
    return request<AdminCommercialProvenance>({
      method: 'GET',
      path: `/api/v1/admin/commercial/provenance${query ? (query.startsWith('?') ? query : `?${query}`) : ''}`,
      token,
      correlationId,
      parse: parseAdminCommercialProvenance,
    })
  },
  planPayment(token: string, correlationId: string, paymentId: string) {
    return request({
      method: 'GET',
      path: `/api/v1/payments/${encodeURIComponent(paymentId)}`,
      token,
      correlationId,
      parse: parsePlanPayment,
    })
  },
  cancelPlanPayment(token: string, correlationId: string, paymentId: string) {
    return request<PlanPayment>({
      method: 'POST',
      path: `/api/v1/payments/${encodeURIComponent(paymentId)}/cancellation`,
      token,
      correlationId,
      parse: parsePlanPayment,
    })
  },
  planPayments(token: string, correlationId: string) {
    return request({
      method: 'GET',
      path: '/api/v1/payments',
      token,
      correlationId,
      parse: parsePlanPaymentHistory,
    })
  },
  appointmentRating(
    token: string,
    correlationId: string,
    appointmentId: string,
  ) {
    return request<AppointmentRating>({
      method: 'GET',
      path: `/api/v1/appointments/${encodeURIComponent(appointmentId)}/rating`,
      token,
      correlationId,
      parse: parseAppointmentRating,
    })
  },
  saveAppointmentRating(
    token: string,
    correlationId: string,
    appointmentId: string,
    rating: number,
    etag?: string,
  ) {
    return request<AppointmentRating>({
      method: 'PUT',
      path: `/api/v1/appointments/${encodeURIComponent(appointmentId)}/rating`,
      token,
      correlationId,
      body: { rating },
      ifMatch: etag,
      parse: parseAppointmentRating,
    })
  },
  specialistDashboard(token: string, correlationId: string) {
    return request<SpecialistDashboard>({
      method: 'GET',
      path: '/api/v1/specialist/dashboard',
      token,
      correlationId,
      parse: parseSpecialistDashboard,
    })
  },
  specialistOperationalAnalytics(
    token: string,
    correlationId: string,
    from: string,
    to: string,
  ) {
    const query = new URLSearchParams({ from, to })
    return request<SpecialistOperationalAnalytics>({
      method: 'GET',
      path: `/api/v1/specialist/analytics?${query.toString()}`,
      token,
      correlationId,
      parse: parseSpecialistOperationalAnalytics,
    })
  },
  userSessionSummaries(
    token: string,
    correlationId: string,
    appointmentId: string,
  ) {
    return request<SessionSummaryList>({
      method: 'GET',
      path: `/api/v1/appointments/${encodeURIComponent(appointmentId)}/session-summaries`,
      token,
      correlationId,
      parse: parseSessionSummaryList,
    })
  },
  specialistSessionSummaries(
    token: string,
    correlationId: string,
    appointmentId: string,
  ) {
    return request<SessionSummaryList>({
      method: 'GET',
      path: `/api/v1/specialist/appointments/${encodeURIComponent(appointmentId)}/session-summaries`,
      token,
      correlationId,
      parse: parseSessionSummaryList,
    })
  },
  specialistReusableSessionSummaries(
    token: string,
    correlationId: string,
    appointmentId: string,
  ) {
    return request<ReusableSessionSummaryList>({
      method: 'GET',
      path: `/api/v1/specialist/appointments/${encodeURIComponent(appointmentId)}/reusable-session-summaries`,
      token,
      correlationId,
      parse: parseReusableSessionSummaryList,
    })
  },
  publishSessionSummary(
    token: string,
    correlationId: string,
    appointmentId: string,
    body: PublishSessionSummaryInput,
    idempotencyKey: string,
    ifMatch?: string,
  ) {
    return request<SessionSummary>({
      method: 'POST',
      path: `/api/v1/specialist/appointments/${encodeURIComponent(appointmentId)}/session-summaries`,
      token,
      correlationId,
      body,
      idempotencyKey,
      ifMatch,
      parse: parseSessionSummary,
    })
  },
  updateSessionSummaryReuseConsent(
    token: string,
    correlationId: string,
    summaryId: string,
    body: SessionSummaryReuseConsentInput,
    ifMatch: string,
  ) {
    return request<SessionSummary>({
      method: 'PUT',
      path: `/api/v1/session-summaries/${encodeURIComponent(summaryId)}/reuse-consent`,
      token,
      correlationId,
      body,
      ifMatch,
      parse: parseSessionSummary,
    })
  },
  updateAgreedNextStep(
    token: string,
    correlationId: string,
    nextStepId: string,
    body: UpdateAgreedNextStepInput,
    ifMatch: string,
  ) {
    return request<SessionSummary>({
      method: 'PUT',
      path: `/api/v1/agreed-next-steps/${encodeURIComponent(nextStepId)}`,
      token,
      correlationId,
      body,
      ifMatch,
      parse: parseSessionSummary,
    })
  },
  chatEligibility(
    token: string,
    correlationId: string,
    conversationId: string,
    operation: 'SUBSCRIBE' | 'SEND' | 'HISTORY' | 'CHECK_IN',
  ) {
    return request<AppointmentChatEligibility>({
      method: 'GET',
      path: `/internal/v1/appointments/${encodeURIComponent(conversationId)}/chat-eligibility?operation=${operation}`,
      token,
      correlationId,
      parse: parseAppointmentChatEligibility,
    })
  },
  discoverSpecialists(token: string, correlationId: string, query = '') {
    return request<SpecialistDiscoveryPage>({
      method: 'GET',
      path: `/api/v1/specialists${query}`,
      token,
      correlationId,
      parse: parseSpecialistDiscoveryPage,
    })
  },
  discoveredSpecialist(
    token: string,
    correlationId: string,
    specialistAccountId: string,
    query = '',
  ) {
    return request<SpecialistDiscoveryItem>({
      method: 'GET',
      path: `/api/v1/specialists/${encodeURIComponent(specialistAccountId)}${query}`,
      token,
      correlationId,
      parse: parseSpecialistDiscoveryItem,
    })
  },
  bookableSlots(token: string, correlationId: string, query = '') {
    return request<BookableSlotList>({
      method: 'GET',
      path: `/api/v1/bookable-slots${query}`,
      token,
      correlationId,
      parse: parseBookableSlotList,
    })
  },
  appointments(
    token: string,
    correlationId: string,
    originatingPlanActionId?: string,
  ) {
    const query = originatingPlanActionId
      ? `?originatingPlanActionId=${encodeURIComponent(originatingPlanActionId)}`
      : ''
    return request<AppointmentList>({
      method: 'GET',
      path: `/api/v1/appointments${query}`,
      token,
      correlationId,
      parse: parseAppointmentList,
    })
  },
  requestAppointment(
    token: string,
    correlationId: string,
    body: AppointmentRequestInput,
    idempotencyKey: string,
    replacementEtag?: string,
  ) {
    return request<Appointment>({
      method: 'POST',
      path: '/api/v1/appointments',
      token,
      correlationId,
      body,
      ifMatch: replacementEtag,
      idempotencyKey,
      parse: parseAppointment,
    })
  },
  cancelAppointment(
    token: string,
    correlationId: string,
    appointmentId: string,
    etag: string,
    idempotencyKey: string,
  ) {
    return request<Appointment>({
      method: 'POST',
      path: `/api/v1/appointments/${encodeURIComponent(appointmentId)}/cancel`,
      token,
      correlationId,
      ifMatch: etag,
      idempotencyKey,
      parse: parseAppointment,
    })
  },
  assignedAppointments(token: string, correlationId: string) {
    return request<AppointmentList>({
      method: 'GET',
      path: '/api/v1/specialist/appointments',
      token,
      correlationId,
      parse: parseAppointmentList,
    })
  },
  decideAppointment(
    token: string,
    correlationId: string,
    appointmentId: string,
    decision: 'accept' | 'reject',
    etag: string,
    idempotencyKey: string,
  ) {
    return request<Appointment>({
      method: 'POST',
      path: `/api/v1/specialist/appointments/${encodeURIComponent(appointmentId)}/${decision}`,
      token,
      correlationId,
      ifMatch: etag,
      idempotencyKey,
      parse: parseAppointment,
    })
  },
  credits(token: string, correlationId: string) {
    return request<ServiceCreditAccount>({
      method: 'GET',
      path: '/api/v1/service-credits',
      token,
      correlationId,
      parse: parseServiceCreditAccount,
    })
  },
  servicePlans(token: string, correlationId: string) {
    return request<ServicePlanCatalogue>({
      method: 'GET',
      path: '/api/v1/service-plans',
      token,
      correlationId,
      parse: parseServicePlanCatalogue,
    })
  },
  planCheckout(
    token: string,
    correlationId: string,
    planVersionId: string,
    idempotencyKey: string,
  ) {
    return request<PlanPayment>({
      method: 'POST',
      path: '/api/v1/subscriptions/checkout',
      token,
      correlationId,
      body: { planVersionId },
      idempotencyKey,
      parse: parsePlanPayment,
    })
  },
  ownSubscription(token: string, correlationId: string) {
    return request<OwnSubscription>({
      method: 'GET',
      path: '/api/v1/subscriptions/current',
      token,
      correlationId,
      parse: parseOwnSubscription,
    })
  },
  cancelSubscription(
    token: string,
    correlationId: string,
    subscriptionId: string,
    idempotencyKey: string,
  ) {
    return request<SubscriptionCancellation>({
      method: 'POST',
      path: `/api/v1/subscriptions/${encodeURIComponent(subscriptionId)}/cancellation`,
      token,
      correlationId,
      idempotencyKey,
      parse: parseSubscriptionCancellation,
    })
  },
  own(token: string, correlationId: string) {
    return profileRequest(
      'GET',
      '/api/v1/specialist-profile',
      token,
      correlationId,
    )
  },
  save(
    token: string,
    correlationId: string,
    body: SpecialistProfileInput,
    etag?: string,
  ) {
    return profileRequest(
      'PUT',
      '/api/v1/specialist-profile',
      token,
      correlationId,
      body,
      etag,
    )
  },
  submit(token: string, correlationId: string, etag: string) {
    return profileRequest(
      'POST',
      '/api/v1/specialist-profile/submit',
      token,
      correlationId,
      undefined,
      etag,
    )
  },
  resubmit(token: string, correlationId: string, etag: string) {
    return profileRequest(
      'POST',
      '/api/v1/specialist-profile/resubmit',
      token,
      correlationId,
      undefined,
      etag,
    )
  },
  profiles(
    token: string,
    correlationId: string,
    status: SpecialistApprovalStatus,
  ) {
    return request<PendingProfiles>({
      method: 'GET',
      path: `/api/v1/admin/specialist-profiles?status=${status}&limit=100`,
      token,
      correlationId,
      parse: parsePendingProfiles,
    })
  },
  detail(token: string, correlationId: string, id: string) {
    return profileRequest(
      'GET',
      `/api/v1/admin/specialist-profiles/${encodeURIComponent(id)}`,
      token,
      correlationId,
    )
  },
  approve(token: string, correlationId: string, id: string, etag: string) {
    return profileRequest(
      'POST',
      `/api/v1/admin/specialist-profiles/${encodeURIComponent(id)}/approve`,
      token,
      correlationId,
      undefined,
      etag,
    )
  },
  reject(
    token: string,
    correlationId: string,
    id: string,
    etag: string,
    reasonCode: SpecialistDecisionReason,
  ) {
    return profileRequest(
      'POST',
      `/api/v1/admin/specialist-profiles/${encodeURIComponent(id)}/reject`,
      token,
      correlationId,
      { reasonCode },
      etag,
    )
  },
  suspend(
    token: string,
    correlationId: string,
    id: string,
    etag: string,
    reasonCode: SpecialistDecisionReason,
  ) {
    return request<SpecialistSuspensionResult>({
      method: 'POST',
      path: `/api/v1/admin/specialist-profiles/${encodeURIComponent(id)}/suspend`,
      token,
      correlationId,
      body: { reasonCode },
      ifMatch: etag,
      parse: parseSpecialistSuspensionResult,
    })
  },
  restore(token: string, correlationId: string, id: string, etag: string) {
    return profileRequest(
      'POST',
      `/api/v1/admin/specialist-profiles/${encodeURIComponent(id)}/restore`,
      token,
      correlationId,
      undefined,
      etag,
    )
  },
  availability(token: string, correlationId: string, query = '') {
    return request<AvailabilitySlotList>({
      method: 'GET',
      path: `/api/v1/availability-slots${query}`,
      token,
      correlationId,
      parse: parseAvailabilitySlotList,
    })
  },
  publishAvailability(
    token: string,
    correlationId: string,
    body: PublishAvailabilityInput,
    idempotencyKey: string,
  ) {
    return request<AvailabilitySlot>({
      method: 'POST',
      path: '/api/v1/availability-slots',
      token,
      correlationId,
      body,
      idempotencyKey,
      parse: parseAvailabilitySlot,
    })
  },
  withdrawAvailability(
    token: string,
    correlationId: string,
    id: string,
    etag: string,
  ) {
    return request<AvailabilitySlot>({
      method: 'DELETE',
      path: `/api/v1/availability-slots/${encodeURIComponent(id)}`,
      token,
      correlationId,
      ifMatch: etag,
      parse: parseAvailabilitySlot,
    })
  },
  async getOperationsSummary(
    token: string,
    correlationId: string,
  ): Promise<ConsultationOperationsSummary> {
    const result = await request<ConsultationOperationsSummary>({
      method: 'GET',
      path: '/api/v1/admin/operations/summary',
      token,
      correlationId,
      parse: parseConsultationOperationsSummary,
    })
    return result.data
  },
}
