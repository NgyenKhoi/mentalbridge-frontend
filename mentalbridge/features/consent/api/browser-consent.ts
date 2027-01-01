const CONSENTS_PATH = '/api/care/consents'
const DECISIONS_PATH = '/api/care/consent-decisions'

export type AiDisclosurePath =
  | '/api/care/ai-processing-disclosure'
  | '/api/care/ai-context-processing-disclosure'

export function getConsents() {
  return fetch(CONSENTS_PATH, { cache: 'no-store' })
}

export function getAiDisclosure(path: AiDisclosurePath, signal?: AbortSignal) {
  return fetch(path, { cache: 'no-store', signal })
}

export function recordConsentDecision(
  consentType: 'AI_PROCESSING' | 'AI_CONTEXT_PROCESSING',
  policyVersion: string,
  granted: boolean,
  idempotencyKey: string,
  signal?: AbortSignal,
) {
  return fetch(DECISIONS_PATH, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({ consentType, policyVersion, granted }),
  })
}
