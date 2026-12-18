import type {
  AnonymousAssessment,
  AnonymousSession,
  Assessment,
  AssessmentResult,
  AssessmentSubmissionRequest,
  Instrument,
  Questionnaire,
  SafetyStatus,
  ScreeningLevel,
  CareProfile,
  CareProfileUpdate,
  ConsentCollection,
  ConsentDecisionRequest,
  AiProcessingDisclosure,
  AiContextProcessingDisclosure,
  PrivacyDisclosure,
  AssessmentHistoryPage,
  AssessmentProgress,
  AssessmentProgressPoint,
  ScoreDirection,
  ScreeningEpisode,
  AnonymousSessionClaim,
  ScreeningEpisodeEvaluationOutcome,
  SupportEvaluation,
  SupportEvaluationHistoryPage,
  SupportEvaluationRequest,
  SupportEvidence,
  SupportReasonCode,
  SupportTier,
  SafetyDirectoryResponse,
  ReassessmentSelfReport,
  ReassessmentContext,
  ReassessmentSummary,
  ReassessmentSummaryHistoryPage,
} from '@/features/assessment/api/care-contract'
import type {
  ValidationResult,
  ValidationViolation,
} from '@/lib/auth/identity-validation'

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SCREENING_LEVELS = new Set<ScreeningLevel>([
  'MINIMAL',
  'MILD',
  'MODERATE',
  'MODERATELY_SEVERE',
  'SEVERE',
])
const SAFETY_STATUSES = new Set<SafetyStatus>([
  'NEGATIVE_SAFETY_SCREEN',
  'POSITIVE_SAFETY_SCREEN',
  'NOT_APPLICABLE',
])
const INSTRUMENT_MAX_SCORES: Readonly<Record<Instrument, number>> = {
  PHQ9: 27,
  GAD7: 21,
}
const INSTRUMENT_QUESTION_COUNTS: Readonly<Record<Instrument, number>> = {
  PHQ9: 9,
  GAD7: 7,
}
const SCORE_DIRECTIONS = new Set<ScoreDirection>([
  'INCREASED',
  'DECREASED',
  'UNCHANGED',
])
const SCREENING_EPISODE_PURPOSES = new Set(['INITIAL_CHECK', 'REASSESSMENT'])
const SCREENING_EPISODE_STATUSES = new Set([
  'IN_PROGRESS',
  'READY',
  'COMPLETED',
])
const SUPPORT_TIERS = new Set<SupportTier>([
  'SELF_GUIDED_SUPPORT',
  'PROFESSIONAL_SUPPORT_RECOMMENDED',
  'SAFETY_FOLLOW_UP_RECOMMENDED',
])
const SUPPORT_REASON_CODES = new Set<SupportReasonCode>([
  'ALL_SCREENING_LEVELS_MINIMAL_OR_MILD',
  'PHQ9_MODERATE_OR_HIGHER',
  'GAD7_MODERATE_OR_HIGHER',
  'PHQ9_SAFETY_SCREEN_POSITIVE',
])
const SUPPORT_DISCLAIMER =
  'Đây là kết quả sàng lọc triệu chứng, không phải chẩn đoán y khoa. MentalBridge không cung cấp dịch vụ ứng cứu khẩn cấp, không giám sát con người 24/7 và không tự động liên hệ bên thứ ba.'

const FORBIDDEN_PROGRESS_FIELDS = new Set([
  'answers',
  'rawAnswers',
  'safetyItemPositive',
  'safetyStatus',
  'safetyPolicyVersion',
  'consent',
  'profile',
])
const DURATION_PATTERN =
  /^PT(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d{1,9})?)S)?$/
const RFC3339_DATE_TIME_PATTERN =
  /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])[Tt]([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(?:\.(\d{1,9}))?([Zz]|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/
const NANOSECONDS_PER_MILLISECOND = 1_000_000

type PreciseMilliseconds = Readonly<{
  milliseconds: number
  subMillisecondNanoseconds: number
}>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

const AREA_WORDING_CONSTANT = 'Cơ sở trong khu vực đã chọn' as const
// Only a lookup by the device position may say "gần" (ADR 0055).
const NEAR_WORDING_CONSTANT = 'Cơ sở gần vị trí bạn chia sẻ' as const
const SAFETY_GUIDANCE_CONSTANT =
  'Nếu bạn cảm thấy mình không an toàn hoặc có nguy cơ gây hại cho bản thân, hãy chủ động liên hệ dịch vụ khẩn cấp hoặc cơ sở y tế phù hợp tại khu vực của bạn.' as const
const LIMITATION_CONSTANT =
  'MentalBridge không cung cấp dịch vụ ứng cứu khẩn cấp, không giám sát con người 24/7 và không tự động liên hệ bên thứ ba.' as const

// States that must never carry directory entries in the response.
const EMPTY_ENTRY_STATES = new Set(['EMPTY', 'INVALID_AREA', 'UNAVAILABLE'])

const inRange = (value: unknown, max: number) =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= -max &&
  value <= max

export function parseSafetyDirectory(
  value: unknown,
): SafetyDirectoryResponse | null {
  if (!isRecord(value)) return null
  const states = new Set(['RESULTS', 'EMPTY', 'INVALID_AREA', 'UNAVAILABLE'])
  const triggers = new Set(['POSITIVE_ITEM_9', 'HELP_NOW'])
  const state = String(value.state)
  if (
    !triggers.has(String(value.trigger)) ||
    !states.has(state) ||
    // Enforce the exact approved constant — rejects any "nearest" or other
    // deviation that would violate ADR 0018 / MB-554.
    (value.areaWording !== AREA_WORDING_CONSTANT &&
      value.areaWording !== NEAR_WORDING_CONSTANT) ||
    value.safetyGuidance !== SAFETY_GUIDANCE_CONSTANT ||
    value.limitation !== LIMITATION_CONSTANT ||
    !Array.isArray(value.entries)
  )
    return null

  // State-entry consistency: non-RESULTS states must not carry entries.
  if (EMPTY_ENTRY_STATES.has(state) && value.entries.length > 0) return null

  const entries = value.entries.filter(
    (entry): entry is SafetyDirectoryResponse['entries'][number] => {
      if (!isRecord(entry)) return false
      return (
        typeof entry.directoryEntryId === 'string' &&
        typeof entry.name === 'string' &&
        (entry.type === 'FACILITY' || entry.type === 'HOTLINE') &&
        typeof entry.phone === 'string' &&
        (entry.address === null || typeof entry.address === 'string') &&
        Array.isArray(entry.coverage) &&
        typeof entry.sourceName === 'string' &&
        typeof entry.sourceReference === 'string' &&
        typeof entry.reviewedAt === 'string' &&
        typeof entry.verifiedAt === 'string' &&
        (entry.distanceKm === undefined ||
          entry.distanceKm === null ||
          (typeof entry.distanceKm === 'number' &&
            Number.isFinite(entry.distanceKm) &&
            entry.distanceKm >= 0)) &&
        (entry.location === undefined ||
          entry.location === null ||
          (isRecord(entry.location) &&
            inRange(entry.location.latitude, 90) &&
            inRange(entry.location.longitude, 180)))
      )
    },
  )
  if (entries.length !== value.entries.length || entries.length > 100)
    return null
  return {
    trigger: value.trigger as SafetyDirectoryResponse['trigger'],
    state: value.state as SafetyDirectoryResponse['state'],
    areaWording: value.areaWording as SafetyDirectoryResponse['areaWording'],
    safetyGuidance: SAFETY_GUIDANCE_CONSTANT,
    limitation: LIMITATION_CONSTANT,
    entries,
  }
}

function parseRfc3339Instant(value: unknown): PreciseMilliseconds | null {
  if (typeof value !== 'string') return null
  const match = RFC3339_DATE_TIME_PATTERN.exec(value)
  if (!match) return null

  const [, year, month, day, hour, minute, second, fraction = '', zone] = match
  const local = new Date(0)
  local.setUTCFullYear(Number(year), Number(month) - 1, Number(day))
  local.setUTCHours(Number(hour), Number(minute), Number(second), 0)
  if (
    local.getUTCFullYear() !== Number(year) ||
    local.getUTCMonth() !== Number(month) - 1 ||
    local.getUTCDate() !== Number(day) ||
    local.getUTCHours() !== Number(hour) ||
    local.getUTCMinutes() !== Number(minute) ||
    local.getUTCSeconds() !== Number(second)
  ) {
    return null
  }

  let offsetMinutes = 0
  if (zone.toUpperCase() !== 'Z') {
    const sign = zone.startsWith('+') ? 1 : -1
    offsetMinutes =
      sign * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(4, 6)))
  }
  const epochMilliseconds = local.getTime() - offsetMinutes * 60_000
  if (!Number.isSafeInteger(epochMilliseconds)) return null

  const fractionNanoseconds = Number(fraction.padEnd(9, '0'))
  return {
    milliseconds:
      epochMilliseconds +
      Math.floor(fractionNanoseconds / NANOSECONDS_PER_MILLISECOND),
    subMillisecondNanoseconds:
      fractionNanoseconds % NANOSECONDS_PER_MILLISECOND,
  }
}

function isDateTime(value: unknown): value is string {
  return parseRfc3339Instant(value) !== null
}

function parseDuration(value: unknown): PreciseMilliseconds | null {
  if (typeof value !== 'string') return null
  const match = DURATION_PATTERN.exec(value)
  if (!match) return null

  const [, hours = '0', minutes = '0', secondsWithFraction = '0'] = match
  const [seconds, fraction = ''] = secondsWithFraction.split('.')
  const wholeMilliseconds =
    Number(hours) * 3_600_000 +
    Number(minutes) * 60_000 +
    Number(seconds) * 1_000
  const fractionNanoseconds = Number(fraction.padEnd(9, '0'))
  const milliseconds =
    wholeMilliseconds +
    Math.floor(fractionNanoseconds / NANOSECONDS_PER_MILLISECOND)
  if (!Number.isSafeInteger(milliseconds)) return null

  return {
    milliseconds,
    subMillisecondNanoseconds:
      fractionNanoseconds % NANOSECONDS_PER_MILLISECOND,
  }
}

function isOptionalString(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || typeof value === 'string'
}

export function parseProfile(value: unknown): CareProfile | null {
  if (
    !isRecord(value) ||
    !isUuid(value.accountId) ||
    typeof value.displayName !== 'string' ||
    !isOptionalString(value.dateOfBirth) ||
    !isOptionalString(value.gender) ||
    typeof value.locale !== 'string' ||
    typeof value.timezone !== 'string' ||
    typeof value.reminderEnabled !== 'boolean' ||
    !isDateTime(value.createdAt) ||
    !isDateTime(value.updatedAt) ||
    !Number.isInteger(value.version) ||
    Number(value.version) < 0
  )
    return null
  return value as CareProfile
}

export function parseProfileUpdate(value: unknown): CareProfileUpdate | null {
  const result = validateProfileUpdate(value)
  return result.success ? result.value : null
}

export function validateProfileUpdate(
  value: unknown,
  today = new Date(),
): ValidationResult<CareProfileUpdate> {
  if (!isRecord(value)) {
    return {
      success: false,
      violations: [{ field: 'body', code: 'INVALID_TYPE' }],
    }
  }

  const violations: ValidationViolation[] = []
  const allowedKeys = new Set([
    'displayName',
    'dateOfBirth',
    'gender',
    'locale',
    'timezone',
    'reminderEnabled',
  ])
  if (Object.keys(value).some((key) => !allowedKeys.has(key))) {
    violations.push({ field: 'body', code: 'UNKNOWN_FIELD' })
  }
  if (
    typeof value.displayName !== 'string' ||
    value.displayName.trim().length < 1 ||
    value.displayName.length > 120
  ) {
    violations.push({ field: 'displayName', code: 'INVALID_LENGTH' })
  }
  if (
    value.gender !== undefined &&
    value.gender !== null &&
    (typeof value.gender !== 'string' || value.gender.length > 32)
  ) {
    violations.push({ field: 'gender', code: 'INVALID_LENGTH' })
  }
  if (value.locale !== undefined && value.locale !== 'vi-VN') {
    violations.push({ field: 'locale', code: 'INVALID_VALUE' })
  }
  if (value.timezone !== undefined && value.timezone !== 'Asia/Ho_Chi_Minh') {
    violations.push({ field: 'timezone', code: 'INVALID_VALUE' })
  }
  if (value.reminderEnabled !== undefined && value.reminderEnabled !== false) {
    violations.push({ field: 'reminderEnabled', code: 'INVALID_VALUE' })
  }

  let dateOfBirth: string | null | undefined
  if (value.dateOfBirth === undefined || value.dateOfBirth === null) {
    dateOfBirth = value.dateOfBirth
  } else if (
    typeof value.dateOfBirth !== 'string' ||
    parseIsoDate(value.dateOfBirth) === null
  ) {
    violations.push({ field: 'dateOfBirth', code: 'INVALID_DATE' })
  } else {
    dateOfBirth = value.dateOfBirth
    const birth = parseIsoDate(value.dateOfBirth)
    const current = utcDateParts(today)
    if (birth && compareDateParts(birth, current) > 0) {
      violations.push({
        field: 'dateOfBirth',
        code: 'DATE_OF_BIRTH_IN_FUTURE',
      })
    } else if (
      birth &&
      compareDateParts(eighteenthBirthday(birth), current) > 0
    ) {
      violations.push({ field: 'dateOfBirth', code: 'MINIMUM_AGE_NOT_MET' })
    }
  }

  if (violations.length > 0) return { success: false, violations }

  return {
    success: true,
    value: {
      displayName: (value.displayName as string).trim(),
      ...(dateOfBirth === undefined ? {} : { dateOfBirth }),
      ...(value.gender === undefined
        ? {}
        : { gender: value.gender as string | null }),
    },
  }
}

type DateParts = Readonly<{ year: number; month: number; day: number }>

function parseIsoDate(value: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const [, yearText, monthText, dayText] = match
  const result = {
    year: Number(yearText),
    month: Number(monthText),
    day: Number(dayText),
  }
  const date = new Date(Date.UTC(result.year, result.month - 1, result.day))
  return date.getUTCFullYear() === result.year &&
    date.getUTCMonth() === result.month - 1 &&
    date.getUTCDate() === result.day
    ? result
    : null
}

function utcDateParts(value: Date): DateParts {
  return {
    year: value.getUTCFullYear(),
    month: value.getUTCMonth() + 1,
    day: value.getUTCDate(),
  }
}

function eighteenthBirthday(birth: DateParts): DateParts {
  const year = birth.year + 18
  const lastDay = new Date(Date.UTC(year, birth.month, 0)).getUTCDate()
  return { year, month: birth.month, day: Math.min(birth.day, lastDay) }
}

function compareDateParts(left: DateParts, right: DateParts) {
  return (
    left.year - right.year || left.month - right.month || left.day - right.day
  )
}

export function parsePrivacyDisclosure(
  value: unknown,
): PrivacyDisclosure | null {
  if (
    !isRecord(value) ||
    value.consentType !== 'PRIVACY_POLICY' ||
    value.version !== 'privacy-capstone-v3' ||
    value.locale !== 'vi-VN' ||
    typeof value.title !== 'string' ||
    typeof value.content !== 'string' ||
    value.capstoneOnly !== true
  )
    return null
  return value as PrivacyDisclosure
}

export function parseAiProcessingDisclosure(
  value: unknown,
): AiProcessingDisclosure | null {
  if (
    !isRecord(value) ||
    value.consentType !== 'AI_PROCESSING' ||
    value.version !== 'ai-processing-capstone-v2' ||
    value.locale !== 'vi-VN' ||
    typeof value.title !== 'string' ||
    value.title.length < 1 ||
    value.title.length > 160 ||
    typeof value.content !== 'string' ||
    value.content.length < 1 ||
    value.content.length > 4000 ||
    value.capstoneOnly !== true
  )
    return null
  return value as AiProcessingDisclosure
}

export function parseAiContextProcessingDisclosure(
  value: unknown,
): AiContextProcessingDisclosure | null {
  if (
    !isRecord(value) ||
    value.consentType !== 'AI_CONTEXT_PROCESSING' ||
    value.version !== 'ai-context-processing-capstone-v1' ||
    value.locale !== 'vi-VN' ||
    typeof value.title !== 'string' ||
    value.title.length < 1 ||
    value.title.length > 160 ||
    typeof value.content !== 'string' ||
    value.content.length < 1 ||
    value.content.length > 4000 ||
    value.capstoneOnly !== true
  )
    return null
  return value as AiContextProcessingDisclosure
}

function parseConsentDecision(value: unknown) {
  if (
    !isRecord(value) ||
    !isUuid(value.decisionId) ||
    !['PRIVACY_POLICY', 'AI_PROCESSING', 'AI_CONTEXT_PROCESSING'].includes(
      String(value.consentType),
    ) ||
    typeof value.policyVersion !== 'string' ||
    value.policyVersion.length < 1 ||
    value.policyVersion.length > 64 ||
    typeof value.granted !== 'boolean' ||
    !isDateTime(value.decidedAt)
  )
    return null
  return value
}

export function parseConsentCollection(
  value: unknown,
): ConsentCollection | null {
  if (
    !isRecord(value) ||
    !Array.isArray(value.decisions) ||
    value.decisions.length > 3 ||
    value.decisions.some((item) => !parseConsentDecision(item))
  )
    return null
  return value as ConsentCollection
}

export function parseConsentRequest(
  value: unknown,
): ConsentDecisionRequest | null {
  if (
    !isRecord(value) ||
    Object.keys(value).some(
      (key) => !['consentType', 'policyVersion', 'granted'].includes(key),
    ) ||
    !(
      (value.consentType === 'PRIVACY_POLICY' &&
        value.policyVersion === 'privacy-capstone-v3') ||
      (value.consentType === 'AI_PROCESSING' &&
        value.policyVersion === 'ai-processing-capstone-v2') ||
      (value.consentType === 'AI_CONTEXT_PROCESSING' &&
        value.policyVersion === 'ai-context-processing-capstone-v1')
    ) ||
    typeof value.granted !== 'boolean'
  )
    return null
  return value as ConsentDecisionRequest
}

function isInstrument(value: unknown): value is Instrument {
  return value === 'PHQ9' || value === 'GAD7'
}

export function parseQuestionnaire(value: unknown): Questionnaire | null {
  if (!isRecord(value)) return null
  if (
    !isUuid(value.definitionId) ||
    !isInstrument(value.instrument) ||
    typeof value.version !== 'string' ||
    typeof value.locale !== 'string' ||
    typeof value.title !== 'string' ||
    !Number.isInteger(value.referencePeriodDays) ||
    typeof value.scoringVersion !== 'string' ||
    value.scoringVersion.length < 1 ||
    !Array.isArray(value.responseOptions) ||
    value.responseOptions.length !== 4 ||
    !Array.isArray(value.questions) ||
    value.questions.length !== INSTRUMENT_QUESTION_COUNTS[value.instrument] ||
    !Array.isArray(value.scoreBands) ||
    value.scoreBands.length < 1
  ) {
    return null
  }

  const responseOptions = value.responseOptions.map((option) => {
    if (
      !isRecord(option) ||
      !Number.isInteger(option.value) ||
      Number(option.value) < 0 ||
      Number(option.value) > 3 ||
      typeof option.label !== 'string' ||
      option.label.length < 1
    ) {
      return null
    }
    return { value: Number(option.value), label: option.label }
  })
  const questions = value.questions.map((question) => {
    if (
      !isRecord(question) ||
      !isUuid(question.questionId) ||
      !Number.isInteger(question.itemNumber) ||
      Number(question.itemNumber) < 1 ||
      typeof question.prompt !== 'string' ||
      question.prompt.length < 1
    ) {
      return null
    }
    return {
      questionId: question.questionId,
      itemNumber: Number(question.itemNumber),
      prompt: question.prompt,
    }
  })
  const scoreBands = value.scoreBands.map((band) => {
    if (
      !isRecord(band) ||
      !SCREENING_LEVELS.has(band.screeningLevel as ScreeningLevel) ||
      !Number.isInteger(band.minimumScore) ||
      !Number.isInteger(band.maximumScore) ||
      Number(band.minimumScore) < 0 ||
      Number(band.maximumScore) < Number(band.minimumScore)
    ) {
      return null
    }
    return {
      screeningLevel: band.screeningLevel as ScreeningLevel,
      minimumScore: Number(band.minimumScore),
      maximumScore: Number(band.maximumScore),
    }
  })

  if (responseOptions.some((option) => option === null)) return null
  if (questions.some((question) => question === null)) return null
  if (scoreBands.some((band) => band === null)) return null
  if (
    responseOptions
      .map((option) => option?.value)
      .toSorted((left, right) => Number(left) - Number(right))
      .join(',') !== '0,1,2,3'
  ) {
    return null
  }
  if (
    new Set(questions.map((question) => question?.questionId)).size !==
      questions.length ||
    new Set(questions.map((question) => question?.itemNumber)).size !==
      questions.length
  ) {
    return null
  }
  const sortedQuestions = (questions as Questionnaire['questions']).toSorted(
    (left, right) => left.itemNumber - right.itemNumber,
  )
  if (
    sortedQuestions.some((question, index) => question.itemNumber !== index + 1)
  ) {
    return null
  }
  const sortedBands = (scoreBands as Questionnaire['scoreBands']).toSorted(
    (left, right) => left.minimumScore - right.minimumScore,
  )
  if (
    new Set(sortedBands.map((band) => band.screeningLevel)).size !==
      sortedBands.length ||
    sortedBands[0]?.minimumScore !== 0 ||
    sortedBands.at(-1)?.maximumScore !==
      INSTRUMENT_MAX_SCORES[value.instrument] ||
    sortedBands.some(
      (band, index) =>
        index > 0 &&
        band.minimumScore !== sortedBands[index - 1].maximumScore + 1,
    )
  ) {
    return null
  }

  return {
    definitionId: value.definitionId,
    instrument: value.instrument,
    version: value.version,
    locale: value.locale,
    title: value.title,
    referencePeriodDays: Number(value.referencePeriodDays),
    scoringVersion: value.scoringVersion,
    responseOptions: responseOptions as Questionnaire['responseOptions'],
    questions: sortedQuestions,
    scoreBands: sortedBands,
  }
}

export function parseAnonymousSession(value: unknown): AnonymousSession | null {
  if (
    !isRecord(value) ||
    !isUuid(value.sessionId) ||
    typeof value.sessionToken !== 'string' ||
    value.sessionToken.length < 43 ||
    !isDateTime(value.expiresAt)
  ) {
    return null
  }

  return {
    sessionId: value.sessionId,
    sessionToken: value.sessionToken,
    expiresAt: value.expiresAt,
  }
}

function parseResult(
  value: unknown,
  instrument: Instrument,
): AssessmentResult | null {
  if (
    !isRecord(value) ||
    !Number.isInteger(value.totalScore) ||
    Number(value.totalScore) < 0 ||
    Number(value.totalScore) > INSTRUMENT_MAX_SCORES[instrument] ||
    !SCREENING_LEVELS.has(value.screeningLevel as ScreeningLevel) ||
    typeof value.scoringVersion !== 'string' ||
    !SAFETY_STATUSES.has(value.safetyStatus as SafetyStatus) ||
    value.disclaimerCode !== 'SCREENING_NOT_DIAGNOSIS'
  ) {
    return null
  }

  const safetyStatus = value.safetyStatus as SafetyStatus
  const hasValidSafetyProvenance =
    instrument === 'PHQ9'
      ? safetyStatus !== 'NOT_APPLICABLE' &&
        typeof value.safetyPolicyVersion === 'string' &&
        value.safetyPolicyVersion.length > 0
      : safetyStatus === 'NOT_APPLICABLE' && value.safetyPolicyVersion === null
  if (!hasValidSafetyProvenance) return null

  return {
    totalScore: Number(value.totalScore),
    screeningLevel: value.screeningLevel as ScreeningLevel,
    scoringVersion: value.scoringVersion,
    safetyStatus,
    safetyPolicyVersion: value.safetyPolicyVersion as string | null,
    disclaimerCode: 'SCREENING_NOT_DIAGNOSIS',
  }
}

function parseAssessmentBase(value: unknown) {
  if (!isRecord(value)) return null
  if (!isInstrument(value.instrument)) return null
  const result = parseResult(value.result, value.instrument)

  if (
    !isUuid(value.assessmentId) ||
    !isUuid(value.questionnaireDefinitionId) ||
    typeof value.questionnaireVersion !== 'string' ||
    typeof value.privacyPolicyVersion !== 'string' ||
    !isDateTime(value.submittedAt) ||
    (value.voidedAt !== undefined &&
      value.voidedAt !== null &&
      !isDateTime(value.voidedAt)) ||
    !result
  ) {
    return null
  }

  return {
    assessmentId: value.assessmentId,
    questionnaireDefinitionId: value.questionnaireDefinitionId,
    instrument: value.instrument,
    questionnaireVersion: value.questionnaireVersion,
    privacyPolicyVersion: value.privacyPolicyVersion,
    submittedAt: value.submittedAt,
    ...(value.voidedAt === undefined ? {} : { voidedAt: value.voidedAt }),
    result,
  }
}

export function parseAssessment(value: unknown): Assessment | null {
  return parseAssessmentBase(value)
}

export function parseSupportEvaluationRequest(
  value: unknown,
): SupportEvaluationRequest | null {
  if (
    !isRecord(value) ||
    Object.keys(value).some(
      (key) => !['phq9AssessmentId', 'gad7AssessmentId'].includes(key),
    ) ||
    !isUuid(value.phq9AssessmentId) ||
    !isUuid(value.gad7AssessmentId) ||
    value.phq9AssessmentId.toLowerCase() ===
      value.gad7AssessmentId.toLowerCase()
  ) {
    return null
  }
  return {
    phq9AssessmentId: value.phq9AssessmentId,
    gad7AssessmentId: value.gad7AssessmentId,
  }
}

function isBoundedText(value: unknown, maximum: number): value is string {
  return (
    typeof value === 'string' && value.length >= 1 && value.length <= maximum
  )
}

function parseSupportEvidence(value: unknown): SupportEvidence | null {
  if (
    !isRecord(value) ||
    !isUuid(value.assessmentId) ||
    !isInstrument(value.instrument) ||
    !isBoundedText(value.questionnaireVersion, 32) ||
    !isBoundedText(value.scoringVersion, 32) ||
    !SCREENING_LEVELS.has(value.screeningLevel as ScreeningLevel) ||
    !SAFETY_STATUSES.has(value.safetyStatus as SafetyStatus) ||
    !isRecord(value.meaning) ||
    !isBoundedText(value.meaning.meaningCode, 64) ||
    !/^[A-Z0-9_]+$/.test(value.meaning.meaningCode) ||
    !isBoundedText(value.meaning.contentVersion, 64) ||
    value.meaning.referencePeriodDays !== 14 ||
    !isBoundedText(value.meaning.text, 1000) ||
    !isBoundedText(value.meaning.limitation, 1000)
  ) {
    return null
  }

  const safetyStatus = value.safetyStatus as SafetyStatus
  if (
    (value.instrument === 'PHQ9' && safetyStatus === 'NOT_APPLICABLE') ||
    (value.instrument === 'GAD7' && safetyStatus !== 'NOT_APPLICABLE')
  ) {
    return null
  }

  return {
    assessmentId: value.assessmentId,
    instrument: value.instrument,
    questionnaireVersion: value.questionnaireVersion,
    scoringVersion: value.scoringVersion,
    screeningLevel: value.screeningLevel as ScreeningLevel,
    safetyStatus,
    meaning: {
      meaningCode: value.meaning.meaningCode,
      contentVersion: value.meaning.contentVersion,
      referencePeriodDays: 14,
      text: value.meaning.text,
      limitation: value.meaning.limitation,
    },
  }
}

export function parseSupportEvaluation(
  value: unknown,
  expected?: SupportEvaluationRequest,
): SupportEvaluation | null {
  if (
    !isRecord(value) ||
    !isUuid(value.supportEvaluationId) ||
    value.policyVersion !== 'mb-support-routing-capstone-v1' ||
    !isDateTime(value.evaluatedAt) ||
    !SUPPORT_TIERS.has(value.supportTier as SupportTier) ||
    !Array.isArray(value.reasonCodes) ||
    value.reasonCodes.length < 1 ||
    value.reasonCodes.length > 2 ||
    value.reasonCodes.some(
      (reason) => !SUPPORT_REASON_CODES.has(reason as SupportReasonCode),
    ) ||
    new Set(value.reasonCodes).size !== value.reasonCodes.length ||
    !Array.isArray(value.evidence) ||
    value.evidence.length !== 2 ||
    !isRecord(value.nextStep) ||
    !isBoundedText(value.nextStep.code, 64) ||
    !/^[A-Z0-9_]+$/.test(value.nextStep.code) ||
    !isBoundedText(value.nextStep.contentVersion, 64) ||
    !isBoundedText(value.nextStep.text, 1000) ||
    !isBoundedText(value.nextStep.boundary, 1000) ||
    value.disclaimerCode !== 'SCREENING_NOT_DIAGNOSIS' ||
    value.disclaimer !== SUPPORT_DISCLAIMER
  ) {
    return null
  }

  const evidence = value.evidence.map(parseSupportEvidence)
  if (evidence.some((item) => item === null)) return null
  const typedEvidence = evidence as [SupportEvidence, SupportEvidence]
  const phq9 = typedEvidence.find((item) => item.instrument === 'PHQ9')
  const gad7 = typedEvidence.find((item) => item.instrument === 'GAD7')
  if (
    !phq9 ||
    !gad7 ||
    (expected &&
      (phq9.assessmentId.toLowerCase() !==
        expected.phq9AssessmentId.toLowerCase() ||
        gad7.assessmentId.toLowerCase() !==
          expected.gad7AssessmentId.toLowerCase()))
  ) {
    return null
  }

  const supportTier = value.supportTier as SupportTier
  const safetyGuidance = isBoundedText(value.safetyGuidance, 1000)
    ? value.safetyGuidance
    : null
  if (
    (supportTier === 'SAFETY_FOLLOW_UP_RECOMMENDED' && !safetyGuidance) ||
    (supportTier !== 'SAFETY_FOLLOW_UP_RECOMMENDED' &&
      value.safetyGuidance !== null)
  ) {
    return null
  }

  return {
    supportEvaluationId: value.supportEvaluationId,
    policyVersion: 'mb-support-routing-capstone-v1',
    evaluatedAt: value.evaluatedAt,
    supportTier,
    reasonCodes: value.reasonCodes as SupportReasonCode[],
    evidence: typedEvidence,
    nextStep: {
      code: value.nextStep.code,
      contentVersion: value.nextStep.contentVersion,
      text: value.nextStep.text,
      boundary: value.nextStep.boundary,
    },
    safetyGuidance,
    disclaimerCode: 'SCREENING_NOT_DIAGNOSIS',
    disclaimer: SUPPORT_DISCLAIMER,
  }
}

export function parseScreeningEpisode(value: unknown): ScreeningEpisode | null {
  if (
    !isRecord(value) ||
    !isUuid(value.episodeId) ||
    !SCREENING_EPISODE_PURPOSES.has(String(value.purpose)) ||
    !SCREENING_EPISODE_STATUSES.has(String(value.status)) ||
    (value.phq9AssessmentId !== null &&
      value.phq9AssessmentId !== undefined &&
      !isUuid(value.phq9AssessmentId)) ||
    (value.gad7AssessmentId !== null &&
      value.gad7AssessmentId !== undefined &&
      !isUuid(value.gad7AssessmentId)) ||
    (value.supportEvaluationId !== null &&
      value.supportEvaluationId !== undefined &&
      !isUuid(value.supportEvaluationId)) ||
    (value.presentationEvaluationId !== null &&
      value.presentationEvaluationId !== undefined &&
      !isUuid(value.presentationEvaluationId)) ||
    !isDateTime(value.createdAt) ||
    !isDateTime(value.updatedAt) ||
    (value.completedAt !== null &&
      value.completedAt !== undefined &&
      !isDateTime(value.completedAt)) ||
    !Number.isInteger(value.version) ||
    Number(value.version) < 0
  ) {
    return null
  }

  return value as ScreeningEpisode
}

export function parseAnonymousSessionClaim(
  value: unknown,
): AnonymousSessionClaim | null {
  if (
    !isRecord(value) ||
    (value.status !== 'CLAIMED' && value.status !== 'PROFILE_REQUIRED') ||
    typeof value.profileExists !== 'boolean' ||
    !Array.isArray(value.assessments) ||
    value.assessments.length > 2 ||
    value.assessments.some((item) => parseAssessment(item) === null) ||
    // Care sends an explicit null with PROFILE_REQUIRED, when nothing was saved yet.
    (value.screeningEpisode !== undefined &&
      value.screeningEpisode !== null &&
      parseScreeningEpisode(value.screeningEpisode) === null)
  ) {
    return null
  }

  return value as AnonymousSessionClaim
}

export function parseScreeningEpisodeEvaluationOutcome(
  value: unknown,
): ScreeningEpisodeEvaluationOutcome | null {
  if (!isRecord(value)) return null
  const episode = parseScreeningEpisode(value.episode)
  if (!episode?.phq9AssessmentId || !episode.gad7AssessmentId) return null
  const presentationEvaluation = parseSupportEvaluation(
    value.presentationEvaluation,
    {
      phq9AssessmentId: episode.phq9AssessmentId,
      gad7AssessmentId: episode.gad7AssessmentId,
    },
  )
  if (!presentationEvaluation) return null
  return { episode, presentationEvaluation }
}

export function parseSupportEvaluationHistory(
  value: unknown,
): SupportEvaluationHistoryPage | null {
  if (
    !isRecord(value) ||
    !Array.isArray(value.items) ||
    value.items.length > 50 ||
    typeof value.hasMore !== 'boolean' ||
    (value.nextCursor !== undefined &&
      value.nextCursor !== null &&
      (typeof value.nextCursor !== 'string' ||
        value.nextCursor.length < 1 ||
        value.nextCursor.length > 256))
  )
    return null
  const items = value.items.map((item) => parseSupportEvaluation(item))
  if (items.some((item) => item === null)) return null
  return {
    items: items as SupportEvaluationHistoryPage['items'],
    nextCursor: value.nextCursor as string | null | undefined,
    hasMore: value.hasMore,
  }
}

export function parseAnonymousAssessment(
  value: unknown,
): AnonymousAssessment | null {
  const base = parseAssessmentBase(value)
  if (!base || !isRecord(value) || !isDateTime(value.expiresAt)) return null
  return { ...base, expiresAt: value.expiresAt }
}

export function parseSubmission(
  value: unknown,
): AssessmentSubmissionRequest | null {
  if (
    !isRecord(value) ||
    !isUuid(value.questionnaireDefinitionId) ||
    value.privacyPolicyVersion !== 'privacy-capstone-v3' ||
    value.privacyDisclosureAcknowledged !== true
  )
    return null
  const keys = Object.keys(value)
  if (
    keys.some(
      (key) =>
        ![
          'questionnaireDefinitionId',
          'privacyPolicyVersion',
          'privacyDisclosureAcknowledged',
          'answers',
        ].includes(key),
    )
  ) {
    return null
  }
  if (
    !Array.isArray(value.answers) ||
    value.answers.length < 1 ||
    value.answers.length > 32
  ) {
    return null
  }

  const answers = value.answers.map((answer) => {
    if (
      !isRecord(answer) ||
      Object.keys(answer).some(
        (key) => !['questionId', 'value'].includes(key),
      ) ||
      !isUuid(answer.questionId) ||
      !Number.isInteger(answer.value) ||
      Number(answer.value) < 0 ||
      Number(answer.value) > 3
    ) {
      return null
    }
    return { questionId: answer.questionId, value: Number(answer.value) }
  })

  if (
    answers.some((answer) => answer === null) ||
    new Set(answers.map((answer) => answer?.questionId)).size !== answers.length
  ) {
    return null
  }

  return {
    questionnaireDefinitionId: value.questionnaireDefinitionId,
    privacyPolicyVersion: 'privacy-capstone-v3',
    privacyDisclosureAcknowledged: true,
    answers: answers as AssessmentSubmissionRequest['answers'],
  }
}

export function parseAssessmentHistory(
  value: unknown,
): AssessmentHistoryPage | null {
  if (
    !isRecord(value) ||
    !Array.isArray(value.items) ||
    typeof value.hasMore !== 'boolean' ||
    (value.nextCursor !== undefined &&
      value.nextCursor !== null &&
      typeof value.nextCursor !== 'string')
  )
    return null
  const items = value.items.map(parseAssessment)
  if (items.some((item) => item === null)) return null
  return {
    items: items as AssessmentHistoryPage['items'],
    nextCursor: value.nextCursor as string | null | undefined,
    hasMore: value.hasMore,
  }
}

function parseProgressPoint(
  value: unknown,
  instrument: Instrument,
): AssessmentProgressPoint | null {
  if (
    !isRecord(value) ||
    Object.keys(value).some((key) => FORBIDDEN_PROGRESS_FIELDS.has(key)) ||
    !isUuid(value.assessmentId) ||
    typeof value.questionnaireVersion !== 'string' ||
    value.questionnaireVersion.length < 1 ||
    value.questionnaireVersion.length > 32 ||
    !isDateTime(value.submittedAt) ||
    !Number.isInteger(value.totalScore) ||
    Number(value.totalScore) < 0 ||
    Number(value.totalScore) > INSTRUMENT_MAX_SCORES[instrument] ||
    !SCREENING_LEVELS.has(value.screeningLevel as ScreeningLevel)
  )
    return null
  return {
    assessmentId: value.assessmentId,
    questionnaireVersion: value.questionnaireVersion,
    submittedAt: value.submittedAt,
    totalScore: Number(value.totalScore),
    screeningLevel: value.screeningLevel as ScreeningLevel,
  }
}

export function parseAssessmentProgress(
  value: unknown,
  expectedAssessmentId: string,
): AssessmentProgress | null {
  if (
    !isRecord(value) ||
    !isUuid(expectedAssessmentId) ||
    Object.keys(value).some((key) => FORBIDDEN_PROGRESS_FIELDS.has(key))
  )
    return null

  if (!isInstrument(value.instrument)) return null
  const previous = parseProgressPoint(value.previous, value.instrument)
  const current = parseProgressPoint(value.current, value.instrument)
  if (
    typeof value.scoringVersion !== 'string' ||
    value.scoringVersion.length < 1 ||
    value.scoringVersion.length > 32 ||
    !previous ||
    !current ||
    previous.assessmentId.toLowerCase() ===
      current.assessmentId.toLowerCase() ||
    current.assessmentId.toLowerCase() !== expectedAssessmentId.toLowerCase() ||
    !Number.isInteger(value.rawDelta) ||
    Number(value.rawDelta) < -INSTRUMENT_MAX_SCORES[value.instrument] ||
    Number(value.rawDelta) > INSTRUMENT_MAX_SCORES[value.instrument] ||
    !SCORE_DIRECTIONS.has(value.scoreDirection as ScoreDirection) ||
    !isRecord(value.bandTransition) ||
    Object.keys(value.bandTransition).some((key) =>
      FORBIDDEN_PROGRESS_FIELDS.has(key),
    ) ||
    !SCREENING_LEVELS.has(value.bandTransition.previous as ScreeningLevel) ||
    !SCREENING_LEVELS.has(value.bandTransition.current as ScreeningLevel) ||
    typeof value.elapsedDuration !== 'string'
  )
    return null

  const rawDelta = current.totalScore - previous.totalScore
  const direction: ScoreDirection =
    rawDelta > 0 ? 'INCREASED' : rawDelta < 0 ? 'DECREASED' : 'UNCHANGED'
  const previousSubmittedAt = parseRfc3339Instant(previous.submittedAt)
  const currentSubmittedAt = parseRfc3339Instant(current.submittedAt)
  const elapsedDuration = parseDuration(value.elapsedDuration)
  if (
    previousSubmittedAt === null ||
    currentSubmittedAt === null ||
    elapsedDuration === null
  )
    return null

  let calculatedMilliseconds =
    currentSubmittedAt.milliseconds - previousSubmittedAt.milliseconds
  let calculatedSubMillisecondNanoseconds =
    currentSubmittedAt.subMillisecondNanoseconds -
    previousSubmittedAt.subMillisecondNanoseconds
  if (calculatedSubMillisecondNanoseconds < 0) {
    calculatedMilliseconds -= 1
    calculatedSubMillisecondNanoseconds += NANOSECONDS_PER_MILLISECOND
  }
  if (
    value.rawDelta !== rawDelta ||
    value.scoreDirection !== direction ||
    value.bandTransition.previous !== previous.screeningLevel ||
    value.bandTransition.current !== current.screeningLevel ||
    calculatedMilliseconds < 0 ||
    elapsedDuration.milliseconds !== calculatedMilliseconds ||
    elapsedDuration.subMillisecondNanoseconds !==
      calculatedSubMillisecondNanoseconds
  )
    return null

  return {
    instrument: value.instrument,
    scoringVersion: value.scoringVersion,
    previous,
    current,
    rawDelta,
    scoreDirection: direction,
    bandTransition: {
      previous: previous.screeningLevel,
      current: current.screeningLevel,
    },
    elapsedDuration: value.elapsedDuration,
  }
}

export function isCareIdempotencyKey(value: string | null): value is string {
  return (
    value !== null &&
    value.length >= 16 &&
    value.length <= 128 &&
    /^[!-~]+$/.test(value)
  )
}

const REASSESSMENT_EXPERIENCES = new Set([
  'BETTER',
  'ABOUT_THE_SAME',
  'MORE_DIFFICULT',
  'UNSURE',
])

function isNullableBoundedText(value: unknown) {
  return (
    value === null ||
    (typeof value === 'string' && value.length >= 1 && value.length <= 500)
  )
}

export function parseReassessmentSelfReport(
  value: unknown,
): ReassessmentSelfReport | null {
  if (
    !isRecord(value) ||
    !isUuid(value.selfReportId) ||
    value.sourceVersion !== 'reassessment-self-report-v1' ||
    !isRecord(value.currentPeriod) ||
    !isDateTime(value.currentPeriod.startAt) ||
    !isDateTime(value.currentPeriod.endAt) ||
    new Date(value.currentPeriod.startAt).getTime() >=
      new Date(value.currentPeriod.endAt).getTime() ||
    !REASSESSMENT_EXPERIENCES.has(String(value.currentExperience)) ||
    !isNullableBoundedText(value.helpfulContext) ||
    !isNullableBoundedText(value.difficultContext) ||
    !Number.isSafeInteger(value.version) ||
    Number(value.version) < 0 ||
    !isDateTime(value.authoredAt) ||
    !isDateTime(value.updatedAt)
  )
    return null

  return value as ReassessmentSelfReport
}

const REASSESSMENT_STATES = new Set([
  'AVAILABLE',
  'INSUFFICIENT_DATA',
  'UNAVAILABLE',
])

export function isReassessmentPeriod(value: unknown) {
  return (
    isRecord(value) &&
    isDateTime(value.startAt) &&
    isDateTime(value.endAt) &&
    Date.parse(value.startAt) < Date.parse(value.endAt)
  )
}

export function parseReassessmentContext(
  value: unknown,
): ReassessmentContext | null {
  if (
    !isRecord(value) ||
    value.policyVersion !== 'reassessment-comparison-v1' ||
    !['READY', 'INCOMPLETE'].includes(String(value.state)) ||
    !Array.isArray(value.missingInstruments) ||
    value.missingInstruments.length > 2 ||
    !value.missingInstruments.every((item) =>
      ['PHQ9', 'GAD7'].includes(String(item)),
    ) ||
    (value.phq9AssessmentId !== null && !isUuid(value.phq9AssessmentId)) ||
    (value.gad7AssessmentId !== null && !isUuid(value.gad7AssessmentId)) ||
    !isReassessmentPeriod(value.previousPeriod) ||
    !isReassessmentPeriod(value.currentPeriod)
  )
    return null
  if (
    (value.state === 'READY' &&
      (!isUuid(value.phq9AssessmentId) || !isUuid(value.gad7AssessmentId))) ||
    (value.state === 'INCOMPLETE' && value.missingInstruments.length === 0)
  )
    return null
  return value as ReassessmentContext
}

const nonNegativeInteger = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) >= 0

const JOURNAL_DIRECTIONS = new Set([
  'MORE_FREQUENT',
  'LESS_FREQUENT',
  'SIMILAR',
  'INSUFFICIENT_DATA',
])
const PERIODS = new Set(['PREVIOUS', 'CURRENT'])

const labelList = (value: unknown) =>
  Array.isArray(value) &&
  value.length <= 24 &&
  value.every((item) => typeof item === 'string' && item.length <= 64)

const screeningPoint = (value: unknown) =>
  isRecord(value) &&
  SCREENING_LEVELS.has(value.screeningLevel as ScreeningLevel) &&
  nonNegativeInteger(value.totalScore)

/** The fields the reassessment review renders; a malformed one is an upstream error, not a crash. */
function reassessmentRenderedFieldsValid(value: Record<string, unknown>) {
  const screening = value.screening as { trends: unknown[] }
  const journal = value.journalContext as Record<string, unknown>
  const engagement = value.supportPlanEngagement as Record<string, unknown>
  const coverage = journal.dataCoverage
  return (
    screening.trends.every((trend) => {
      const item = trend as Record<string, unknown>
      return (
        screeningPoint(item.current) &&
        (item.previous == null || screeningPoint(item.previous)) &&
        (item.rawDelta == null || Number.isSafeInteger(item.rawDelta))
      )
    }) &&
    (journal.unavailableReason == null ||
      typeof journal.unavailableReason === 'string') &&
    labelList(journal.recurringThemes) &&
    labelList(journal.helpfulPatterns) &&
    (journal.changesComparedWithPreviousPeriod as unknown[]).every(
      (change) =>
        isRecord(change) &&
        typeof change.signal === 'string' &&
        change.signal.length <= 64 &&
        JOURNAL_DIRECTIONS.has(String(change.direction)),
    ) &&
    (coverage == null ||
      (isRecord(coverage) &&
        nonNegativeInteger(coverage.previousPeriodJournalEntryCount) &&
        nonNegativeInteger(coverage.currentPeriodJournalEntryCount) &&
        typeof coverage.sufficientForComparison === 'boolean')) &&
    (engagement.sources === undefined ||
      (Array.isArray(engagement.sources) &&
        engagement.sources.every(
          (source) =>
            isRecord(source) &&
            isUuid(source.occurrenceId) &&
            PERIODS.has(String(source.period)) &&
            ['COMPLETED', 'SKIPPED'].includes(String(source.state)) &&
            (source.sourceResourceId == null ||
              isUuid(source.sourceResourceId)) &&
            (source.barrierCode == null ||
              typeof source.barrierCode === 'string') &&
            isDateTime(source.scheduledAt),
        )))
  )
}

export function parseReassessmentSummary(
  value: unknown,
): ReassessmentSummary | null {
  if (
    !isRecord(value) ||
    !isUuid(value.summaryId) ||
    !['reassessment-summary-v1', 'reassessment-summary-v2'].includes(
      String(value.summaryVersion),
    ) ||
    !isDateTime(value.composedAt) ||
    !isReassessmentPeriod(value.previousPeriod) ||
    !isReassessmentPeriod(value.currentPeriod) ||
    value.disclaimerCode !== 'FOUR_DIMENSIONS_NOT_COMBINED' ||
    !isRecord(value.screening) ||
    !REASSESSMENT_STATES.has(String(value.screening.state)) ||
    !Array.isArray(value.screening.trends) ||
    value.screening.trends.length !== 2 ||
    !value.screening.trends.every(
      (trend) =>
        isRecord(trend) &&
        ['PHQ9', 'GAD7'].includes(String(trend.instrument)) &&
        REASSESSMENT_STATES.has(String(trend.state)) &&
        isRecord(trend.current) &&
        isUuid(trend.current.assessmentId) &&
        nonNegativeInteger(trend.current.totalScore),
    ) ||
    !isRecord(value.journalContext) ||
    !REASSESSMENT_STATES.has(String(value.journalContext.state)) ||
    (value.journalContext.jobId != null &&
      !isUuid(value.journalContext.jobId)) ||
    (value.journalContext.analysisId != null &&
      !isUuid(value.journalContext.analysisId)) ||
    !Array.isArray(value.journalContext.changesComparedWithPreviousPeriod) ||
    !isRecord(value.supportPlanEngagement) ||
    !REASSESSMENT_STATES.has(String(value.supportPlanEngagement.state)) ||
    !isRecord(value.supportPlanEngagement.previousPeriod) ||
    !nonNegativeInteger(
      value.supportPlanEngagement.previousPeriod.completedCount,
    ) ||
    !nonNegativeInteger(
      value.supportPlanEngagement.previousPeriod.skippedCount,
    ) ||
    !isRecord(value.supportPlanEngagement.currentPeriod) ||
    !nonNegativeInteger(
      value.supportPlanEngagement.currentPeriod.completedCount,
    ) ||
    !nonNegativeInteger(value.supportPlanEngagement.currentPeriod.skippedCount)
  )
    return null

  if (!reassessmentRenderedFieldsValid(value)) return null

  if (value.summaryVersion === 'reassessment-summary-v2') {
    if (
      !isRecord(value.selfReportedExperience) ||
      !REASSESSMENT_STATES.has(String(value.selfReportedExperience.state)) ||
      !isRecord(value.activityReflection) ||
      !REASSESSMENT_STATES.has(String(value.activityReflection.state)) ||
      !Array.isArray(value.activityReflection.sources) ||
      !value.activityReflection.sources.every(
        (source) =>
          isRecord(source) &&
          isUuid(source.occurrenceId) &&
          PERIODS.has(String(source.period)) &&
          (source.helpfulness == null ||
            [
              'NOT_HELPFUL',
              'A_LITTLE_HELPFUL',
              'HELPFUL',
              'VERY_HELPFUL',
            ].includes(String(source.helpfulness))) &&
          (source.reflection == null ||
            typeof source.reflection === 'string') &&
          isDateTime(source.engagementUpdatedAt),
      )
    )
      return null
    const source = value.selfReportedExperience.source
    if (
      source !== null &&
      (!isRecord(source) ||
        !isUuid(source.selfReportId) ||
        source.sourceVersion !== 'reassessment-self-report-v1' ||
        !REASSESSMENT_EXPERIENCES.has(String(source.currentExperience)))
    )
      return null
  }
  return value as ReassessmentSummary
}

export function parseReassessmentSummaryHistoryPage(
  value: unknown,
): ReassessmentSummaryHistoryPage | null {
  if (
    !isRecord(value) ||
    !Array.isArray(value.items) ||
    value.items.length > 50 ||
    typeof value.hasMore !== 'boolean' ||
    (value.nextCursor !== null &&
      (typeof value.nextCursor !== 'string' ||
        value.nextCursor.length < 1 ||
        value.nextCursor.length > 256))
  )
    return null
  const items = value.items.map(parseReassessmentSummary)
  if (items.some((item) => item === null)) return null
  return {
    items: items as ReassessmentSummary[],
    nextCursor: value.nextCursor,
    hasMore: value.hasMore,
  }
}
