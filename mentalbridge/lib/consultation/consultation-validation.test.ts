import { describe, expect, it } from 'vitest'
import {
  ConsultationInputError,
  discoveryQuery,
  parseAvailabilitySlot,
  parseAvailabilitySlotList,
  parseAppointment,
  parseAppointmentList,
  parseAppointmentRating,
  parseAppointmentRequestInput,
  parseBookableSlotList,
  parseProfile,
  parseProfileInput,
  parsePublishAvailabilityInput,
  parseServiceCreditAccount,
  parseSavePayoutDestinationInput,
  parseSpecialistEarnings,
  parseSpecialistDiscoveryItem,
  parseSpecialistDiscoveryPage,
  parseSpecialistDecisionInput,
  parseSpecialistSuspensionResult,
  parseConsultationOperationsSummary,
} from './consultation-validation'

const profile = {
  accountId: 'f5297ec9-bbc9-4d51-8212-62778245335c',
  displayName: 'Nguyễn An',
  bio: 'Hỗ trợ phi lâm sàng',
  supportAreas: ['DEPRESSIVE_SYMPTOMS'],
  languages: ['vi'],
  yearsOfExperience: 4,
  timezone: 'Asia/Ho_Chi_Minh',
  approvalStatus: 'PENDING',
  submittedAt: null,
  reviewedAt: null,
  reviewedBy: null,
  decisionReasonCode: null,
  createdAt: '2026-09-14T03:00:00Z',
  updatedAt: '2026-09-14T03:00:00Z',
  version: 0,
}

const discoveryItem = {
  specialistAccountId: '9e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
  displayName: 'Chuyên gia An',
  bio: 'Đồng hành trực tuyến bằng phương pháp hỗ trợ phi lâm sàng.',
  supportAreas: ['ANXIETY_SYMPTOMS'],
  languages: ['vi'],
  yearsOfExperience: 6,
  timezone: 'Asia/Ho_Chi_Minh',
  ratingAggregate: null,
  explanation: {
    compatibility: 'MATCHED',
    languageMatched: true,
    hasSelectableSlot: true,
    earliestSelectableStartAt: '2099-01-02T02:00:00Z',
    timezoneMatch: 'EXACT',
    timezoneOffsetDistanceMinutes: 0,
    ratingTieBreakerApplied: false,
    codes: [
      'SCREENED_SUPPORT_AREA_MATCH',
      'REQUESTED_LANGUAGE_MATCH',
      'SELECTABLE_SLOT_AVAILABLE',
      'EXACT_TIMEZONE_MATCH',
      'RATING_NOT_AVAILABLE',
    ],
  },
  selectableSlots: [
    {
      id: '43b7dbb4-021e-4c75-ae48-bfa7126c7256',
      specialistAccountId: '9e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
      startAt: '2099-01-02T02:00:00Z',
      endAt: '2099-01-02T03:00:00Z',
      timezone: 'Asia/Ho_Chi_Minh',
      modality: 'IN_APP_CHAT',
      version: 2,
    },
  ],
}

const discoveryPage = {
  items: [discoveryItem],
  count: 1,
  nextCursor: null,
  rankingPolicyVersion: 'specialist-discovery-v2',
  generatedAt: '2099-01-01T00:00:00Z',
  contextState: 'APPLIED',
  packageCode: 'FREE',
  bookingHandoff: 'BROWSE_ONLY',
  videoEnabled: false,
}

describe('Consultation contract validation', () => {
  it('accepts variable allocation snapshots only when the 70 percent arithmetic is valid', () => {
    const response = {
      currency: 'VND',
      earningPolicyVersion: 'specialist-earning-v1',
      settlementHoldDays: 7,
      minimumWithdrawalVnd: 100000,
      generatedAt: '2026-10-06T10:00:00Z',
      balance: {
        pendingSettlementVnd: 175000,
        availableVnd: 0,
        processingVnd: 0,
        paidVnd: 0,
      },
      destination: null,
      earnings: [
        {
          id: '2e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
          appointmentId: '3e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
          consumedCreditId: '4e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
          planVersion: 'future-plan-version',
          creditAllocationVnd: 250000,
          sharePercent: 70,
          earningAmountVnd: 175000,
          status: 'PENDING_SETTLEMENT',
          earnedAt: '2026-10-06T09:00:00Z',
          settlementAvailableAt: '2026-10-13T09:00:00Z',
        },
      ],
      payouts: [],
    }
    expect(parseSpecialistEarnings(response)).not.toBeNull()
    expect(
      parseSpecialistEarnings({
        ...response,
        earnings: [{ ...response.earnings[0], earningAmountVnd: 210000 }],
      }),
    ).toBeNull()
  })

  it('validates provider-ready payout destination details', () => {
    expect(
      parseSavePayoutDestinationInput({
        destinationType: 'MOMO_WALLET',
        accountReference: '0912345678',
        accountHolderName: 'Nguyen Thu Ha',
      }),
    ).toMatchObject({ accountHolderName: 'Nguyen Thu Ha' })
    expect(() =>
      parseSavePayoutDestinationInput({
        destinationType: 'BANK_ACCOUNT',
        accountReference: '123456789',
        accountHolderName: 'Nguyen Thu Ha',
      }),
    ).toThrow(ConsultationInputError)
  })
  it('accepts only a bounded appointment rating and truthful aggregate', () => {
    const rating = {
      appointmentId: '10a7e5d8-7960-42fb-9706-e642f849b78f',
      specialistAccountId: '9e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
      rating: 4,
      createdAt: '2099-09-27T04:00:00Z',
      updatedAt: '2099-09-27T04:00:00Z',
      version: 2,
      specialistAggregate: { averageRating: 4.25, ratingCount: 8 },
    }
    expect(parseAppointmentRating(rating)).toEqual(rating)
    expect(parseAppointmentRating({ ...rating, rating: 6 })).toBeNull()
    expect(
      parseAppointmentRating({
        ...rating,
        specialistAggregate: { averageRating: 5.5, ratingCount: 8 },
      }),
    ).toBeNull()
  })

  it('accepts only the approved specialist profile fields and enums', () => {
    expect(parseProfile(profile)).toEqual(profile)
    expect(
      parseProfile({
        ...profile,
        reviewedBy: '00000000-0000-0000-0000-000000000383',
      }),
    ).not.toBeNull()
    expect(
      parseProfile({ ...profile, reviewedBy: 'invalid-reviewer-id' }),
    ).toBeNull()
    expect(
      parseProfile({ ...profile, supportAreas: ['CLINICAL_DIAGNOSIS'] }),
    ).toBeNull()
  })

  it('rejects unsupported language input before calling Consultation', () => {
    expect(() => parseProfileInput({ ...profile, languages: ['de'] })).toThrow(
      ConsultationInputError,
    )
  })

  it('accepts all four languages supported by the paired credential PR', () => {
    expect(
      parseProfileInput({ ...profile, languages: ['vi', 'en', 'zh', 'fr'] })
        .languages,
    ).toEqual(['vi', 'en', 'zh', 'fr'])
  })

  it('enforces state-specific specialist reasons and suspension outcomes', () => {
    expect(
      parseProfile({
        ...profile,
        approvalStatus: 'REJECTED',
        decisionReasonCode: 'PROFILE_INFORMATION_INCOMPLETE',
      }),
    ).not.toBeNull()
    expect(
      parseProfile({
        ...profile,
        approvalStatus: 'REJECTED',
        decisionReasonCode: 'POLICY_VIOLATION',
      }),
    ).toBeNull()
    expect(
      parseSpecialistDecisionInput(
        { reasonCode: 'QUALITY_REVIEW_REQUIRED' },
        'SUSPENSION',
      ),
    ).toEqual({ reasonCode: 'QUALITY_REVIEW_REQUIRED' })
    expect(() =>
      parseSpecialistDecisionInput(
        { reasonCode: 'PROFILE_INFORMATION_INCOMPLETE' },
        'SUSPENSION',
      ),
    ).toThrow(ConsultationInputError)

    expect(
      parseSpecialistSuspensionResult({
        profile: {
          ...profile,
          approvalStatus: 'SUSPENDED',
          decisionReasonCode: 'QUALITY_REVIEW_REQUIRED',
        },
        effects: {
          withdrawnAvailabilitySlots: 2,
          cancelledAppointments: 1,
          releasedCredits: 1,
        },
      }),
    ).not.toBeNull()
    expect(
      parseSpecialistSuspensionResult({
        profile,
        effects: {
          withdrawnAvailabilitySlots: 2,
          cancelledAppointments: 1,
          releasedCredits: 0,
        },
      }),
    ).toBeNull()
  })

  it('accepts exact 60-minute online availability and rejects contract drift', () => {
    const slot = {
      id: '1c12df8c-bdd7-4a14-9cd1-e9ce9d35d7f8',
      startAt: '2026-09-18T02:00:00Z',
      endAt: '2026-09-18T03:00:00Z',
      timezone: 'Asia/Ho_Chi_Minh',
      modality: 'IN_APP_CHAT',
      status: 'ACTIVE',
      readiness: 'AVAILABLE',
      withdrawnAt: null,
      createdAt: '2026-09-17T01:00:00Z',
      updatedAt: '2026-09-17T01:00:00Z',
      version: 0,
    }
    expect(parseAvailabilitySlot(slot)).toEqual(slot)
    expect(parseAvailabilitySlot({ ...slot, booked: true })).toEqual({
      ...slot,
      booked: true,
    })
    expect(parseAvailabilitySlot({ ...slot, booked: 'yes' })).toBeNull()
    expect(
      parseAvailabilitySlot({ ...slot, endAt: '2026-09-18T02:45:00Z' }),
    ).toBeNull()
    expect(parseAvailabilitySlot({ ...slot, modality: 'PHONE' })).toBeNull()
    expect(
      parseAvailabilitySlot({ ...slot, startAt: '2026-09-18T02:00:00+00:00' }),
    ).toBeNull()
    expect(
      parseAvailabilitySlotList({
        items: [slot],
        count: 1,
        generatedAt: '2026-09-17T01:00:00Z',
        videoPublishingEnabled: false,
      }),
    ).not.toBeNull()
  })

  it('rejects non-UTC, non-60-minute, and unsupported publish input', () => {
    const input = {
      startAt: '2026-09-18T02:00:00Z',
      endAt: '2026-09-18T03:00:00Z',
      timezone: 'Asia/Ho_Chi_Minh',
      modality: 'IN_APP_VIDEO',
    }
    expect(parsePublishAvailabilityInput(input)).toEqual(input)
    expect(() =>
      parsePublishAvailabilityInput({
        ...input,
        endAt: '2026-09-18T03:30:00Z',
      }),
    ).toThrow(ConsultationInputError)
    expect(() =>
      parsePublishAvailabilityInput({ ...input, modality: 'PHONE' }),
    ).toThrow(ConsultationInputError)
  })

  it('accepts a coherent authoritative credit balance and rejects derived drift', () => {
    const account = {
      accountId: 'f5297ec9-bbc9-4d51-8212-62778245335c',
      packageCode: 'PREMIUM',
      source: 'DEMO',
      sourceReference: 'controlled-demo-377',
      periodStart: '2026-09-20T00:00:00Z',
      periodEnd: '2026-10-20T00:00:00Z',
      policyVersion: 'consultation-credit-v2',
      balance: {
        available: 9,
        held: 1,
        consumed: 0,
        forfeited: 0,
        total: 10,
        releasedTransitions: 1,
      },
      reservationCapacity: {
        active: 2,
        maximum: 4,
        remaining: 2,
      },
      history: [
        {
          eventId: 'bb2a8b90-cbe9-4f1c-8a04-ef957fb9c673',
          creditId: '98435d70-438e-4fa5-b642-0456ea3f8747',
          eventType: 'HELD',
          source: 'DEMO',
          packageCode: 'PREMIUM',
          policyVersion: 'consultation-credit-v2',
          appointmentId: 'aa310a3a-209b-4698-9c24-42157bc345c7',
          occurredAt: '2026-09-20T01:00:00Z',
        },
      ],
      generatedAt: '2026-09-20T01:00:01Z',
    }
    expect(parseServiceCreditAccount(account)).toEqual(account)
    expect(
      parseServiceCreditAccount({
        ...account,
        balance: { ...account.balance, total: 2 },
      }),
    ).toBeNull()
    expect(
      parseServiceCreditAccount({ ...account, source: 'DEFAULT_FREE' }),
    ).toBeNull()
    const withAccess = {
      ...account,
      entitlementState: 'ACTIVE',
      supportPlanEnabled: true,
    }
    expect(parseServiceCreditAccount(withAccess)).toEqual(withAccess)
    expect(
      parseServiceCreditAccount({ ...withAccess, supportPlanEnabled: false }),
    ).toBeNull()
    const free = {
      ...account,
      packageCode: 'FREE',
      source: 'DEFAULT_FREE',
      sourceReference: null,
      periodStart: null,
      periodEnd: null,
      balance: { ...account.balance, available: 0, held: 0, total: 0 },
      history: [],
    }
    expect(parseServiceCreditAccount(free)).toEqual(free)
    const cancelledAccount = {
      ...free,
      history: [
        {
          ...account.history[0],
          eventType: 'REVOKED',
          source: 'PAID',
          packageCode: 'PLUS',
          appointmentId: null,
        },
      ],
    }
    expect(parseServiceCreditAccount(cancelledAccount)).toEqual(
      cancelledAccount,
    )
    expect(
      parseServiceCreditAccount({ ...free, supportPlanEnabled: true }),
    ).toBeNull()
    expect(
      parseServiceCreditAccount({ ...account, entitlementState: 'EXPIRED' }),
    ).toBeNull()
    expect(
      parseServiceCreditAccount({ ...account, supportPlanEnabled: 'yes' }),
    ).toBeNull()
  })

  it('accepts online appointment snapshots and rejects physical or external modes', () => {
    const appointment = {
      id: '10a7e5d8-7960-42fb-9706-e642f849b78f',
      slotId: '43b7dbb4-021e-4c75-ae48-bfa7126c7256',
      specialistAccountId: '9e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
      specialistDisplayName: 'Chuyên gia An',
      status: 'IN_PROGRESS',
      modality: 'IN_APP_CHAT',
      scheduledStartAt: '2026-09-25T02:00:00Z',
      scheduledEndAt: '2026-09-25T03:00:00Z',
      timezone: 'Asia/Ho_Chi_Minh',
      requestedAt: '2026-09-23T02:00:00Z',
      decisionDeadlineAt: '2026-09-24T02:00:00Z',
      heldCreditId: '96de7b84-14ae-46cd-bfa1-8314d1366b02',
      replacesAppointmentId: null,
      replacedByAppointmentId: null,
      originatingPlanActionId: null,
      decidedAt: '2026-09-23T03:00:00Z',
      decisionReason: 'SPECIALIST_ACCEPTED',
      cancelledAt: null,
      cancellationReason: null,
      cancellationActor: null,
      cancellationCreditOutcome: null,
      sessionOutcome: null,
      sessionOutcomeReason: null,
      sessionPolicyVersion: null,
      sessionEndedAt: null,
      sessionSettledAt: null,
      completionFactId: null,
      creditState: 'HELD',
      history: [
        {
          eventId: '2b33a40f-f4d8-41a1-83da-65cf6c457766',
          fromStatus: null,
          toStatus: 'REQUESTED',
          actorType: 'USER',
          actorId: '7fe3a890-3d31-48d0-bf1a-4d81bbcef4b8',
          reason: 'APPOINTMENT_REQUESTED',
          creditOutcome: null,
          occurredAt: '2026-09-23T02:00:00Z',
        },
      ],
      version: 1,
    }
    expect(parseAppointment(appointment)).toEqual(appointment)
    const reusedCredits = [
      {
        ...appointment,
        status: 'EXPIRED',
        decisionReason: 'DECISION_DEADLINE_EXPIRED',
      },
      {
        ...appointment,
        status: 'REJECTED',
        decisionReason: 'SPECIALIST_REJECTED',
      },
      {
        ...appointment,
        status: 'SESSION_ENDED',
        sessionOutcome: 'BOTH_NO_SHOW',
        sessionPolicyVersion: 'chat-session-completion-v1',
        sessionEndedAt: '2026-09-25T03:00:00Z',
        sessionSettledAt: '2026-09-25T03:00:01Z',
      },
    ]
    const assigned = {
      items: [...reusedCredits, appointment],
      count: 4,
      generatedAt: '2026-10-14T03:00:00Z',
    }
    expect(parseAppointmentList(assigned)).toEqual(assigned)
    for (const item of reusedCredits) {
      expect(parseAppointment(item)).toBeNull()
    }
    expect(
      parseAppointmentList({
        ...assigned,
        items: [{ ...reusedCredits[2], sessionSettledAt: null }],
        count: 1,
      }),
    ).toBeNull()
    expect(
      parseAppointmentList({
        ...assigned,
        items: [{ ...appointment, creditState: 'AVAILABLE' }],
        count: 1,
      }),
    ).toBeNull()

    const videoEnded = {
      ...appointment,
      status: 'SESSION_ENDED',
      modality: 'IN_APP_VIDEO',
      sessionPolicyVersion: 'livekit-video-completion-v1',
      sessionEndedAt: '2026-09-25T02:15:00Z',
      history: [
        {
          ...appointment.history[0],
          reason: 'SPECIALIST_VIDEO_END_CONFIRMED',
          fromStatus: 'CONFIRMED',
          toStatus: 'SESSION_ENDED',
          actorType: 'SPECIALIST',
        },
      ],
    }
    expect(parseAppointment(videoEnded)).toEqual(videoEnded)
    expect(
      parseAppointment({
        ...videoEnded,
        history: [
          {
            ...videoEnded.history[0],
            reason: 'VIDEO_MANUAL_REVIEW_REQUIRED',
            actorType: 'SYSTEM',
            actorId: null,
          },
        ],
      }),
    ).not.toBeNull()
    const subscriptionCancelled = {
      ...appointment,
      status: 'CANCELLED',
      cancelledAt: '2026-09-23T04:00:00Z',
      cancellationReason: 'OWNER_SUBSCRIPTION_CANCELLED',
      cancellationActor: 'USER',
      cancellationCreditOutcome: 'REVOKED',
      creditState: 'REVOKED',
      history: [
        ...appointment.history,
        {
          eventId: '4b33a40f-f4d8-41a1-83da-65cf6c457766',
          fromStatus: 'REQUESTED',
          toStatus: 'CANCELLED',
          actorType: 'USER',
          actorId: '7fe3a890-3d31-48d0-bf1a-4d81bbcef4b8',
          reason: 'OWNER_SUBSCRIPTION_CANCELLED',
          creditOutcome: 'REVOKED',
          occurredAt: '2026-09-23T04:00:00Z',
        },
      ],
    }
    expect(parseAppointment(subscriptionCancelled)).toEqual(
      subscriptionCancelled,
    )
    expect(
      parseAppointmentList({
        items: [subscriptionCancelled],
        count: 1,
        generatedAt: '2026-09-23T04:00:01Z',
      }),
    ).not.toBeNull()
    const videoCompleted = {
      ...videoEnded,
      status: 'COMPLETED',
      sessionOutcome: 'COMPLETED',
      sessionSettledAt: '2026-09-25T02:15:01Z',
      completionFactId: appointment.id,
      creditState: 'CONSUMED',
    }
    expect(parseAppointment(videoCompleted)).toEqual(videoCompleted)
    const historicalVideoCompleted = {
      ...videoCompleted,
      id: '11111111-2222-4333-8444-555555555555',
      sessionPolicyVersion: 'chat-session-completion-v1',
      sessionOutcomeReason: 'EVIDENCE_REQUIREMENTS_MET',
    }
    expect(parseAppointment(historicalVideoCompleted)).toEqual(
      historicalVideoCompleted,
    )
    const mixedVideoHistory = {
      items: [videoCompleted, historicalVideoCompleted],
      count: 2,
      generatedAt: '2026-10-14T03:00:00Z',
    }
    expect(parseAppointmentList(mixedVideoHistory)).toEqual(mixedVideoHistory)
    expect(
      parseAppointment({
        ...historicalVideoCompleted,
        creditState: 'AVAILABLE',
      }),
    ).not.toBeNull()
    for (const incomplete of [
      { completionFactId: null },
      { sessionSettledAt: null },
      { sessionEndedAt: null },
      { creditState: 'HELD' },
      { sessionOutcomeReason: null },
    ]) {
      expect(
        parseAppointment({ ...historicalVideoCompleted, ...incomplete }),
      ).toBeNull()
    }
    expect(
      parseAppointmentList({
        ...mixedVideoHistory,
        items: [
          videoCompleted,
          { ...historicalVideoCompleted, completionFactId: null },
        ],
      }),
    ).toBeNull()
    expect(
      parseAppointment({ ...videoCompleted, creditState: 'AVAILABLE' }),
    ).not.toBeNull()
    expect(
      parseAppointment({ ...videoCompleted, completionFactId: null }),
    ).toBeNull()
    expect(
      parseAppointment({
        ...videoEnded,
        sessionPolicyVersion: 'chat-session-completion-v1',
      }),
    ).toBeNull()
    expect(
      parseAppointment({ ...videoEnded, sessionOutcome: 'EVIDENCE_REVIEW' }),
    ).toBeNull()
    expect(
      parseAppointment({ ...appointment, modality: 'IN_PERSON' }),
    ).toBeNull()
    expect(
      parseAppointment({
        ...appointment,
        status: 'REJECTED',
        decisionReason: 'SPECIALIST_REJECTED',
        creditState: 'HELD',
      }),
    ).toBeNull()
    expect(
      parseAppointment({
        ...appointment,
        status: 'CANCELLED',
        cancelledAt: '2026-09-23T04:00:00Z',
        cancellationReason: 'USER_CANCELLED',
        cancellationActor: 'USER',
        cancellationCreditOutcome: 'RELEASED',
        creditState: 'AVAILABLE',
        history: [
          ...appointment.history,
          {
            eventId: '3b33a40f-f4d8-41a1-83da-65cf6c457766',
            fromStatus: 'CONFIRMED',
            toStatus: 'CANCELLED',
            actorType: 'USER',
            actorId: '7fe3a890-3d31-48d0-bf1a-4d81bbcef4b8',
            reason: 'USER_CANCELLED',
            creditOutcome: 'RELEASED',
            occurredAt: '2026-09-23T04:00:00Z',
          },
        ],
      }),
    ).not.toBeNull()
    expect(
      parseAppointment({
        ...appointment,
        status: 'CANCELLED',
        cancelledAt: '2026-09-23T04:00:00Z',
        cancellationReason: 'USER_CANCELLED',
        cancellationActor: 'USER',
        cancellationCreditOutcome: 'RELEASED',
        creditState: 'HELD',
        history: [
          ...appointment.history,
          {
            eventId: '3b33a40f-f4d8-41a1-83da-65cf6c457766',
            fromStatus: 'CONFIRMED',
            toStatus: 'CANCELLED',
            actorType: 'USER',
            actorId: '7fe3a890-3d31-48d0-bf1a-4d81bbcef4b8',
            reason: 'USER_CANCELLED',
            creditOutcome: 'RELEASED',
            occurredAt: '2026-09-23T04:00:00Z',
          },
        ],
      }),
    ).not.toBeNull()
    expect(
      parseAppointment({
        ...appointment,
        status: 'CANCELLED',
        cancelledAt: '2026-09-23T04:00:00Z',
        cancellationReason: 'USER_CANCELLED',
        cancellationActor: 'USER',
        cancellationCreditOutcome: null,
      }),
    ).toBeNull()
    expect(
      parseAppointmentList({
        items: [appointment],
        count: 1,
        generatedAt: '2026-09-23T02:00:01Z',
      }),
    ).not.toBeNull()
    expect(
      parseAppointmentRequestInput({
        slotId: appointment.slotId,
        modality: 'IN_APP_CHAT',
        replacesAppointmentId: appointment.id,
      }),
    ).toEqual({
      slotId: appointment.slotId,
      modality: 'IN_APP_CHAT',
      replacesAppointmentId: appointment.id,
    })
    expect(() =>
      parseAppointmentRequestInput({
        slotId: appointment.slotId,
        modality: 'PHONE',
      }),
    ).toThrow(ConsultationInputError)
  })

  it('accepts only exact online bookable slots', () => {
    const slot = {
      id: '43b7dbb4-021e-4c75-ae48-bfa7126c7256',
      specialistAccountId: '9e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
      specialistDisplayName: 'Chuyên gia An',
      startAt: '2026-09-25T02:00:00Z',
      endAt: '2026-09-25T03:00:00Z',
      timezone: 'Asia/Ho_Chi_Minh',
      modality: 'IN_APP_CHAT',
    }
    expect(
      parseBookableSlotList({
        items: [slot],
        count: 1,
        generatedAt: '2026-09-23T02:00:00Z',
        videoEnabled: false,
      }),
    ).not.toBeNull()
    expect(
      parseBookableSlotList({
        items: [{ ...slot, modality: 'EXTERNAL_LINK' }],
        count: 1,
        generatedAt: '2026-09-23T02:00:00Z',
        videoEnabled: false,
      }),
    ).toBeNull()
  })

  it('keeps only approved discovery contract fields at the consumer boundary', () => {
    const parsed = parseSpecialistDiscoveryItem({
      ...discoveryItem,
      phone: '0900000000',
      price: '500000',
      credentials: ['Không thuộc contract'],
      practiceLocation: 'Không thuộc contract',
      assessmentAnswers: ['sensitive'],
      journalContent: 'sensitive',
      chatContent: 'sensitive',
      meetingLink: 'https://example.invalid',
    })

    expect(parsed).toEqual(discoveryItem)
    expect(JSON.stringify(parsed)).not.toMatch(
      /phone|price|credential|practiceLocation|assessmentAnswers|journalContent|chatContent|meetingLink/,
    )
    expect(parseSpecialistDiscoveryPage(discoveryPage)).toEqual(discoveryPage)
  })

  it('accepts an approved profile without slots when its availability explanation agrees', () => {
    expect(
      parseSpecialistDiscoveryItem({
        ...discoveryItem,
        selectableSlots: [],
        explanation: {
          ...discoveryItem.explanation,
          hasSelectableSlot: false,
          earliestSelectableStartAt: null,
          codes: discoveryItem.explanation.codes.map((code) =>
            code === 'SELECTABLE_SLOT_AVAILABLE' ? 'NO_SELECTABLE_SLOT' : code,
          ),
        },
      }),
    ).not.toBeNull()
    expect(
      parseSpecialistDiscoveryItem({ ...discoveryItem, selectableSlots: [] }),
    ).toBeNull()
  })

  it('fails closed on malformed or stale discovery slots and entitlement drift', () => {
    expect(
      parseSpecialistDiscoveryItem({
        ...discoveryItem,
        selectableSlots: [
          {
            ...discoveryItem.selectableSlots[0],
            endAt: '2099-01-02T02:30:00Z',
          },
        ],
      }),
    ).toBeNull()
    expect(
      parseSpecialistDiscoveryPage({
        ...discoveryPage,
        packageCode: 'FREE',
        bookingHandoff: 'BOOKING_POLICY_CHECK_REQUIRED',
      }),
    ).toBeNull()
    expect(
      parseSpecialistDiscoveryPage({
        ...discoveryPage,
        items: [
          {
            ...discoveryItem,
            selectableSlots: [
              {
                ...discoveryItem.selectableSlots[0],
                modality: 'IN_APP_VIDEO',
              },
            ],
          },
        ],
      }),
    ).toBeNull()
  })

  it('forwards only allowlisted discovery filters', () => {
    expect(
      discoveryQuery(
        new URLSearchParams({
          language: 'vi',
          timezone: 'Asia/Ho_Chi_Minh',
          modality: 'IN_APP_CHAT',
        }),
      ),
    ).toBe('?language=vi&timezone=Asia%2FHo_Chi_Minh&modality=IN_APP_CHAT')
    expect(() => discoveryQuery(new URLSearchParams('phone=true'))).toThrow(
      ConsultationInputError,
    )
    expect(() =>
      discoveryQuery(new URLSearchParams('language=vi&language=en')),
    ).toThrow(ConsultationInputError)
    expect(() =>
      discoveryQuery(new URLSearchParams('supportArea=ANXIETY_SYMPTOMS'), true),
    ).toThrow(ConsultationInputError)
  })

  it('validates and parses consultation operations summary with all 11 appointment statuses', () => {
    const rawSummary = {
      source: 'CONSULTATION',
      asOf: '2026-10-06T00:00:00Z',
      specialists: {
        total: 10,
        pendingReview: 2,
        active: 7,
        rejected: 1,
        suspended: 0,
      },
      appointments: {
        total: 20,
        requested: 2,
        confirmed: 5,
        inProgress: 1,
        sessionEnded: 1,
        completed: 6,
        cancelled: 2,
        rejected: 1,
        expired: 1,
        userNoShow: 1,
        specialistNoShow: 0,
        bothNoShow: 0,
      },
    }

    const parsed = parseConsultationOperationsSummary(rawSummary)
    expect(parsed).toEqual(rawSummary)

    // Fails closed if missing any of the 11 statuses
    const incomplete = {
      ...rawSummary,
      appointments: {
        total: 20,
        requested: 2,
        confirmed: 5,
        inProgress: 1,
        sessionEnded: 1,
        completed: 6,
        cancelled: 2,
        rejected: 1,
        expired: 1,
      },
    }
    expect(parseConsultationOperationsSummary(incomplete)).toBeNull()
  })
})
