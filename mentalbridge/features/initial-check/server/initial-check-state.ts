import 'server-only'

import type { Assessment } from '@/features/assessment/api/care-contract'
import type { InitialCheckState } from '@/features/initial-check/api/initial-check-contract'
import { ApiError } from '@/lib/api/api-error'
import { careClient } from '@/lib/care/care-client'
import { isUuid } from '@/lib/care/care-validation'

function isMissingOwnedResource(error: unknown) {
  return (
    error instanceof ApiError &&
    (error.status === 404 ||
      (error.status === 403 && error.code === 'RESOURCE_NOT_OWNED'))
  )
}

async function readAssessment(
  accessToken: string,
  assessmentId: string,
  correlationId: string,
): Promise<Assessment | null> {
  try {
    return await careClient.getAuthenticated(
      accessToken,
      assessmentId,
      correlationId,
    )
  } catch (error) {
    if (isMissingOwnedResource(error)) return null
    throw error
  }
}

function evaluationMatchesAssessments(
  evaluation: Awaited<ReturnType<typeof careClient.getSupportEvaluation>>,
  phq9: Assessment,
  gad7: Assessment,
) {
  return [phq9, gad7].every((assessment) => {
    const evidence = evaluation.evidence.find(
      (item) => item.instrument === assessment.instrument,
    )
    return (
      evidence?.assessmentId.toLowerCase() ===
        assessment.assessmentId.toLowerCase() &&
      evidence.questionnaireVersion === assessment.questionnaireVersion &&
      evidence.scoringVersion === assessment.result.scoringVersion &&
      evidence.screeningLevel === assessment.result.screeningLevel &&
      evidence.safetyStatus === assessment.result.safetyStatus
    )
  })
}

export async function readInitialCheckState(
  accessToken: string,
  purpose: 'INITIAL_CHECK' | 'REASSESSMENT',
  correlationId: string,
): Promise<InitialCheckState> {
  try {
    await careClient.getProfile(accessToken, correlationId)
  } catch (error) {
    if (error instanceof ApiError && error.code === 'PROFILE_NOT_FOUND') {
      return { phase: 'PROFILE_REQUIRED' }
    }
    throw error
  }

  const [disclosure, consents] = await Promise.all([
    careClient.currentPrivacyDisclosure(correlationId),
    careClient.getConsents(accessToken, correlationId),
  ])
  const hasCurrentConsent = consents.decisions.some(
    (decision) =>
      decision.policyVersion === disclosure.version && decision.granted,
  )
  if (!hasCurrentConsent) return { phase: 'CONSENT_REQUIRED' }

  let episode
  try {
    episode = await careClient.currentScreeningEpisode(
      accessToken,
      purpose,
      correlationId,
    )
  } catch (error) {
    if (
      error instanceof ApiError &&
      error.code === 'SCREENING_EPISODE_NOT_FOUND'
    ) {
      return { phase: 'PHQ9' }
    }
    throw error
  }

  if (!episode.phq9AssessmentId || !isUuid(episode.phq9AssessmentId)) {
    // A claimed anonymous GAD-7 can open the episode first; it stays saved while PHQ-9 is answered.
    const gad7 =
      episode.gad7AssessmentId && isUuid(episode.gad7AssessmentId)
        ? await readAssessment(
            accessToken,
            episode.gad7AssessmentId,
            correlationId,
          )
        : null
    return gad7 && gad7.instrument === 'GAD7' && !gad7.voidedAt
      ? { phase: 'PHQ9', gad7 }
      : { phase: 'PHQ9' }
  }

  const phq9 = await readAssessment(
    accessToken,
    episode.phq9AssessmentId,
    correlationId,
  )
  if (!phq9 || phq9.instrument !== 'PHQ9' || phq9.voidedAt) {
    return { phase: 'PHQ9' }
  }

  if (!episode.gad7AssessmentId || !isUuid(episode.gad7AssessmentId)) {
    return { phase: 'GAD7', phq9 }
  }

  const gad7 = await readAssessment(
    accessToken,
    episode.gad7AssessmentId,
    correlationId,
  )
  if (!gad7 || gad7.instrument !== 'GAD7' || gad7.voidedAt) {
    return { phase: 'GAD7', phq9 }
  }

  const pending: InitialCheckState = {
    phase: 'EVALUATION_PENDING',
    phq9,
    gad7,
  }
  if (
    episode.status !== 'COMPLETED' ||
    !episode.presentationEvaluationId ||
    !isUuid(episode.presentationEvaluationId)
  ) {
    return pending
  }

  try {
    const evaluation = await careClient.getSupportEvaluation(
      accessToken,
      episode.presentationEvaluationId,
      {
        phq9AssessmentId: phq9.assessmentId,
        gad7AssessmentId: gad7.assessmentId,
      },
      correlationId,
    )
    if (!evaluationMatchesAssessments(evaluation, phq9, gad7)) {
      throw new Error('Support evaluation evidence does not match assessments.')
    }
    const combinedMeaning = await careClient.getCombinedScreeningMeaning(
      accessToken,
      episode.presentationEvaluationId,
      correlationId,
    )
    return { phase: 'COMPLETED', phq9, gad7, evaluation, combinedMeaning }
  } catch (error) {
    if (!isMissingOwnedResource(error)) throw error
    return pending
  }
}
