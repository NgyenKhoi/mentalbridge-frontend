import type { Appointment } from '@/lib/consultation/consultation-validation'

/** Test builder: a confirmed in-app chat appointment, overridable per case. */
export function appointment(overrides: Partial<Appointment>): Appointment {
  return {
    id: 'apt-1',
    slotId: '22222222-2222-4222-8222-222222222222',
    specialistAccountId: 'spec-1',
    specialistDisplayName: 'ThS. Minh Anh',
    status: 'COMPLETED',
    modality: 'IN_APP_CHAT',
    scheduledStartAt: '2026-10-01T15:00:00Z',
    scheduledEndAt: '2026-10-01T16:00:00Z',
    timezone: 'Asia/Ho_Chi_Minh',
    requestedAt: '2026-09-30T10:00:00Z',
    decisionDeadlineAt: '2026-10-01T10:00:00Z',
    heldCreditId: 'credit-1',
    replacesAppointmentId: null,
    replacedByAppointmentId: null,
    decidedAt: '2026-09-30T12:00:00Z',
    decisionReason: 'SPECIALIST_ACCEPTED',
    cancelledAt: null,
    cancellationReason: null,
    cancellationActor: null,
    cancellationCreditOutcome: null,
    sessionOutcome: 'COMPLETED',
    sessionOutcomeReason: null,
    sessionPolicyVersion: 'chat-session-completion-v1',
    sessionEndedAt: '2026-10-01T16:00:00Z',
    sessionSettledAt: '2026-10-01T16:05:00Z',
    completionFactId: 'fact-1',
    creditState: 'CONSUMED',
    history: [],
    version: 2,
    ...overrides,
  }
}
