import { createServer } from 'node:http'

const host = '127.0.0.1'
const port = Number.parseInt(process.env.IDENTITY_E2E_PORT ?? '3201', 10)
const correlationId = '62cda42f-b286-43c6-aa48-88ef64ff3361'
const timestamps = {
  createdAt: '2026-08-01T00:00:00Z',
  updatedAt: '2026-08-01T00:00:00Z',
}
const contentResources = [
  {
    id: '30000000-0000-4000-8000-000000000001',
    category: 'ARTICLE',
    resourceKind: 'LEARNING',
    interactionType: 'STRUCTURED_READER',
    repeatability: 'REPEATABLE',
    completionMode: 'EXPLICIT',
    streakEligible: false,
    expectedDurationMinutes: 5,
    cooldownDays: 0,
    recommendedFrequencyPerWeek: 1,
    planTags: [],
    locale: 'en-US',
    title: 'Published Resource',
    summary: 'Reviewed support content from the controlled provider fixture.',
    externalUrl: 'https://example.com/reviewed-resource',
    status: 'PUBLISHED',
    reviewedAt: '2026-08-01T00:00:00Z',
    contentBody: 'Published fixture body.',
    contentVersion: '1',
    isCorrectionDraft: false,
    reviewDecision: null,
    sourceTitle: null,
    sourceUrl: null,
    sourceReviewNote: null,
    reviewedBy: '10000000-0000-4000-8000-000000000006',
    effectiveAt: null,
    expiresAt: null,
    version: 1,
    ...timestamps,
  },
  {
    id: '30000000-0000-4000-8000-000000000002',
    category: 'ARTICLE',
    locale: 'en-US',
    title: 'Draft Resource',
    summary: 'This resource must never reach the browser.',
    externalUrl: null,
    status: 'DRAFT',
    reviewedAt: null,
    contentBody: 'Draft fixture body.',
    contentVersion: '1',
    isCorrectionDraft: false,
    reviewDecision: null,
    reviewedBy: null,
    effectiveAt: null,
    expiresAt: null,
    version: 0,
    ...timestamps,
  },
  {
    id: '30000000-0000-4000-8000-000000000003',
    category: 'ARTICLE',
    locale: 'en-US',
    title: 'Archived Resource',
    summary: 'This resource must never reach the browser.',
    externalUrl: null,
    status: 'ARCHIVED',
    reviewedAt: '2026-07-01T00:00:00Z',
    contentBody: 'Archived fixture body.',
    contentVersion: '1',
    isCorrectionDraft: false,
    reviewDecision: null,
    reviewedBy: '10000000-0000-4000-8000-000000000006',
    effectiveAt: null,
    expiresAt: null,
    version: 2,
    ...timestamps,
  },
]

const communityTopics = [
  ['MY_STORY', 'Câu chuyện của tôi'],
  ['SMALL_MILESTONE', 'Bước tiến nhỏ'],
  ['HELPFUL_REFLECTION', 'Điều mình nhận ra'],
  ['PEER_QUESTION', 'Hỏi cộng đồng'],
  ['EXPERIENCE_SHARING', 'Chia sẻ trải nghiệm'],
  ['HELPFUL_RESOURCE', 'Tài nguyên hữu ích'],
].map(([code, label]) => ({
  code,
  label,
  description: `Chủ đề cộng đồng: ${label}.`,
}))

const communityPosts = [
  {
    postId: '50000000-0000-4000-8000-000000000002',
    kind: 'POST',
    author: {
      communityProfileId: '51000000-0000-4000-8000-000000000002',
      displayName: 'Minh An',
      avatarPreset: 'LEAF',
      state: 'ACTIVE',
    },
    content:
      'Hôm nay mình đã chủ động dành mười phút để đi bộ và cảm thấy nhẹ nhàng hơn. Mình ghi lại điều này như một lời nhắc rằng những bước nhỏ vẫn rất đáng quý.',
    topics: ['MY_STORY', 'SMALL_MILESTONE'],
    media: [],
    mediaAvailability: 'PARTIAL',
    counts: { comments: 4, reactions: 12 },
    viewerState: { reaction: null, bookmarked: false },
    publishedAt: '2026-09-29T05:00:00Z',
    updatedAt: '2026-09-29T05:00:00Z',
  },
  {
    postId: '50000000-0000-4000-8000-000000000001',
    kind: 'POST',
    author: {
      communityProfileId: '51000000-0000-4000-8000-000000000001',
      displayName: 'Thành viên đã rời cộng đồng',
      avatarPreset: null,
      state: 'DELETED',
    },
    content:
      'Một thay đổi nhỏ mình học được là chuẩn bị sẵn một việc dễ làm cho những ngày thiếu năng lượng.',
    topics: ['HELPFUL_REFLECTION'],
    media: [],
    mediaAvailability: 'NONE',
    counts: { comments: 1, reactions: 8 },
    viewerState: { reaction: null, bookmarked: false },
    publishedAt: '2026-09-28T05:00:00Z',
    updatedAt: '2026-09-28T05:00:00Z',
  },
]

const actors = new Map([
  [
    'user@example.com',
    {
      accountId: '10000000-0000-4000-8000-000000000001',
      roles: ['USER'],
      initialAccessExpired: false,
    },
  ],
  [
    'community-peer@example.com',
    {
      accountId: '10000000-0000-4000-8000-000000000008',
      roles: ['USER'],
      initialAccessExpired: false,
    },
  ],
  [
    'refresh@example.com',
    {
      accountId: '10000000-0000-4000-8000-000000000002',
      roles: ['USER'],
      initialAccessExpired: true,
    },
  ],
  [
    'specialist@example.com',
    {
      accountId: '10000000-0000-4000-8000-000000000003',
      roles: ['SPECIALIST'],
      initialAccessExpired: false,
    },
  ],
  [
    'care-e2e@example.com',
    {
      accountId: '10000000-0000-4000-8000-000000000004',
      roles: ['USER'],
      initialAccessExpired: false,
    },
  ],
  [
    'resource-e2e@example.com',
    {
      accountId: '10000000-0000-4000-8000-000000000005',
      roles: ['USER'],
      initialAccessExpired: false,
    },
  ],
  [
    'mb273-e2e@example.com',
    {
      accountId: '10000000-0000-4000-8000-000000000007',
      roles: ['USER'],
      initialAccessExpired: false,
    },
  ],
  [
    'admin-resource-e2e@example.com',
    {
      accountId: '10000000-0000-4000-8000-000000000006',
      roles: ['ADMIN'],
      initialAccessExpired: false,
    },
  ],
])

const initialAdminAccounts = [
  {
    accountId: '10000000-0000-4000-8000-000000000001',
    email: 'user@example.com',
    status: 'ACTIVE',
    roles: ['USER'],
    emailVerified: true,
    ...timestamps,
    version: 0,
  },
  {
    accountId: '10000000-0000-4000-8000-000000000003',
    email: 'specialist@example.com',
    status: 'ACTIVE',
    roles: ['SPECIALIST'],
    emailVerified: true,
    ...timestamps,
    version: 0,
  },
  {
    accountId: '10000000-0000-4000-8000-000000000006',
    email: 'admin-resource-e2e@example.com',
    status: 'ACTIVE',
    roles: ['ADMIN'],
    emailVerified: true,
    ...timestamps,
    version: 0,
  },
]
const adminAccounts = structuredClone(initialAdminAccounts)

const initialContentResources = structuredClone(contentResources)
const initialCommunityPosts = structuredClone(communityPosts)
const communityReactionByViewer = new Map()
const communityBookmarks = new Set()
const communityComments = [
  {
    commentId: '52000000-0000-4000-8000-000000000001',
    postId: '50000000-0000-4000-8000-000000000002',
    parentCommentId: null,
    author: {
      communityProfileId: '51000000-0000-4000-8000-000000000003',
      displayName: 'Lá Dịu Dàng',
      avatarPreset: 'SPROUT',
      state: 'ACTIVE',
    },
    content: 'Cảm ơn bạn đã chia sẻ bước tiến này.',
    state: 'ACTIVE',
    version: 0,
    createdAt: '2026-09-29T05:10:00Z',
    updatedAt: '2026-09-29T05:10:00Z',
  },
]
const initialCommunityComments = structuredClone(communityComments)
const contentCreateByKey = new Map()
const communityCreateByKey = new Map()
const communityCommentCreateByKey = new Map()
const communityCommentOwners = new Map()
const communityPostOwners = new Map([
  [
    '50000000-0000-4000-8000-000000000002',
    actors.get('community-peer@example.com').accountId,
  ],
])
const communityPostVersions = new Map([
  ['50000000-0000-4000-8000-000000000002', 1],
])

const initialRetentionPolicies = [
  {
    policyId: 'MB-IDENTITY-REPORTING-001',
    name: 'Chính sách bảo lưu tệp báo cáo tổng hợp',
    ownerService: 'IDENTITY',
    version: '1.0',
    status: 'APPROVED',
    retentionDays: 30,
    automatedExecutionSupported: true,
    manualHoldSupported: false,
    requiresManualReview: false,
    jobStatus: 'ACTIVE',
    jobStatusSource: 'IDENTITY_EXECUTION_RECORD',
    jobName: 'REPORT_ARTIFACT_RETENTION_SWEEP',
    description:
      'Tệp báo cáo tổng hợp hoạt động tài khoản được lưu trữ an toàn trong 30 ngày trước khi dọn dẹp tự động.',
    lastExecution: {
      executionId: '948f9e80-d3bc-45aa-91f6-044dd5afbf81',
      policyId: 'MB-IDENTITY-REPORTING-001',
      ownerService: 'IDENTITY',
      jobName: 'REPORT_ARTIFACT_RETENTION_SWEEP',
      jobStatus: 'SUCCEEDED',
      startedAt: '2026-10-19T02:00:00Z',
      completedAt: '2026-10-19T02:05:00Z',
      itemsEvaluated: 120,
      recordsPurged: 15,
      tombstonesCreated: 0,
      holdsHonored: 0,
    },
  },
  {
    policyId: 'MB-IDENTITY-AUDIT-001',
    name: 'Chính sách bảo lưu nhật ký kiểm toán Identity',
    ownerService: 'IDENTITY',
    version: '1.0',
    status: 'APPROVED',
    retentionDays: 365,
    automatedExecutionSupported: false,
    manualHoldSupported: false,
    requiresManualReview: false,
    jobStatus: 'PARTIALLY_SUPPORTED',
    jobStatusSource: 'IDENTITY_POLICY_CATALOG',
    jobName: 'IDENTITY_AUDIT_RETENTION',
    description:
      'Nhật ký kiểm toán tối thiểu hóa danh tính được bảo lưu bất biến trong 365 ngày (MB-587). Không hỗ trợ quét xóa thủ công từ quản trị.',
    unsupportedCapabilityNotice:
      'Nhật ký kiểm toán được bảo lưu bất biến trong 365 ngày theo chính sách MB-587; không hỗ trợ quét xóa sớm hoặc xóa thủ công từ giao diện quản trị.',
  },
  {
    policyId: 'MB-PRIVACY-CARE-001',
    name: 'Chính sách bảo lưu sàng lọc & đồng ý chăm sóc',
    ownerService: 'CARE',
    version: '1.1-capstone',
    status: 'APPROVED',
    retentionDays: null,
    automatedExecutionSupported: false,
    manualHoldSupported: false,
    requiresManualReview: true,
    jobStatus: 'UNAVAILABLE',
    jobStatusSource: 'NO_AUTHORITATIVE_SIGNAL',
    jobName: 'CARE_ANONYMOUS_EXPIRY_SWEEP',
    description:
      'Phiên ẩn danh TTL 30 phút, tối đa 2 giờ; Đánh giá có tài khoản được bảo lưu có kiểm soát phục vụ tái đánh giá; Không xóa trước thời hạn quy định',
    unsupportedCapabilityNotice:
      'Identity không có quyền can thiệp cơ sở dữ liệu Care Service. Quá trình dọn dẹp do Care Service tự thực thi độc lập.',
  },
  {
    policyId: 'consultation-journey-v1',
    name: 'Chính sách bảo lưu phiên tư vấn & đối soát giao dịch',
    ownerService: 'CONSULTATION',
    version: '1.0-scope-v2',
    status: 'APPROVED',
    retentionDays: 90,
    automatedExecutionSupported: false,
    manualHoldSupported: false,
    requiresManualReview: true,
    jobStatus: 'UNAVAILABLE',
    jobStatusSource: 'NO_AUTHORITATIVE_SIGNAL',
    jobName: 'CONSULTATION_METADATA_RETENTION',
    description:
      'Metadata phòng LiveKit lưu trữ 90 ngày (ADR 0039); Bằng chứng tài chính và giao dịch được bảo lưu theo quy định kế toán; Giữ lại vô thời hạn nếu có tranh chấp',
    unsupportedCapabilityNotice:
      'Identity không thể xóa dữ liệu giao dịch hoặc lịch hẹn Consultation. Phải tôn trọng giữ lại khi có tranh chấp (DISPUTE_HOLD).',
  },
  {
    policyId: 'MB-DAILY-EMOTION-CHECK-IN-001',
    name: 'Chính sách bảo lưu & xóa nhật ký cảm xúc',
    ownerService: 'JOURNAL_AI',
    version: '1.0',
    status: 'APPROVED',
    retentionDays: null,
    automatedExecutionSupported: false,
    manualHoldSupported: false,
    requiresManualReview: false,
    jobStatus: 'UNAVAILABLE',
    jobStatusSource: 'NO_AUTHORITATIVE_SIGNAL',
    jobName: 'JOURNAL_AI_TOMBSTONE_PURGE',
    description:
      'Xóa dữ liệu nhật ký sẽ lập tức xóa bản mã hóa (ciphertext); giữ lại tombstone có giới hạn trước khi chuyển thành MISSING; Tuyệt đối không xuất thô nội dung',
    unsupportedCapabilityNotice:
      'Dữ liệu nhật ký mã hóa thuộc quyền riêng tư của Journal AI. Identity chỉ điều phối sự kiện xóa, không truy cập trực tiếp.',
  },
  {
    policyId: 'MB-COMMUNITY-RETENTION-001',
    name: 'Chính sách bảo lưu nội dung cộng đồng',
    ownerService: 'COMMUNITY',
    version: '1.0',
    status: 'APPROVED',
    retentionDays: 7,
    automatedExecutionSupported: false,
    manualHoldSupported: false,
    requiresManualReview: false,
    jobStatus: 'UNAVAILABLE',
    jobStatusSource: 'NO_AUTHORITATIVE_SIGNAL',
    jobName: 'COMMUNITY_MEDIA_SWEEP',
    description:
      'Gỡ bài đăng sẽ lưu tombstone; Phương tiện chưa liên kết bị xóa sau 7 ngày',
    unsupportedCapabilityNotice:
      'Tính năng tự động dọn dẹp phương tiện đang thử nghiệm. Không hỗ trợ xóa tức thì qua quyền quản trị.',
  },
  {
    policyId: 'MB-CONTENT-NOTIFICATION-RETENTION-001',
    name: 'Chính sách bảo lưu hộp thư thông báo',
    ownerService: 'CONTENT',
    version: '1.0',
    status: 'APPROVED',
    retentionDays: 90,
    automatedExecutionSupported: false,
    manualHoldSupported: false,
    requiresManualReview: false,
    jobStatus: 'UNAVAILABLE',
    jobStatusSource: 'NO_AUTHORITATIVE_SIGNAL',
    jobName: 'NOTIFICATION_INBOX_RETENTION',
    description: 'Hộp thư thông báo lưu trữ 90 ngày',
    unsupportedCapabilityNotice:
      'Chức năng tự động dọn dẹp chưa được triển khai tại Content Service (Explicitly Unavailable).',
  },
]
const retentionPolicies = structuredClone(initialRetentionPolicies)

const initialDeletionRequests = [
  {
    requestId: '948f9e80-d3bc-45aa-91f6-044dd5afbf71',
    subjectReference:
      'tombstone:948f9e80d3bc45aa91f6044dd5afbf78e2e001e2e001e2e001e2e001e2e001e2',
    accountStatus: 'DELETION_PENDING',
    status: 'IN_PROGRESS',
    holdType: 'NONE',
    holdReason: null,
    retryCount: 1,
    maxRetries: 3,
    escalationState: 'NONE',
    requestedAt: '2026-10-18T10:00:00Z',
    scheduledExecutionAt: '2026-10-18T10:00:00Z',
    ownerFacts: [
      {
        ownerService: 'IDENTITY',
        status: 'COMPLETED',
        completedAt: '2026-10-18T10:01:00Z',
        evidenceReference:
          'audit:identity:account-deleted:948f9e80-d3bc-45aa-91f6-044dd5afbf71',
      },
      {
        ownerService: 'CARE',
        status: 'PENDING',
      },
    ],
  },
  {
    requestId: '948f9e80-d3bc-45aa-91f6-044dd5afbf72',
    subjectReference:
      'tombstone:bbbb9e80d3bc45aa91f6044dd5afbf78e2e002e2e002e2e002e2e002e2e002e2',
    accountStatus: 'DISABLED',
    status: 'HELD',
    holdType: 'LEGAL_HOLD',
    holdReason: 'STATUTORY_INQUIRY',
    retryCount: 0,
    maxRetries: 3,
    escalationState: 'NONE',
    requestedAt: '2026-10-18T10:30:00Z',
    scheduledExecutionAt: '2026-10-18T10:30:00Z',
    ownerFacts: [
      {
        ownerService: 'IDENTITY',
        status: 'HELD',
        failureReason: 'Active legal hold blocks deletion execution',
      },
    ],
  },
  {
    requestId: '948f9e80-d3bc-45aa-91f6-044dd5afbf73',
    subjectReference:
      'tombstone:cccc9e80d3bc45aa91f6044dd5afbf78e2e003e2e003e2e003e2e003e2e003e2',
    accountStatus: 'DELETION_PENDING',
    status: 'FAILED',
    holdType: 'NONE',
    holdReason: null,
    retryCount: 3,
    maxRetries: 3,
    escalationState: 'RETRY_EXHAUSTED',
    requestedAt: '2026-10-17T08:00:00Z',
    scheduledExecutionAt: '2026-10-17T08:00:00Z',
    ownerFacts: [
      {
        ownerService: 'COMMUNITY',
        status: 'FAILED',
        failureReason:
          'Community service timeout during post de-identification',
      },
    ],
  },
]
const deletionRequests = structuredClone(initialDeletionRequests)

const accessSessions = new Map()
const refreshSessions = new Map()
const anonymousCareSessions = new Map()
const anonymousAssessments = new Map()
const authenticatedAssessments = new Map()
const supportEvaluations = new Map()
const supportEvaluationByPair = new Map()
const screeningEpisodes = new Map()
const careProfiles = new Map()
const careConsents = new Map()
const journalEntries = new Map()
const journalCommands = new Map()
const journalAnalysisJobs = new Map()
const availabilitySlots = new Map()
const availabilityCommands = new Map()
const careAccessToken = 'synthetic-care-e2e-access'
const otherCareAccessToken = 'synthetic-care-e2e-other-access'
const careActor = actors.get('care-e2e@example.com')
const otherCareActor = actors.get('user@example.com')
const resourceAccessToken = 'synthetic-resource-e2e-access'
const resourceActor = actors.get('resource-e2e@example.com')
const releaseAccessToken = 'synthetic-mb273-e2e-access'
const releaseActor = actors.get('mb273-e2e@example.com')
let careNow = new Date('2098-01-01T00:00:00Z')
let progressFault = null
let questionnaireFault = null
let contentFault = null
let journalConflictOnce = false
let journalCreateFailureOnce = false
let journalAnalysisFailureOnce = false
const communityProfiles = new Map()
const communityMedia = new Map()
const communityMediaCreateByKey = new Map()
const communityHiddenContent = new Set()
const communityBlocks = new Set()
const communityReportsByKey = new Map()
const communityModerationCases = []
const communityModerationActionsByKey = new Map()
const communityUnavailablePosts = new Set()
accessSessions.set(careAccessToken, careActor)
accessSessions.set(otherCareAccessToken, otherCareActor)
accessSessions.set(resourceAccessToken, resourceActor)
accessSessions.set(releaseAccessToken, releaseActor)
const state = {
  loginCount: 0,
  accountCount: 0,
  refreshCount: 0,
  logoutCount: 0,
  logoutAllCount: 0,
  verificationRequestCount: 0,
  passwordRecoveryRequestCount: 0,
  passwordResetCount: 0,
  passwordChangeCount: 0,
  questionnaireCount: 0,
  anonymousAssessmentCount: 0,
  authenticatedAssessmentCount: 0,
}

function reset() {
  accessSessions.clear()
  refreshSessions.clear()
  anonymousCareSessions.clear()
  anonymousAssessments.clear()
  authenticatedAssessments.clear()
  supportEvaluations.clear()
  supportEvaluationByPair.clear()
  screeningEpisodes.clear()
  careProfiles.clear()
  careConsents.clear()
  journalEntries.clear()
  journalCommands.clear()
  journalAnalysisJobs.clear()
  communityProfiles.clear()
  communityMedia.clear()
  communityMediaCreateByKey.clear()
  communityHiddenContent.clear()
  communityBlocks.clear()
  communityReportsByKey.clear()
  communityModerationCases.splice(0, communityModerationCases.length)
  communityModerationActionsByKey.clear()
  communityUnavailablePosts.clear()
  availabilitySlots.clear()
  availabilityCommands.clear()
  adminAccounts.splice(
    0,
    adminAccounts.length,
    ...structuredClone(initialAdminAccounts),
  )
  retentionPolicies.splice(
    0,
    retentionPolicies.length,
    ...structuredClone(initialRetentionPolicies),
  )
  deletionRequests.splice(
    0,
    deletionRequests.length,
    ...structuredClone(initialDeletionRequests),
  )
  contentCreateByKey.clear()
  communityCreateByKey.clear()
  communityCommentCreateByKey.clear()
  communityReactionByViewer.clear()
  communityBookmarks.clear()
  communityComments.splice(
    0,
    communityComments.length,
    ...structuredClone(initialCommunityComments),
  )
  communityCommentOwners.clear()
  communityPosts.splice(
    0,
    communityPosts.length,
    ...structuredClone(initialCommunityPosts),
  )
  communityPostOwners.clear()
  communityPostOwners.set(
    '50000000-0000-4000-8000-000000000002',
    actors.get('community-peer@example.com').accountId,
  )
  communityPostVersions.clear()
  communityPostVersions.set('50000000-0000-4000-8000-000000000002', 1)
  contentResources.splice(
    0,
    contentResources.length,
    ...structuredClone(initialContentResources),
  )
  accessSessions.set(careAccessToken, careActor)
  accessSessions.set(otherCareAccessToken, otherCareActor)
  accessSessions.set(resourceAccessToken, resourceActor)
  accessSessions.set(releaseAccessToken, releaseActor)
  careNow = new Date('2098-01-01T00:00:00Z')
  progressFault = null
  questionnaireFault = null
  contentFault = null
  journalConflictOnce = false
  journalCreateFailureOnce = false
  journalAnalysisFailureOnce = false
  careProfiles.set(careActor.accountId, {
    accountId: careActor.accountId,
    displayName: 'Care E2E User',
    dateOfBirth: '2000-01-01',
    gender: null,
    locale: 'vi-VN',
    timezone: 'Asia/Ho_Chi_Minh',
    reminderEnabled: false,
    ...timestamps,
    version: 0,
  })
  careConsents.set(`${otherCareActor.accountId}:PRIVACY_POLICY`, {
    decisionId: '30000000-0000-4000-8000-000000000001',
    consentType: 'PRIVACY_POLICY',
    policyVersion: 'privacy-capstone-v3',
    granted: true,
    decidedAt: careNow.toISOString(),
  })
  const specialist = actors.get('specialist@example.com')
  availabilitySlots.set('60000000-0000-4000-8000-000000000001', {
    id: '60000000-0000-4000-8000-000000000001',
    ownerAccountId: specialist.accountId,
    startAt: '2098-01-02T02:00:00.000Z',
    endAt: '2098-01-02T03:00:00.000Z',
    timezone: 'Asia/Ho_Chi_Minh',
    modality: 'IN_APP_CHAT',
    status: 'ACTIVE',
    withdrawnAt: null,
    createdAt: '2026-09-17T01:00:00.000Z',
    updatedAt: '2026-09-17T01:00:00.000Z',
    version: 0,
  })
  Object.keys(state).forEach((key) => {
    state[key] = 0
  })
}

function json(
  response,
  status,
  body,
  contentType = 'application/json',
  extraHeaders = {},
) {
  response.writeHead(status, {
    'Content-Type': `${contentType}; charset=utf-8`,
    'X-Correlation-Id': correlationId,
    ...extraHeaders,
  })
  response.end(JSON.stringify(body))
}

function problem(response, status, code, title) {
  json(
    response,
    status,
    {
      type: 'about:blank',
      title,
      status,
      code,
      correlationId,
    },
    'application/problem+json',
  )
}

async function readBody(request) {
  const chunks = []
  let size = 0

  for await (const chunk of request) {
    size += chunk.length
    if (size > 16_384) throw new Error('Request body is too large.')
    chunks.push(chunk)
  }

  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function tokenPair(actor, suffix) {
  const accessToken = `synthetic-access-${suffix}`
  const refreshToken = `synthetic-refresh-${suffix}-${'r'.repeat(43)}`
  accessSessions.set(accessToken, actor)
  refreshSessions.set(refreshToken, actor)

  return {
    accessToken,
    tokenType: 'Bearer',
    expiresIn: 900,
    refreshToken,
    refreshExpiresAt: '2099-01-01T00:00:00Z',
  }
}

function account(actor) {
  return {
    accountId: actor.accountId,
    email: [...actors.entries()].find(([, value]) => value === actor)?.[0],
    status: 'ACTIVE',
    roles: actor.roles,
    emailVerified: true,
    ...timestamps,
    version: 0,
  }
}

function bearerToken(request) {
  const authorization = request.headers.authorization ?? ''
  return authorization.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : null
}

function journalActor(request, response) {
  const actor = accessSessions.get(bearerToken(request))
  if (!actor || !actor.roles.includes('USER')) {
    problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
    return null
  }
  return actor
}

function communityAdminActor(request, response) {
  const actor = accessSessions.get(bearerToken(request))
  if (!actor || !actor.roles.includes('ADMIN')) {
    problem(response, 403, 'FORBIDDEN', 'Administrator role is required')
    return null
  }
  return actor
}

function communityPostVisibleTo(post, actor) {
  if (communityUnavailablePosts.has(post.postId)) return false
  if (communityHiddenContent.has(`${actor.accountId}:POST:${post.postId}`))
    return false
  const profileId = post.author.communityProfileId
  return !profileId || !communityBlocks.has(`${actor.accountId}:${profileId}`)
}

function specialistActor(request, response) {
  const actor = accessSessions.get(bearerToken(request))
  if (!actor || !actor.roles.includes('SPECIALIST')) {
    problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
    return null
  }
  return actor
}

function availabilityView(slot) {
  const readiness =
    slot.status === 'WITHDRAWN'
      ? 'WITHDRAWN'
      : Date.parse(slot.startAt) <= Date.now()
        ? 'STARTED'
        : slot.modality === 'IN_APP_VIDEO'
          ? 'VIDEO_DISABLED'
          : 'AVAILABLE'
  return {
    id: slot.id,
    startAt: slot.startAt,
    endAt: slot.endAt,
    timezone: slot.timezone,
    modality: slot.modality,
    status: slot.status,
    readiness,
    withdrawnAt: slot.withdrawnAt,
    createdAt: slot.createdAt,
    updatedAt: slot.updatedAt,
    version: slot.version,
  }
}

function journalCommand(actor, request, fingerprint) {
  const key = request.headers['idempotency-key']
  if (typeof key !== 'string') return { error: 'missing' }
  const commandKey = `${actor.accountId}:${key}`
  const existing = journalCommands.get(commandKey)
  if (!existing) return { commandKey }
  if (existing.fingerprint !== fingerprint) return { error: 'conflict' }
  return { replay: existing }
}

function journalEntry(actor, body) {
  const now = new Date().toISOString()
  return {
    id: body.clientEntryId,
    ownerAccountId: actor.accountId,
    currentRevision: 1,
    occurredAt: body.occurredAt,
    createdAt: now,
    updatedAt: now,
    deleted: false,
    tags: body.tags ?? [],
    mood: body.mood ?? null,
    encryption: {
      algorithm: 'AES-256-GCM',
      keyId: 'e2e-v1',
      encryptedAt: now,
    },
    analysisState: 'not_requested',
    content: {
      text: body.content.text,
      byteLength: Buffer.byteLength(body.content.text, 'utf8'),
    },
  }
}

function journalSummary(entry) {
  return {
    ...entry,
    content: {
      preview: Array.from(entry.content.text).slice(0, 160).join(''),
      byteLength: entry.content.byteLength,
    },
  }
}

function consentKey(accountId, consentType) {
  return `${accountId}:${consentType}`
}

function journalAnalysisResult() {
  return {
    summary:
      'Bản ghi cho thấy bạn đang dành thời gian nhận diện điều gì đã giúp mình trong ngày.',
    contextSignals: ['công việc', 'cuối ngày'],
    emotionIndicators: ['nhẹ nhõm'],
    themes: ['tự quan sát'],
    preferenceSignals: ['khoảng lặng ngắn'],
    barrierSignals: ['ít thời gian'],
    sentiment: 'reflective',
    modelConfidence: 0.82,
    suggestedAction: 'GUIDE_APPROVED_ACTIVITY',
    workload: 'EXACT_REVISION',
    servicePlan: 'FREE',
    entitlementSource: 'DEFAULT_FREE',
    entitlementPolicyVersion: 'journal-analysis-entitlement-v1',
    entitlementVersion: 1,
    routingPolicyVersion: 'journal-action-routing-v1',
    providerApprovalVersion: 'provider-approval-v1',
    provider: 'DETERMINISTIC_FAKE',
    model: 'fixture-reflection-v1',
    promptVersion: 'journal-reflection-v1',
    schemaVersion: 1,
    latencyMs: 45,
    inputTokens: null,
    outputTokens: null,
    estimatedCostMicroUsd: null,
    createdAt: new Date().toISOString(),
  }
}

const careDefinitionId = '20000000-0000-4000-8000-000000000001'
const careQuestionIds = Array.from(
  { length: 9 },
  (_, index) =>
    `20000000-0000-4000-8000-${String(index + 2).padStart(12, '0')}`,
)
const careQuestionPrompts = [
  'Ít quan tâm hoặc niềm vui khi làm việc',
  'Cảm thấy chán nản, buồn rầu hoặc vô vọng',
  'Khó ngủ hoặc duy trì giấc ngủ, hoặc ngủ quá nhiều',
  'Cảm thấy mệt mỏi hoặc có ít năng lượng',
  'Kém ăn hoặc ăn quá nhiều',
  'Cảm thấy tồi tệ về bản thân - hoặc rằng bạn là một kẻ thất bại hoặc đã khiến bản thân hoặc gia đình thất vọng',
  'Khó tập trung vào mọi thứ, chẳng hạn như đọc báo hoặc xem tivi',
  'Di chuyển hoặc nói chậm đến mức người khác có thể nhận thấy? Hoặc ngược lại - bồn chồn hoặc bồn chồn đến mức bạn đã di chuyển xung quanh nhiều hơn bình thường',
  'Suy nghĩ rằng tốt hơn hết là bạn nên chết hoặc làm tổn thương bản thân theo một cách nào đó',
]
const careQuestionnaire = {
  definitionId: careDefinitionId,
  instrument: 'PHQ9',
  version: 'phq9-vi-vn-capstone-v2',
  locale: 'vi-VN',
  title: 'PHQ-9 — Sàng lọc triệu chứng',
  referencePeriodDays: 14,
  scoringVersion: 'phq9-standard-bands-v1',
  responseOptions: [
    { value: 0, label: 'Không có gì' },
    { value: 1, label: 'Vài ngày' },
    { value: 2, label: 'Hơn nửa ngày' },
    { value: 3, label: 'Gần như mỗi ngày' },
  ],
  questions: careQuestionPrompts.map((prompt, index) => ({
    questionId: careQuestionIds[index],
    itemNumber: index + 1,
    prompt,
  })),
  scoreBands: [
    { screeningLevel: 'MINIMAL', minimumScore: 0, maximumScore: 4 },
    { screeningLevel: 'MILD', minimumScore: 5, maximumScore: 9 },
    { screeningLevel: 'MODERATE', minimumScore: 10, maximumScore: 14 },
    {
      screeningLevel: 'MODERATELY_SEVERE',
      minimumScore: 15,
      maximumScore: 19,
    },
    { screeningLevel: 'SEVERE', minimumScore: 20, maximumScore: 27 },
  ],
}

const gadDefinitionId = '20000000-0000-4000-8000-000000000020'
const gadQuestionIds = Array.from(
  { length: 7 },
  (_, index) =>
    `20000000-0000-4000-8000-${String(index + 21).padStart(12, '0')}`,
)
const gadQuestionnaire = {
  definitionId: gadDefinitionId,
  instrument: 'GAD7',
  version: 'gad7-vi-vn-adult-v1',
  locale: 'vi-VN',
  title: 'GAD-7 — Sàng lọc triệu chứng lo âu',
  referencePeriodDays: 14,
  scoringVersion: 'gad7-standard-bands-v1',
  responseOptions: [
    { value: 0, label: 'Không bao giờ (0 ngày nào)' },
    { value: 1, label: 'Vài ngày (1-7 ngày)' },
    { value: 2, label: 'Hơn một nửa số ngày (8-10 ngày)' },
    { value: 3, label: 'Gần như hàng ngày (11-14 ngày)' },
  ],
  questions: [
    'Cảm giác hồi hộp, lo lắng hoặc cáu kỉnh',
    'Không thể dừng hoặc kiểm soát được việc lo lắng',
    'Lo lắng quá nhiều về những điều khác nhau',
    'Không thể thư giãn được',
    'Cảm thấy bồn chồn đến mức mà khó có thể ngồi yên một chỗ',
    'Trở nên dễ bực mình hoặc cáu kỉnh',
    'Cảm thấy sợ như thể có một điều gì đó khủng khiếp có thể xảy ra',
  ].map((prompt, index) => ({
    questionId: gadQuestionIds[index],
    itemNumber: index + 1,
    prompt,
  })),
  scoreBands: [
    { screeningLevel: 'MINIMAL', minimumScore: 0, maximumScore: 4 },
    { screeningLevel: 'MILD', minimumScore: 5, maximumScore: 9 },
    { screeningLevel: 'MODERATE', minimumScore: 10, maximumScore: 14 },
    { screeningLevel: 'SEVERE', minimumScore: 15, maximumScore: 21 },
  ],
}
const careQuestionnaires = new Map([
  [careQuestionnaire.definitionId, careQuestionnaire],
  [gadQuestionnaire.definitionId, gadQuestionnaire],
])

function careAssessment(assessmentId, body, expiresAt) {
  const questionnaire = careQuestionnaires.get(body.questionnaireDefinitionId)
  const totalScore = body.answers.reduce((sum, answer) => sum + answer.value, 0)
  const band = questionnaire.scoreBands.find(
    ({ minimumScore, maximumScore }) =>
      totalScore >= minimumScore && totalScore <= maximumScore,
  )
  const safetyAnswer =
    questionnaire.instrument === 'PHQ9'
      ? body.answers.find((answer) => answer.questionId === careQuestionIds[8])
      : null
  return {
    assessmentId,
    questionnaireDefinitionId: questionnaire.definitionId,
    instrument: questionnaire.instrument,
    questionnaireVersion: questionnaire.version,
    privacyPolicyVersion: 'privacy-capstone-v3',
    submittedAt: careNow.toISOString(),
    voidedAt: null,
    result: {
      totalScore,
      screeningLevel: band.screeningLevel,
      scoringVersion: questionnaire.scoringVersion,
      safetyStatus:
        questionnaire.instrument === 'GAD7'
          ? 'NOT_APPLICABLE'
          : safetyAnswer?.value >= 1
            ? 'POSITIVE_SAFETY_SCREEN'
            : 'NEGATIVE_SAFETY_SCREEN',
      safetyPolicyVersion:
        questionnaire.instrument === 'GAD7'
          ? null
          : 'MB-SAFETY-PHQ9-001/1.0-capstone',
      disclaimerCode: 'SCREENING_NOT_DIAGNOSIS',
    },
    ...(expiresAt ? { expiresAt } : {}),
  }
}

function supportEvaluation(phq9, gad7) {
  const safetyPositive = phq9.result.safetyStatus === 'POSITIVE_SAFETY_SCREEN'
  const moderateOrHigher = new Set(['MODERATE', 'MODERATELY_SEVERE', 'SEVERE'])
  const professional =
    moderateOrHigher.has(phq9.result.screeningLevel) ||
    moderateOrHigher.has(gad7.result.screeningLevel)
  const supportTier = safetyPositive
    ? 'SAFETY_FOLLOW_UP_RECOMMENDED'
    : professional
      ? 'PROFESSIONAL_SUPPORT_RECOMMENDED'
      : 'SELF_GUIDED_SUPPORT'
  const reasonCodes = safetyPositive
    ? ['PHQ9_SAFETY_SCREEN_POSITIVE']
    : professional
      ? [
          ...(moderateOrHigher.has(phq9.result.screeningLevel)
            ? ['PHQ9_MODERATE_OR_HIGHER']
            : []),
          ...(moderateOrHigher.has(gad7.result.screeningLevel)
            ? ['GAD7_MODERATE_OR_HIGHER']
            : []),
        ]
      : ['ALL_SCREENING_LEVELS_MINIMAL_OR_MILD']
  const meaning = (assessment) => ({
    meaningCode: `${assessment.instrument}_${assessment.result.screeningLevel}_14D`,
    contentVersion: 'mb-screening-meaning-vi-vn-v1',
    referencePeriodDays: 14,
    text: `Câu trả lời ${assessment.instrument === 'PHQ9' ? 'PHQ-9' : 'GAD-7'} của bạn thuộc mức triệu chứng ${assessment.result.screeningLevel === 'MINIMAL' ? 'tối thiểu' : assessment.result.screeningLevel === 'MILD' ? 'nhẹ' : assessment.result.screeningLevel === 'MODERATE' ? 'trung bình' : 'nặng'} trong 14 ngày qua.`,
    limitation:
      'Kết quả này chỉ phản ánh câu trả lời tự khai trong 14 ngày qua. Đây là sàng lọc triệu chứng, không phải chẩn đoán y khoa và không thể hiện mức độ bệnh lý tổng thể.',
  })
  const nextStep = safetyPositive
    ? {
        code: 'REVIEW_SAFETY_GUIDANCE',
        contentVersion: 'mb-safety-guidance-vi-vn-v1',
        text: 'Ưu tiên xem hướng dẫn an toàn ngay bên dưới và chủ động tìm hỗ trợ trực tiếp nếu bạn cảm thấy không an toàn.',
        boundary:
          'Kết quả này không xác định ý định, kế hoạch hay mức độ khẩn cấp. MentalBridge không tự động liên hệ người khác, đặt lịch hoặc chia sẻ dữ liệu.',
      }
    : professional
      ? {
          code: 'CONSIDER_PROFESSIONAL_SUPPORT',
          contentVersion: 'mb-support-next-step-vi-vn-v1',
          text: 'Bạn có thể cân nhắc chủ động tìm sự hỗ trợ từ một chuyên gia phù hợp nếu mong muốn.',
          boundary:
            'MentalBridge chưa liên hệ chuyên gia, đặt lịch hoặc chia sẻ dữ liệu của bạn; các hành động đó cần quy trình và sự đồng ý riêng.',
        }
      : {
          code: 'REVIEW_SELF_GUIDED_RESOURCE',
          contentVersion: 'mb-support-next-step-vi-vn-v1',
          text: 'Bạn có thể chọn một tài nguyên tự hỗ trợ đã được MentalBridge rà soát và tiếp tục theo dõi cảm nhận của mình.',
          boundary:
            'Không có cuộc hẹn, liên hệ với chuyên gia, chia sẻ dữ liệu hoặc can thiệp tự động nào được thực hiện.',
        }

  return {
    supportEvaluationId: crypto.randomUUID(),
    policyVersion: 'mb-support-routing-capstone-v1',
    evaluatedAt: careNow.toISOString(),
    supportTier,
    reasonCodes,
    evidence: [phq9, gad7].map((assessment) => ({
      assessmentId: assessment.assessmentId,
      instrument: assessment.instrument,
      questionnaireVersion: assessment.questionnaireVersion,
      scoringVersion: assessment.result.scoringVersion,
      screeningLevel: assessment.result.screeningLevel,
      safetyStatus: assessment.result.safetyStatus,
      meaning: meaning(assessment),
    })),
    nextStep,
    safetyGuidance: safetyPositive
      ? 'Nếu bạn cảm thấy mình không an toàn hoặc có nguy cơ gây hại cho bản thân, hãy chủ động liên hệ dịch vụ khẩn cấp hoặc cơ sở y tế phù hợp tại khu vực của bạn.'
      : null,
    disclaimerCode: 'SCREENING_NOT_DIAGNOSIS',
    disclaimer:
      'Đây là kết quả sàng lọc triệu chứng, không phải chẩn đoán y khoa. MentalBridge không cung cấp dịch vụ ứng cứu khẩn cấp, không giám sát con người 24/7 và không tự động liên hệ bên thứ ba.',
  }
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', `http://${host}:${port}`)

  try {
    if (request.method === 'GET' && url.pathname === '/health') {
      json(response, 200, { status: 'UP' })
      return
    }

    if (request.method === 'GET' && url.pathname === '/api/v1/service-plans') {
      if (!journalActor(request, response)) return
      json(response, 200, {
        plans: [
          {
            planVersionId: '51500000-0000-4000-8000-000000000001',
            planCode: 'FREE',
            version: 'v2-vnd-2026-01',
            displayName: 'Free',
            currency: 'VND',
            priceVnd: 0,
            billingPeriodMonths: 1,
            consultationCredits: 0,
            maxActiveReservations: 0,
            creditAllocationVnd: 0,
            aiQuotaCode: 'FREE_DAILY_5',
            supportPlanEnabled: false,
            entitlements: ['AI_JOURNAL_BASIC'],
            allowedUpgrades: ['PLUS', 'PREMIUM'],
            effectiveFrom: '2026-01-01T00:00:00Z',
          },
          {
            planVersionId: '62200000-0000-4000-8000-000000000002',
            planCode: 'PLUS',
            version: 'sandbox-vnd-2026-10',
            pricingPolicyVersion: 'sandbox-full-price-v1',
            displayName: 'Plus',
            currency: 'VND',
            priceVnd: 5000,
            billingPeriodMonths: 1,
            consultationCredits: 4,
            maxActiveReservations: 2,
            creditAllocationVnd: 300000,
            aiQuotaCode: 'PLUS_STANDARD',
            supportPlanEnabled: true,
            entitlements: ['AI_JOURNAL_PLUS', 'SUPPORT_PLAN'],
            allowedUpgrades: ['PREMIUM'],
            effectiveFrom: '2026-01-01T00:00:00Z',
          },
          {
            planVersionId: '62200000-0000-4000-8000-000000000003',
            planCode: 'PREMIUM',
            version: 'sandbox-vnd-2026-10',
            pricingPolicyVersion: 'sandbox-full-price-v1',
            displayName: 'Premium',
            currency: 'VND',
            priceVnd: 10000,
            billingPeriodMonths: 1,
            consultationCredits: 10,
            maxActiveReservations: 4,
            creditAllocationVnd: 300000,
            aiQuotaCode: 'PREMIUM_ADVANCED',
            supportPlanEnabled: true,
            entitlements: ['AI_JOURNAL_PREMIUM', 'SUPPORT_PLAN'],
            allowedUpgrades: [],
            effectiveFrom: '2026-01-01T00:00:00Z',
          },
        ],
        checkoutEnabled: true,
        paymentProvider: 'MOMO',
        generatedAt: new Date().toISOString(),
      })
      return
    }

    if (request.method === 'GET' && url.pathname === '/api/v1/payments') {
      if (!journalActor(request, response)) return
      json(response, 200, {
        items: [],
        count: 0,
        generatedAt: new Date().toISOString(),
      })
      return
    }

    if (
      request.method === 'GET' &&
      url.pathname === '/api/v1/service-credits'
    ) {
      const actor = journalActor(request, response)
      if (!actor) return
      const paidSubscription = bearerToken(request) === otherCareAccessToken
      json(response, 200, {
        accountId: actor.accountId,
        packageCode: 'PLUS',
        source: paidSubscription ? 'PAID' : 'DEMO',
        sourceReference: paidSubscription
          ? '51500000-0000-4000-8000-000000000051'
          : 'controlled-e2e-mb-558',
        periodStart: '2098-01-01T00:00:00Z',
        periodEnd: '2098-02-01T00:00:00Z',
        policyVersion: 'consultation-credit-v2',
        balance: {
          available: 4,
          held: 0,
          consumed: 0,
          forfeited: 0,
          total: 4,
          releasedTransitions: 0,
        },
        reservationCapacity: {
          active: 1,
          maximum: 2,
          remaining: 1,
        },
        history: [
          {
            eventId: '0f31cf85-4538-4e7d-8ba8-d2646ce44e3f',
            creditId: 'fbd686b0-29c1-4a0b-8255-b61da0aff407',
            eventType: 'PROVISIONED',
            source: paidSubscription ? 'PAID' : 'DEMO',
            packageCode: 'PLUS',
            policyVersion: 'consultation-credit-v2',
            appointmentId: null,
            occurredAt: '2098-01-01T00:00:00Z',
          },
        ],
        generatedAt: new Date().toISOString(),
        entitlementState: 'ACTIVE',
        supportPlanEnabled: true,
      })
      return
    }

    if (
      request.method === 'GET' &&
      url.pathname === '/api/v1/availability-slots'
    ) {
      const actor = specialistActor(request, response)
      if (!actor) return
      const includeWithdrawn =
        url.searchParams.get('includeWithdrawn') === 'true'
      const items = [...availabilitySlots.values()]
        .filter(
          (slot) =>
            slot.ownerAccountId === actor.accountId &&
            (includeWithdrawn || slot.status === 'ACTIVE'),
        )
        .sort((left, right) => left.startAt.localeCompare(right.startAt))
        .map(availabilityView)
      json(response, 200, {
        items,
        count: items.length,
        generatedAt: new Date().toISOString(),
        videoPublishingEnabled: false,
      })
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/v1/availability-slots'
    ) {
      const actor = specialistActor(request, response)
      if (!actor) return
      const key = request.headers['idempotency-key']
      if (typeof key !== 'string') {
        problem(
          response,
          400,
          'VALIDATION_FAILED',
          'Idempotency key is required',
        )
        return
      }
      const body = await readBody(request)
      const fingerprint = JSON.stringify(body)
      const commandKey = `${actor.accountId}:${key}`
      const replay = availabilityCommands.get(commandKey)
      if (replay) {
        if (replay.fingerprint !== fingerprint) {
          problem(
            response,
            409,
            'IDEMPOTENCY_KEY_REUSED',
            'Idempotency key was reused',
          )
          return
        }
        json(response, 201, availabilityView(replay.slot), 'application/json', {
          ETag: `"${replay.slot.version}"`,
        })
        return
      }
      if (
        !['IN_APP_CHAT', 'IN_APP_VIDEO'].includes(body.modality) ||
        body.modality === 'IN_APP_VIDEO' ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(
          body.startAt,
        ) ||
        Date.parse(body.endAt) - Date.parse(body.startAt) !== 3_600_000
      ) {
        problem(
          response,
          body.modality === 'IN_APP_VIDEO' ? 409 : 422,
          body.modality === 'IN_APP_VIDEO'
            ? 'VIDEO_AVAILABILITY_DISABLED'
            : 'VALIDATION_FAILED',
          'Availability slot is invalid',
        )
        return
      }
      try {
        new Intl.DateTimeFormat('en', { timeZone: body.timezone })
      } catch {
        problem(response, 422, 'VALIDATION_FAILED', 'Timezone is invalid')
        return
      }
      const overlap = [...availabilitySlots.values()].some(
        (slot) =>
          slot.ownerAccountId === actor.accountId &&
          slot.status === 'ACTIVE' &&
          Date.parse(slot.startAt) < Date.parse(body.endAt) &&
          Date.parse(slot.endAt) > Date.parse(body.startAt),
      )
      if (overlap) {
        problem(
          response,
          409,
          'AVAILABILITY_SLOT_OVERLAP',
          'Availability overlaps',
        )
        return
      }
      const now = new Date().toISOString()
      const slot = {
        id: crypto.randomUUID(),
        ownerAccountId: actor.accountId,
        ...body,
        status: 'ACTIVE',
        withdrawnAt: null,
        createdAt: now,
        updatedAt: now,
        version: 0,
      }
      availabilitySlots.set(slot.id, slot)
      availabilityCommands.set(commandKey, { fingerprint, slot })
      json(response, 201, availabilityView(slot), 'application/json', {
        ETag: '"0"',
      })
      return
    }

    const availabilityResource = url.pathname.match(
      /^\/api\/v1\/availability-slots\/([0-9a-f-]+)$/i,
    )
    if (request.method === 'DELETE' && availabilityResource) {
      const actor = specialistActor(request, response)
      if (!actor) return
      const slot = availabilitySlots.get(availabilityResource[1])
      if (!slot || slot.ownerAccountId !== actor.accountId) {
        problem(response, 404, 'AVAILABILITY_SLOT_NOT_FOUND', 'Slot not found')
        return
      }
      if (request.headers['if-match'] !== `"${slot.version}"`) {
        problem(response, 412, 'VERSION_CONFLICT', 'Slot changed')
        return
      }
      if (slot.status !== 'ACTIVE') {
        problem(
          response,
          409,
          'AVAILABILITY_SLOT_WITHDRAWN',
          'Slot was withdrawn',
        )
        return
      }
      slot.status = 'WITHDRAWN'
      slot.withdrawnAt = new Date().toISOString()
      slot.updatedAt = slot.withdrawnAt
      slot.version += 1
      json(response, 200, availabilityView(slot), 'application/json', {
        ETag: `"${slot.version}"`,
      })
      return
    }

    if (
      request.method === 'GET' &&
      url.pathname === '/api/v1/community/topics'
    ) {
      if (!journalActor(request, response)) return
      json(response, 200, communityTopics)
      return
    }

    if (url.pathname === '/api/v1/community/profile') {
      const actor = journalActor(request, response)
      if (!actor) return
      const current = communityProfiles.get(actor.accountId)
      if (request.method === 'GET') {
        if (!current) {
          problem(
            response,
            404,
            'COMMUNITY_PROFILE_NOT_FOUND',
            'Community profile was not found',
          )
          return
        }
        json(response, 200, current, 'application/json', {
          ETag: `"${current.version}"`,
        })
        return
      }
      if (request.method === 'PUT') {
        const expected = current ? `"${current.version}"` : undefined
        if (
          (current && request.headers['if-match'] !== expected) ||
          (!current && request.headers['if-match'])
        ) {
          problem(
            response,
            412,
            'COMMUNITY_PROFILE_VERSION_MISMATCH',
            'Community profile changed',
          )
          return
        }
        const body = await readBody(request)
        const now = new Date().toISOString()
        const saved = {
          communityProfileId:
            current?.communityProfileId ??
            '51000000-0000-4000-8000-000000000099',
          displayName: body.displayName,
          avatarPreset: body.avatarPreset,
          status: 'ACTIVE',
          version: current ? current.version + 1 : 0,
          createdAt: current?.createdAt ?? now,
          updatedAt: now,
        }
        communityProfiles.set(actor.accountId, saved)
        json(response, current ? 200 : 201, saved, 'application/json', {
          ETag: `"${saved.version}"`,
        })
        return
      }
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/v1/community/media/upload-intents'
    ) {
      const actor = journalActor(request, response)
      if (!actor) return
      const key = request.headers['idempotency-key']
      if (typeof key !== 'string') {
        problem(
          response,
          400,
          'VALIDATION_FAILED',
          'Idempotency key is required',
        )
        return
      }
      const body = await readBody(request)
      const commandKey = `${actor.accountId}:${key}`
      const fingerprint = JSON.stringify(body)
      const replay = communityMediaCreateByKey.get(commandKey)
      if (replay) {
        if (replay.fingerprint !== fingerprint) {
          problem(response, 409, 'IDEMPOTENCY_KEY_REUSED', 'Key was reused')
          return
        }
        json(response, 201, replay.intent)
        return
      }
      const mediaId = crypto.randomUUID()
      const now = new Date().toISOString()
      const intent = {
        mediaId,
        state: 'PENDING',
        uploadUrl: `https://api.cloudinary.com/v1_1/mentalbridge-fixture/${body.mediaType === 'VIDEO' ? 'video' : 'image'}/upload`,
        expiresAt: '2099-01-01T00:00:00Z',
        uploadFields: {
          api_key: 'fixture-public-key',
          public_id: `community/${actor.accountId}/${mediaId}`,
          signature: 'fixture-signature',
          timestamp: '4070908800',
        },
        version: 0,
      }
      communityMedia.set(mediaId, {
        mediaId,
        ownerAccountId: actor.accountId,
        mediaType: body.mediaType,
        fileName: body.fileName,
        state: 'PENDING',
        version: 0,
        createdAt: now,
        updatedAt: now,
      })
      communityMediaCreateByKey.set(commandKey, { fingerprint, intent })
      json(response, 201, intent)
      return
    }

    const communityMediaFinalize = url.pathname.match(
      /^\/api\/v1\/community\/media\/([0-9a-f-]+)\/finalize$/i,
    )
    if (request.method === 'POST' && communityMediaFinalize) {
      const actor = journalActor(request, response)
      if (!actor) return
      const media = communityMedia.get(communityMediaFinalize[1])
      if (!media || media.ownerAccountId !== actor.accountId) {
        problem(response, 404, 'COMMUNITY_MEDIA_NOT_FOUND', 'Media not found')
        return
      }
      media.state = 'READY'
      media.version = 1
      media.updatedAt = new Date().toISOString()
      json(response, 200, {
        mediaId: media.mediaId,
        mediaType: media.mediaType,
        state: media.state,
        version: media.version,
        createdAt: media.createdAt,
        updatedAt: media.updatedAt,
      })
      return
    }

    const communityMediaResource = url.pathname.match(
      /^\/api\/v1\/community\/media\/([0-9a-f-]+)$/i,
    )
    if (request.method === 'DELETE' && communityMediaResource) {
      const actor = journalActor(request, response)
      if (!actor) return
      const media = communityMedia.get(communityMediaResource[1])
      if (!media || media.ownerAccountId !== actor.accountId) {
        problem(response, 404, 'COMMUNITY_MEDIA_NOT_FOUND', 'Media not found')
        return
      }
      if (request.headers['if-match'] !== `"${media.version}"`) {
        problem(
          response,
          412,
          'COMMUNITY_MEDIA_VERSION_MISMATCH',
          'Media changed',
        )
        return
      }
      communityMedia.delete(media.mediaId)
      response.writeHead(204, { 'X-Correlation-Id': correlationId })
      response.end()
      return
    }

    if (
      request.method === 'GET' &&
      url.pathname === '/api/v1/community/saved-posts'
    ) {
      const actor = journalActor(request, response)
      if (!actor) return
      const cursor = url.searchParams.get('cursor')
      const matching = communityPosts.filter(
        (post) =>
          communityBookmarks.has(`${actor.accountId}:${post.postId}`) &&
          communityPostVisibleTo(post, actor),
      )
      const offset = cursor === 'community-saved-next' ? 1 : 0
      const items = matching
        .slice(offset, offset + 1)
        .map(({ content, ...post }) => ({
          ...post,
          contentPreview: content,
          viewerState: {
            reaction:
              communityReactionByViewer.get(
                `${actor.accountId}:${post.postId}`,
              ) ?? null,
            bookmarked: true,
          },
        }))
      const hasMore = offset + items.length < matching.length
      json(response, 200, {
        items,
        nextCursor: hasMore ? 'community-saved-next' : null,
        hasMore,
      })
      return
    }

    if (request.method === 'GET' && url.pathname === '/api/v1/community/feed') {
      const actor = journalActor(request, response)
      if (!actor) return
      const topics = url.searchParams.getAll('topic')
      const cursor = url.searchParams.get('cursor')
      const visiblePosts = communityPosts.filter(
        (post) => post.kind === 'POST' && communityPostVisibleTo(post, actor),
      )
      const matching = topics.length
        ? visiblePosts.filter((post) =>
            post.topics.some((topic) => topics.includes(topic)),
          )
        : visiblePosts
      const offset = cursor === 'community-next' ? 1 : 0
      const items = matching
        .slice(offset, offset + 1)
        .map(({ content, ...post }) => {
          const viewerKey = `${actor.accountId}:${post.postId}`
          return {
            ...post,
            contentPreview: content,
            viewerState: {
              reaction: communityReactionByViewer.get(viewerKey) ?? null,
              bookmarked: communityBookmarks.has(viewerKey),
            },
          }
        })
      const hasMore = offset + items.length < matching.length
      json(response, 200, {
        items,
        nextCursor: hasMore ? 'community-next' : null,
        hasMore,
      })
      return
    }

    if (
      request.method === 'GET' &&
      url.pathname === '/api/v1/community/reels'
    ) {
      const actor = journalActor(request, response)
      if (!actor) return
      const items = communityPosts
        .filter(
          (post) => post.kind === 'REEL' && communityPostVisibleTo(post, actor),
        )
        .map(({ content, ...post }) => ({
          ...post,
          contentPreview: content,
          viewerState: {
            reaction:
              communityReactionByViewer.get(
                `${actor.accountId}:${post.postId}`,
              ) ?? null,
            bookmarked: communityBookmarks.has(
              `${actor.accountId}:${post.postId}`,
            ),
          },
        }))
      json(response, 200, { items, nextCursor: null, hasMore: false })
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/v1/community/posts'
    ) {
      const actor = journalActor(request, response)
      if (!actor) return
      const key = request.headers['idempotency-key']
      if (typeof key !== 'string') {
        problem(
          response,
          400,
          'VALIDATION_FAILED',
          'Idempotency key is required',
        )
        return
      }
      const body = await readBody(request)
      const commandKey = `${actor.accountId}:${key}`
      const fingerprint = JSON.stringify(body)
      const existing = communityCreateByKey.get(commandKey)
      if (existing) {
        if (existing.fingerprint !== fingerprint) {
          problem(response, 409, 'IDEMPOTENCY_KEY_REUSED', 'Key was reused')
          return
        }
        json(response, 201, existing.post, 'application/json', {
          ETag: `"${communityPostVersions.get(existing.post.postId)}"`,
        })
        return
      }
      const now = new Date().toISOString()
      const attachedMedia = (body.mediaIds ?? []).flatMap((mediaId) => {
        const media = communityMedia.get(mediaId)
        if (
          !media ||
          media.ownerAccountId !== actor.accountId ||
          media.state !== 'READY'
        )
          return []
        return [
          {
            mediaId: media.mediaId,
            type: media.mediaType,
            url: `https://res.cloudinary.com/mentalbridge-fixture/${media.mediaType === 'VIDEO' ? 'video' : 'image'}/upload/${media.mediaId}`,
            width: media.mediaType === 'IMAGE' ? 1 : null,
            height: media.mediaType === 'IMAGE' ? 1 : null,
            durationSeconds: media.mediaType === 'VIDEO' ? 1 : null,
            altText: media.fileName,
          },
        ]
      })
      const post = {
        postId: crypto.randomUUID(),
        author:
          body.authorMode === 'ANONYMOUS'
            ? {
                communityProfileId: null,
                displayName: 'Thành viên ẩn danh',
                avatarPreset: null,
                state: 'ANONYMOUS',
              }
            : {
                communityProfileId: crypto.randomUUID(),
                displayName: 'Thành viên MentalBridge',
                state: 'ACTIVE',
              },
        kind: body.kind ?? 'POST',
        content: body.content,
        topics: body.topics,
        media: attachedMedia,
        mediaAvailability: attachedMedia.length > 0 ? 'READY' : 'NONE',
        resourceAttachment: body.resourceId
          ? { resourceId: body.resourceId }
          : null,
        sensitiveContentWarning: body.sensitiveContentWarning ?? null,
        counts: { comments: 0, reactions: 0 },
        viewerState: { reaction: null, bookmarked: false },
        publishedAt: now,
        updatedAt: now,
      }
      communityPosts.unshift(post)
      communityPostOwners.set(post.postId, actor.accountId)
      communityPostVersions.set(post.postId, 1)
      communityCreateByKey.set(commandKey, { fingerprint, post })
      json(response, 201, post, 'application/json', { ETag: '"1"' })
      return
    }

    const communityReaction = url.pathname.match(
      /^\/api\/v1\/community\/posts\/([0-9a-f-]+)\/reaction$/i,
    )
    if (communityReaction) {
      const actor = journalActor(request, response)
      if (!actor) return
      const post = communityPosts.find(
        (candidate) =>
          candidate.postId === communityReaction[1] &&
          communityPostVisibleTo(candidate, actor),
      )
      if (!post) {
        problem(response, 404, 'COMMUNITY_POST_NOT_FOUND', 'Post not found')
        return
      }
      const viewerKey = `${actor.accountId}:${post.postId}`
      if (request.method === 'PUT') {
        const body = await readBody(request)
        if (
          ![
            'LIKE',
            'SUPPORT',
            'THANK_YOU',
            'RELATE',
            'EMPATHY',
            'CHEER',
            'GROWTH',
          ].includes(body.reaction)
        ) {
          problem(response, 400, 'VALIDATION_FAILED', 'Reaction is invalid')
          return
        }
        if (!communityReactionByViewer.has(viewerKey)) {
          post.counts.reactions += 1
        }
        communityReactionByViewer.set(viewerKey, body.reaction)
        json(response, 200, {
          postId: post.postId,
          reaction: body.reaction,
        })
        return
      }
      if (request.method === 'DELETE') {
        if (communityReactionByViewer.delete(viewerKey)) {
          post.counts.reactions = Math.max(0, post.counts.reactions - 1)
        }
        response.writeHead(204, { 'X-Correlation-Id': correlationId })
        response.end()
        return
      }
    }

    const communityBookmark = url.pathname.match(
      /^\/api\/v1\/community\/posts\/([0-9a-f-]+)\/bookmark$/i,
    )
    if (communityBookmark) {
      const actor = journalActor(request, response)
      if (!actor) return
      const post = communityPosts.find(
        (candidate) =>
          candidate.postId === communityBookmark[1] &&
          communityPostVisibleTo(candidate, actor),
      )
      if (!post) {
        problem(response, 404, 'COMMUNITY_POST_NOT_FOUND', 'Post not found')
        return
      }
      const viewerKey = `${actor.accountId}:${post.postId}`
      if (request.method === 'PUT') {
        communityBookmarks.add(viewerKey)
        response.writeHead(204, { 'X-Correlation-Id': correlationId })
        response.end()
        return
      }
      if (request.method === 'DELETE') {
        communityBookmarks.delete(viewerKey)
        response.writeHead(204, { 'X-Correlation-Id': correlationId })
        response.end()
        return
      }
    }

    const communityPostDetail = url.pathname.match(
      /^\/api\/v1\/community\/posts\/([0-9a-f-]+)$/i,
    )
    if (request.method === 'GET' && communityPostDetail) {
      const actor = journalActor(request, response)
      if (!actor) return
      const post = communityPosts.find(
        (candidate) =>
          candidate.postId === communityPostDetail[1] &&
          communityPostVisibleTo(candidate, actor),
      )
      if (!post) {
        problem(response, 404, 'COMMUNITY_POST_NOT_FOUND', 'Post not found')
      } else {
        const owner = communityPostOwners.get(post.postId)
        const viewerKey = `${actor.accountId}:${post.postId}`
        json(
          response,
          200,
          {
            ...post,
            viewerState: {
              reaction: communityReactionByViewer.get(viewerKey) ?? null,
              bookmarked: communityBookmarks.has(viewerKey),
            },
          },
          'application/json',
          owner === actor.accountId
            ? { ETag: `"${communityPostVersions.get(post.postId)}"` }
            : {},
        )
      }
      return
    }

    if (request.method === 'PATCH' && communityPostDetail) {
      const actor = journalActor(request, response)
      if (!actor) return
      const post = communityPosts.find(
        ({ postId }) => postId === communityPostDetail[1],
      )
      if (!post || communityPostOwners.get(post.postId) !== actor.accountId) {
        problem(response, 404, 'COMMUNITY_POST_NOT_FOUND', 'Post not found')
        return
      }
      const version = communityPostVersions.get(post.postId)
      if (request.headers['if-match'] !== `"${version}"`) {
        problem(
          response,
          412,
          'COMMUNITY_POST_VERSION_MISMATCH',
          'Post changed',
        )
        return
      }
      const body = await readBody(request)
      post.content = body.content
      post.topics = body.topics
      post.resourceAttachment = body.resourceId
        ? { resourceId: body.resourceId }
        : null
      post.sensitiveContentWarning = body.sensitiveContentWarning ?? null
      if (body.authorMode === 'ANONYMOUS') {
        post.author = {
          communityProfileId: null,
          displayName: 'Thành viên ẩn danh',
          avatarPreset: null,
          state: 'ANONYMOUS',
        }
      } else if (body.authorMode === 'PROFILE') {
        post.author = {
          communityProfileId: crypto.randomUUID(),
          displayName: 'Thành viên MentalBridge',
          state: 'ACTIVE',
        }
      }
      post.updatedAt = new Date().toISOString()
      communityPostVersions.set(post.postId, version + 1)
      json(response, 200, post, 'application/json', {
        ETag: `"${version + 1}"`,
      })
      return
    }

    if (request.method === 'DELETE' && communityPostDetail) {
      const actor = journalActor(request, response)
      if (!actor) return
      const index = communityPosts.findIndex(
        ({ postId }) => postId === communityPostDetail[1],
      )
      const post = communityPosts[index]
      if (!post || communityPostOwners.get(post.postId) !== actor.accountId) {
        problem(response, 404, 'COMMUNITY_POST_NOT_FOUND', 'Post not found')
        return
      }
      const version = communityPostVersions.get(post.postId)
      if (request.headers['if-match'] !== `"${version}"`) {
        problem(
          response,
          412,
          'COMMUNITY_POST_VERSION_MISMATCH',
          'Post changed',
        )
        return
      }
      communityPosts.splice(index, 1)
      communityPostOwners.delete(post.postId)
      communityPostVersions.delete(post.postId)
      response.writeHead(204, { 'X-Correlation-Id': correlationId })
      response.end()
      return
    }

    const communityCommentCollection = url.pathname.match(
      /^\/api\/v1\/community\/posts\/([0-9a-f-]+)\/comments$/i,
    )
    if (communityCommentCollection) {
      const actor = journalActor(request, response)
      if (!actor) return
      const post = communityPosts.find(
        (candidate) =>
          candidate.postId === communityCommentCollection[1] &&
          communityPostVisibleTo(candidate, actor),
      )
      if (!post) {
        problem(response, 404, 'COMMUNITY_POST_NOT_FOUND', 'Post not found')
        return
      }
      if (request.method === 'GET') {
        const offset = Number(url.searchParams.get('cursor') ?? 0)
        const limit = Number(url.searchParams.get('limit') ?? 20)
        const matching = communityComments.filter(
          (comment) => comment.postId === post.postId,
        )
        const items = matching.slice(offset, offset + limit)
        const nextOffset = offset + items.length
        json(response, 200, {
          items,
          nextCursor: nextOffset < matching.length ? String(nextOffset) : null,
          hasMore: nextOffset < matching.length,
        })
        return
      }
      if (request.method === 'POST') {
        const key = request.headers['idempotency-key']
        if (typeof key !== 'string') {
          problem(
            response,
            400,
            'VALIDATION_FAILED',
            'Idempotency key is required',
          )
          return
        }
        const body = await readBody(request)
        const parent = body.parentCommentId
          ? communityComments.find(
              (comment) =>
                comment.commentId === body.parentCommentId &&
                comment.postId === post.postId &&
                comment.parentCommentId === null &&
                comment.state === 'ACTIVE',
            )
          : null
        if (body.parentCommentId && !parent) {
          problem(
            response,
            404,
            'COMMUNITY_COMMENT_NOT_FOUND',
            'Comment not found',
          )
          return
        }
        const commandKey = `${actor.accountId}:${key}`
        const fingerprint = JSON.stringify({ postId: post.postId, ...body })
        const replay = communityCommentCreateByKey.get(commandKey)
        if (replay) {
          if (replay.fingerprint !== fingerprint) {
            problem(response, 409, 'IDEMPOTENCY_KEY_REUSED', 'Key was reused')
            return
          }
          json(response, 201, replay.comment, 'application/json', {
            ETag: `"${replay.comment.version}"`,
          })
          return
        }
        const now = new Date().toISOString()
        let profile = communityProfiles.get(actor.accountId)
        if (!profile) {
          profile = {
            communityProfileId: crypto.randomUUID(),
            displayName: 'Thành viên MentalBridge',
            avatarPreset: null,
            status: 'ACTIVE',
            version: 0,
            createdAt: now,
            updatedAt: now,
          }
          communityProfiles.set(actor.accountId, profile)
        }
        const comment = {
          commentId: crypto.randomUUID(),
          postId: post.postId,
          parentCommentId: body.parentCommentId,
          author: {
            communityProfileId: profile.communityProfileId,
            displayName: profile.displayName,
            avatarPreset: profile.avatarPreset,
            state: 'ACTIVE',
          },
          content: body.content,
          state: 'ACTIVE',
          version: 0,
          createdAt: now,
          updatedAt: now,
        }
        communityComments.push(comment)
        communityCommentOwners.set(comment.commentId, actor.accountId)
        communityCommentCreateByKey.set(commandKey, { fingerprint, comment })
        post.counts.comments += 1
        json(response, 201, comment, 'application/json', { ETag: '"0"' })
        return
      }
    }

    const communityCommentResource = url.pathname.match(
      /^\/api\/v1\/community\/comments\/([0-9a-f-]+)$/i,
    )
    if (communityCommentResource) {
      const actor = journalActor(request, response)
      if (!actor) return
      const comment = communityComments.find(
        ({ commentId }) => commentId === communityCommentResource[1],
      )
      if (
        !comment ||
        comment.state !== 'ACTIVE' ||
        communityCommentOwners.get(comment.commentId) !== actor.accountId
      ) {
        problem(
          response,
          404,
          'COMMUNITY_COMMENT_NOT_FOUND',
          'Comment not found',
        )
        return
      }
      if (request.headers['if-match'] !== `"${comment.version}"`) {
        problem(
          response,
          412,
          'COMMUNITY_COMMENT_VERSION_MISMATCH',
          'Comment changed',
        )
        return
      }
      if (request.method === 'PATCH') {
        const body = await readBody(request)
        comment.content = body.content
        comment.updatedAt = new Date().toISOString()
        comment.version += 1
        json(response, 200, comment, 'application/json', {
          ETag: `"${comment.version}"`,
        })
        return
      }
      if (request.method === 'DELETE') {
        comment.content = 'Bình luận đã được người viết xóa.'
        comment.state = 'OWNER_DELETED'
        comment.updatedAt = new Date().toISOString()
        comment.version += 1
        const post = communityPosts.find(
          ({ postId }) => postId === comment.postId,
        )
        if (post) post.counts.comments = Math.max(0, post.counts.comments - 1)
        response.writeHead(204, { 'X-Correlation-Id': correlationId })
        response.end()
        return
      }
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/v1/community/reports'
    ) {
      const actor = journalActor(request, response)
      if (!actor) return
      const key = request.headers['idempotency-key']
      if (typeof key !== 'string') {
        problem(
          response,
          400,
          'VALIDATION_FAILED',
          'Idempotency key is required',
        )
        return
      }
      const body = await readBody(request)
      const commandKey = `${actor.accountId}:${key}`
      const fingerprint = JSON.stringify(body)
      const replay = communityReportsByKey.get(commandKey)
      if (replay) {
        if (replay !== fingerprint) {
          problem(response, 409, 'IDEMPOTENCY_KEY_REUSED', 'Key was reused')
          return
        }
        response.writeHead(202, { 'X-Correlation-Id': correlationId })
        response.end()
        return
      }
      const post =
        body.targetType === 'POST'
          ? communityPosts.find(
              (candidate) =>
                candidate.postId === body.targetId &&
                communityPostVisibleTo(candidate, actor),
            )
          : null
      const comment =
        body.targetType === 'COMMENT'
          ? communityComments.find(
              (candidate) =>
                candidate.commentId === body.targetId &&
                candidate.state === 'ACTIVE',
            )
          : null
      if (!post && !comment) {
        problem(response, 404, 'COMMUNITY_TARGET_NOT_FOUND', 'Target not found')
        return
      }
      const now = new Date().toISOString()
      let moderationCase = communityModerationCases.find(
        (candidate) =>
          candidate.targetType === body.targetType &&
          candidate.targetId === body.targetId,
      )
      if (!moderationCase) {
        moderationCase = {
          caseId: crypto.randomUUID(),
          targetType: body.targetType,
          targetId: body.targetId,
          state: 'OPEN',
          priority:
            body.reason === 'SELF_HARM_OR_CRISIS_CONCERN' ? 'HIGH' : 'NORMAL',
          reportReasons: [body.reason],
          reportContexts: body.details ? [body.details] : [],
          evidence: {
            content: post?.content ?? comment.content,
            state: 'ACTIVE',
            version: post
              ? communityPostVersions.get(post.postId)
              : comment.version,
            media: [],
          },
          actions: [],
          createdAt: now,
          updatedAt: now,
          version: 0,
        }
        communityModerationCases.push(moderationCase)
      } else {
        if (!moderationCase.reportReasons.includes(body.reason))
          moderationCase.reportReasons.push(body.reason)
        if (body.details) moderationCase.reportContexts.push(body.details)
        if (body.reason === 'SELF_HARM_OR_CRISIS_CONCERN')
          moderationCase.priority = 'HIGH'
        moderationCase.updatedAt = now
        moderationCase.version += 1
      }
      communityReportsByKey.set(commandKey, fingerprint)
      response.writeHead(202, { 'X-Correlation-Id': correlationId })
      response.end()
      return
    }

    const communityHiddenContentResource = url.pathname.match(
      /^\/api\/v1\/community\/hidden-content\/(POST|COMMENT)\/([0-9a-f-]+)$/i,
    )
    if (request.method === 'PUT' && communityHiddenContentResource) {
      const actor = journalActor(request, response)
      if (!actor) return
      communityHiddenContent.add(
        `${actor.accountId}:${communityHiddenContentResource[1].toUpperCase()}:${communityHiddenContentResource[2]}`,
      )
      response.writeHead(204, { 'X-Correlation-Id': correlationId })
      response.end()
      return
    }

    const communityBlockResource = url.pathname.match(
      /^\/api\/v1\/community\/blocks\/([0-9a-f-]+)$/i,
    )
    if (communityBlockResource) {
      const actor = journalActor(request, response)
      if (!actor) return
      const blockKey = `${actor.accountId}:${communityBlockResource[1]}`
      if (request.method === 'PUT') communityBlocks.add(blockKey)
      else if (request.method === 'DELETE') communityBlocks.delete(blockKey)
      else return
      response.writeHead(204, { 'X-Correlation-Id': correlationId })
      response.end()
      return
    }

    if (
      request.method === 'GET' &&
      url.pathname === '/api/v1/community/admin/operations/summary'
    ) {
      if (!communityAdminActor(request, response)) return
      json(response, 200, {
        source: 'COMMUNITY',
        asOf: new Date().toISOString(),
        openModerationCases: communityModerationCases.filter(
          (item) => item.state !== 'RESOLVED',
        ).length,
        totalModerationCases: communityModerationCases.length,
      })
      return
    }

    if (
      request.method === 'GET' &&
      url.pathname === '/api/v1/community/admin/moderation-cases'
    ) {
      if (!communityAdminActor(request, response)) return
      const stateFilter = url.searchParams.get('state')
      const targetTypeFilter = url.searchParams.get('targetType')
      const priorityFilter = url.searchParams.get('priority')
      json(
        response,
        200,
        communityModerationCases.filter(
          (item) =>
            (!stateFilter || item.state === stateFilter) &&
            (!targetTypeFilter || item.targetType === targetTypeFilter) &&
            (!priorityFilter || item.priority === priorityFilter),
        ),
      )
      return
    }

    const communityModerationAction = url.pathname.match(
      /^\/api\/v1\/community\/admin\/moderation-cases\/([0-9a-f-]+)\/actions$/i,
    )
    if (request.method === 'POST' && communityModerationAction) {
      const actor = communityAdminActor(request, response)
      if (!actor) return
      const moderationCase = communityModerationCases.find(
        (candidate) => candidate.caseId === communityModerationAction[1],
      )
      if (!moderationCase) {
        problem(
          response,
          404,
          'COMMUNITY_MODERATION_CASE_NOT_FOUND',
          'Moderation case not found',
        )
        return
      }
      const key = request.headers['idempotency-key']
      if (typeof key !== 'string') {
        problem(
          response,
          400,
          'VALIDATION_FAILED',
          'Idempotency key is required',
        )
        return
      }
      const body = await readBody(request)
      const commandKey = `${actor.accountId}:${key}`
      const fingerprint = JSON.stringify(body)
      const replay = communityModerationActionsByKey.get(commandKey)
      if (replay) {
        if (replay.fingerprint !== fingerprint) {
          problem(response, 409, 'IDEMPOTENCY_KEY_REUSED', 'Key was reused')
          return
        }
        json(response, 201, replay.moderationCase)
        return
      }
      const post = communityPosts.find(
        (candidate) => candidate.postId === moderationCase.targetId,
      )
      const priorState = communityUnavailablePosts.has(moderationCase.targetId)
        ? 'MODERATION_HIDDEN'
        : (post?.sensitiveContentWarning ?? 'ACTIVE')
      if (body.action === 'HIDE' || body.action === 'REMOVE')
        communityUnavailablePosts.add(moderationCase.targetId)
      if (body.action === 'RESTORE')
        communityUnavailablePosts.delete(moderationCase.targetId)
      if (post && body.action === 'APPLY_SENSITIVE_WARNING')
        post.sensitiveContentWarning = 'SENSITIVE_CONTENT'
      if (post && body.action === 'REMOVE_SENSITIVE_WARNING')
        post.sensitiveContentWarning = null
      const resultingState =
        body.action === 'HIDE'
          ? 'MODERATION_HIDDEN'
          : body.action === 'REMOVE'
            ? 'MODERATION_REMOVED'
            : body.action === 'RESTORE'
              ? 'ACTIVE'
              : body.action === 'APPLY_SENSITIVE_WARNING'
                ? 'SENSITIVE_CONTENT'
                : body.action === 'REMOVE_SENSITIVE_WARNING'
                  ? 'NONE'
                  : priorState
      const now = new Date().toISOString()
      moderationCase.actions.push({
        actionId: crypto.randomUUID(),
        action: body.action,
        reasonCode: body.reasonCode,
        actorSubject: actor.accountId,
        priorState,
        resultingState,
        targetVersion: moderationCase.evidence.version,
        createdAt: now,
      })
      moderationCase.state = 'RESOLVED'
      moderationCase.updatedAt = now
      moderationCase.version += 1
      communityModerationActionsByKey.set(commandKey, {
        fingerprint,
        moderationCase,
      })
      json(response, 201, moderationCase)
      return
    }

    if (request.method === 'GET' && url.pathname === '/api/v1/resources') {
      if (contentFault === 'UNAVAILABLE') {
        problem(
          response,
          503,
          'CONTENT_UNAVAILABLE',
          'Reviewed resources are unavailable',
        )
        return
      }
      json(response, 200, {
        data: contentResources
          .filter((resource) => resource.status === 'PUBLISHED')
          .map((resource) => ({
            id: resource.id,
            category: resource.category,
            locale: resource.locale,
            title: resource.title,
            summary: resource.summary,
            externalUrl: resource.externalUrl,
            status: resource.status,
            reviewedAt: resource.reviewedAt,
            createdAt: resource.createdAt,
            updatedAt: resource.updatedAt,
          })),
        count: contentResources.filter(
          (resource) => resource.status === 'PUBLISHED',
        ).length,
      })
      return
    }

    const publicResourceDetail = url.pathname.match(
      /^\/api\/v1\/resources\/([0-9a-f-]+)$/i,
    )
    if (request.method === 'GET' && publicResourceDetail) {
      const resource = contentResources.find(
        ({ id, status }) =>
          id === publicResourceDetail[1] && status === 'PUBLISHED',
      )
      if (!resource) {
        problem(response, 404, 'RESOURCE_NOT_FOUND', 'Resource not found')
      } else {
        json(response, 200, resource)
      }
      return
    }

    if (
      request.method === 'GET' &&
      url.pathname === '/api/v1/resource-progress'
    ) {
      const actor = journalActor(request, response)
      if (!actor) return
      json(response, 200, { items: [] })
      return
    }

    if (request.method === 'POST' && url.pathname === '/__test/content-fault') {
      const mode = url.searchParams.get('mode')
      if (!['UNAVAILABLE', 'CLEAR'].includes(mode)) {
        problem(response, 400, 'VALIDATION_FAILED', 'Unsupported fault mode')
        return
      }
      contentFault = mode === 'CLEAR' ? null : mode
      response.writeHead(204)
      response.end()
      return
    }

    const contentActor = accessSessions.get(bearerToken(request))
    const isContentAdmin = contentActor?.roles.includes('ADMIN')

    if (
      request.method === 'GET' &&
      url.pathname === '/api/v1/resources/admin/list'
    ) {
      if (!isContentAdmin) {
        problem(
          response,
          contentActor ? 403 : 401,
          contentActor ? 'FORBIDDEN' : 'UNAUTHORIZED',
          'Access denied',
        )
        return
      }
      const status = url.searchParams.get('status')
      const data = status
        ? contentResources.filter((resource) => resource.status === status)
        : contentResources
      json(response, 200, { data, count: data.length })
      return
    }

    const adminDetail = url.pathname.match(
      /^\/api\/v1\/resources\/admin\/([^/]+)$/,
    )
    if (request.method === 'GET' && adminDetail) {
      if (!isContentAdmin) {
        problem(
          response,
          contentActor ? 403 : 401,
          contentActor ? 'FORBIDDEN' : 'UNAUTHORIZED',
          'Access denied',
        )
        return
      }
      const resource = contentResources.find(({ id }) => id === adminDetail[1])
      if (!resource)
        problem(response, 404, 'RESOURCE_NOT_FOUND', 'Resource not found')
      else json(response, 200, resource)
      return
    }

    if (request.method === 'POST' && url.pathname === '/api/v1/resources') {
      if (!isContentAdmin) {
        problem(
          response,
          contentActor ? 403 : 401,
          contentActor ? 'FORBIDDEN' : 'UNAUTHORIZED',
          'Access denied',
        )
        return
      }
      const key = request.headers['idempotency-key']
      const existing = contentCreateByKey.get(key)
      if (existing) {
        json(response, 201, existing)
        return
      }
      const body = await readBody(request)
      const resource = {
        id: `30000000-0000-4000-8000-${String(contentResources.length + 1).padStart(12, '0')}`,
        ...body,
        locale: body.locale ?? 'vi-VN',
        externalUrl: body.externalUrl ?? null,
        contentBody: body.contentBody ?? null,
        effectiveAt: body.effectiveAt ?? null,
        expiresAt: body.expiresAt ?? null,
        status: 'DRAFT',
        contentVersion: body.contentVersion ?? '1',
        isCorrectionDraft: false,
        reviewDecision: null,
        reviewedAt: null,
        reviewedBy: null,
        version: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      contentResources.unshift(resource)
      contentCreateByKey.set(key, resource)
      json(response, 201, resource)
      return
    }

    const resourceCommand = url.pathname.match(
      /^\/api\/v1\/resources\/([^/]+)(?:\/(publish|archive))?$/,
    )
    if (
      resourceCommand &&
      ['PATCH', 'DELETE', 'POST'].includes(request.method ?? '')
    ) {
      if (!isContentAdmin) {
        problem(
          response,
          contentActor ? 403 : 401,
          contentActor ? 'FORBIDDEN' : 'UNAUTHORIZED',
          'Access denied',
        )
        return
      }
      const index = contentResources.findIndex(
        ({ id }) => id === resourceCommand[1],
      )
      const resource = contentResources[index]
      if (!resource) {
        problem(response, 409, 'INVALID_STATE_TRANSITION', 'Resource changed')
        return
      }
      const version = Number(url.searchParams.get('version'))
      if (version !== resource.version) {
        problem(response, 409, 'INVALID_STATE_TRANSITION', 'Resource changed')
        return
      }
      if (resourceCommand[2] === 'publish') {
        problem(
          response,
          409,
          'REVIEW_APPROVAL_REQUIRED',
          'Review approval is required',
        )
        return
      }
      if (request.method === 'PATCH' && resource.status === 'DRAFT') {
        Object.assign(resource, await readBody(request), {
          version: resource.version + 1,
          updatedAt: new Date().toISOString(),
          reviewedAt: null,
          reviewedBy: null,
        })
        json(response, 200, resource)
        return
      }
      if (request.method === 'DELETE' && resource.status === 'DRAFT') {
        contentResources.splice(index, 1)
        response.writeHead(204)
        response.end()
        return
      }
      if (resourceCommand[2] === 'archive' && resource.status === 'PUBLISHED') {
        Object.assign(resource, {
          status: 'ARCHIVED',
          version: resource.version + 1,
          updatedAt: new Date().toISOString(),
        })
        json(response, 200, resource)
        return
      }
      problem(response, 409, 'INVALID_STATE_TRANSITION', 'Resource changed')
      return
    }

    if (request.method === 'POST' && url.pathname === '/__test/reset') {
      reset()
      response.writeHead(204)
      response.end()
      return
    }

    if (request.method === 'GET' && url.pathname === '/__test/state') {
      json(response, 200, {
        ...state,
        activeAccessSessionCount: [...accessSessions.keys()].filter(
          (token) =>
            token !== careAccessToken &&
            token !== otherCareAccessToken &&
            token !== resourceAccessToken &&
            token !== releaseAccessToken,
        ).length,
        activeRefreshSessionCount: refreshSessions.size,
      })
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/__test/journal/conflict'
    ) {
      const mode = url.searchParams.get('mode')
      if (!['NEXT_PATCH', 'CLEAR'].includes(mode)) {
        problem(response, 400, 'VALIDATION_FAILED', 'Unsupported fault mode')
        return
      }
      journalConflictOnce = mode === 'NEXT_PATCH'
      response.writeHead(204)
      response.end()
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/__test/journal/create-failure'
    ) {
      const mode = url.searchParams.get('mode')
      if (!['NEXT_POST', 'CLEAR'].includes(mode)) {
        problem(response, 400, 'VALIDATION_FAILED', 'Unsupported fault mode')
        return
      }
      journalCreateFailureOnce = mode === 'NEXT_POST'
      response.writeHead(204)
      response.end()
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/__test/journal/analysis-failure'
    ) {
      const mode = url.searchParams.get('mode')
      if (!['NEXT_JOB', 'CLEAR'].includes(mode)) {
        problem(response, 400, 'VALIDATION_FAILED', 'Unsupported fault mode')
        return
      }
      journalAnalysisFailureOnce = mode === 'NEXT_JOB'
      response.writeHead(204)
      response.end()
      return
    }

    if (request.method === 'GET' && url.pathname === '/api/v1/journals') {
      const actor = journalActor(request, response)
      if (!actor) return
      const items = [...journalEntries.values()]
        .filter(
          (entry) =>
            entry.ownerAccountId === actor.accountId && entry.deleted === false,
        )
        .sort(
          (left, right) =>
            right.occurredAt.localeCompare(left.occurredAt) ||
            right.createdAt.localeCompare(left.createdAt) ||
            right.id.localeCompare(left.id),
        )
        .map(journalSummary)
      json(response, 200, {
        items,
        page: { limit: 20, hasMore: false },
      })
      return
    }

    if (request.method === 'POST' && url.pathname === '/api/v1/journals') {
      const actor = journalActor(request, response)
      if (!actor) return
      const body = await readBody(request)
      const fingerprint = `create:${JSON.stringify(body)}`
      const command = journalCommand(actor, request, fingerprint)
      if (command.error === 'missing') {
        problem(
          response,
          400,
          'VALIDATION_FAILED',
          'Idempotency key is required',
        )
        return
      }
      if (command.error === 'conflict') {
        problem(response, 409, 'CONFLICT', 'Idempotency key was reused')
        return
      }
      if (command.replay) {
        json(response, command.replay.status, command.replay.body)
        return
      }
      if (journalCreateFailureOnce) {
        journalCreateFailureOnce = false
        problem(
          response,
          503,
          'JOURNAL_MUTATION_OUTCOME_UNKNOWN',
          'Synthetic ambiguous create outcome',
        )
        return
      }
      if (journalEntries.has(body.clientEntryId)) {
        problem(response, 409, 'CONFLICT', 'Journal entry already exists')
        return
      }
      const created = journalEntry(actor, body)
      journalEntries.set(created.id, created)
      journalCommands.set(command.commandKey, {
        fingerprint,
        status: 201,
        body: structuredClone(created),
      })
      json(response, 201, created)
      return
    }

    const journalAnalysisCreate = url.pathname.match(
      /^\/api\/v1\/journals\/([0-9a-f-]+)\/revisions\/(\d+)\/analysis-jobs$/i,
    )
    if (request.method === 'POST' && journalAnalysisCreate) {
      const actor = journalActor(request, response)
      if (!actor) return
      const [, journalId, rawRevision] = journalAnalysisCreate
      const journalRevision = Number.parseInt(rawRevision, 10)
      const entry = journalEntries.get(journalId)
      if (
        !entry ||
        entry.ownerAccountId !== actor.accountId ||
        entry.deleted === true
      ) {
        problem(response, 404, 'NOT_FOUND', 'Journal entry was not found')
        return
      }
      if (entry.currentRevision !== journalRevision) {
        problem(response, 409, 'REVISION_STALE', 'Journal revision is stale')
        return
      }
      const fingerprint = `analysis:${journalId}:${journalRevision}`
      const command = journalCommand(actor, request, fingerprint)
      if (command.error === 'missing') {
        problem(
          response,
          400,
          'VALIDATION_FAILED',
          'Idempotency key is required',
        )
        return
      }
      if (command.error === 'conflict') {
        problem(response, 409, 'CONFLICT', 'Idempotency key was reused')
        return
      }
      if (command.replay) {
        json(response, command.replay.status, command.replay.body)
        return
      }
      const now = new Date().toISOString()
      const job = {
        jobId: crypto.randomUUID(),
        journalId,
        journalRevision,
        status: 'RUNNING',
        attemptCount: 0,
        terminalReason: null,
        result: null,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      }
      journalAnalysisJobs.set(job.jobId, {
        actorId: actor.accountId,
        pollCount: 0,
        fail: journalAnalysisFailureOnce,
        job,
      })
      journalAnalysisFailureOnce = false
      const responseBody = structuredClone(job)
      journalCommands.set(command.commandKey, {
        fingerprint,
        status: 202,
        body: responseBody,
      })
      json(response, 202, responseBody)
      return
    }

    const journalAnalysisGet = url.pathname.match(
      /^\/api\/v1\/analysis-jobs\/([0-9a-f-]+)$/i,
    )
    if (request.method === 'GET' && journalAnalysisGet) {
      const actor = journalActor(request, response)
      if (!actor) return
      const stored = journalAnalysisJobs.get(journalAnalysisGet[1])
      if (!stored || stored.actorId !== actor.accountId) {
        problem(response, 404, 'NOT_FOUND', 'Analysis job was not found')
        return
      }
      stored.pollCount += 1
      const now = new Date().toISOString()
      if (stored.job.status === 'RUNNING' && stored.pollCount === 1) {
        stored.job.attemptCount = 1
        stored.job.updatedAt = now
      } else if (stored.job.status === 'RUNNING') {
        Object.assign(
          stored.job,
          stored.fail
            ? {
                status: 'FAILED',
                attemptCount: 2,
                terminalReason: 'PROVIDER_UNAVAILABLE',
                updatedAt: now,
                completedAt: now,
              }
            : {
                status: 'SUCCEEDED',
                attemptCount: 1,
                result: journalAnalysisResult(),
                updatedAt: now,
                completedAt: now,
              },
        )
        const entry = journalEntries.get(stored.job.journalId)
        if (
          !stored.fail &&
          entry?.currentRevision === stored.job.journalRevision
        ) {
          entry.analysisState = 'current'
        }
      }
      json(response, 200, structuredClone(stored.job))
      return
    }

    const journalResource = url.pathname.match(
      /^\/api\/v1\/journals\/([0-9a-f-]+)$/i,
    )
    if (journalResource) {
      const actor = journalActor(request, response)
      if (!actor) return
      const entry = journalEntries.get(journalResource[1])
      if (
        !entry ||
        entry.ownerAccountId !== actor.accountId ||
        entry.deleted === true
      ) {
        problem(response, 404, 'NOT_FOUND', 'Journal entry was not found')
        return
      }

      if (request.method === 'GET') {
        json(response, 200, entry)
        return
      }

      if (request.method === 'PATCH') {
        const body = await readBody(request)
        const expectedRevision = Number.parseInt(
          String(request.headers['if-match-revision'] ?? ''),
          10,
        )
        const fingerprint = `revise:${entry.id}:${expectedRevision}:${JSON.stringify(body)}`
        const command = journalCommand(actor, request, fingerprint)
        if (command.error === 'missing') {
          problem(
            response,
            400,
            'VALIDATION_FAILED',
            'Idempotency key is required',
          )
          return
        }
        if (command.error === 'conflict') {
          problem(response, 409, 'CONFLICT', 'Idempotency key was reused')
          return
        }
        if (command.replay) {
          json(response, command.replay.status, command.replay.body)
          return
        }
        if (journalConflictOnce) {
          journalConflictOnce = false
          const updatedAt = new Date().toISOString()
          Object.assign(entry, {
            currentRevision: entry.currentRevision + 1,
            updatedAt,
            tags: ['remote-update'],
            encryption: { ...entry.encryption, encryptedAt: updatedAt },
            analysisState: 'stale',
            content: {
              text: 'Authoritative update from another session',
              byteLength: 41,
            },
          })
          problem(response, 412, 'PRECONDITION_FAILED', 'Revision conflict')
          return
        }
        if (expectedRevision !== entry.currentRevision) {
          problem(response, 412, 'PRECONDITION_FAILED', 'Revision conflict')
          return
        }
        const updatedAt = new Date().toISOString()
        Object.assign(entry, {
          currentRevision: entry.currentRevision + 1,
          updatedAt,
          tags: body.tags ?? entry.tags,
          mood: body.mood ?? entry.mood,
          encryption: { ...entry.encryption, encryptedAt: updatedAt },
          analysisState: 'stale',
          content: {
            text: body.content.text,
            byteLength: Buffer.byteLength(body.content.text, 'utf8'),
          },
        })
        const result = structuredClone(entry)
        journalCommands.set(command.commandKey, {
          fingerprint,
          status: 200,
          body: result,
        })
        json(response, 200, result)
        return
      }

      if (request.method === 'DELETE') {
        const fingerprint = `delete:${entry.id}`
        const command = journalCommand(actor, request, fingerprint)
        if (command.error === 'missing') {
          problem(
            response,
            400,
            'VALIDATION_FAILED',
            'Idempotency key is required',
          )
          return
        }
        if (command.error === 'conflict') {
          problem(response, 409, 'CONFLICT', 'Idempotency key was reused')
          return
        }
        if (command.replay) {
          json(response, command.replay.status, command.replay.body)
          return
        }
        const tombstone = {
          id: entry.id,
          ownerAccountId: actor.accountId,
          deleted: true,
          deletedAt: new Date().toISOString(),
        }
        entry.deleted = true
        journalCommands.set(command.commandKey, {
          fingerprint,
          status: 200,
          body: tombstone,
        })
        json(response, 200, tombstone)
        return
      }
    }

    if (
      request.method === 'GET' &&
      url.pathname === '/api/v1/privacy-disclosures/current'
    ) {
      json(response, 200, {
        consentType: 'PRIVACY_POLICY',
        version: 'privacy-capstone-v3',
        locale: 'vi-VN',
        title: 'Thông báo và đồng ý xử lý dữ liệu sàng lọc',
        content:
          'MentalBridge xử lý các câu trả lời PHQ-9 hoặc GAD-7 và kết quả sàng lọc được tính từ các câu trả lời đó nhằm cung cấp chức năng sàng lọc sức khỏe tâm lý. Đối với người dùng đã đăng nhập, MentalBridge có thể lưu kết quả sàng lọc cùng thông tin cần thiết của tài khoản để hiển thị lịch sử và hỗ trợ bạn thực hiện lại bài sàng lọc. Đối với phiên ẩn danh, dữ liệu chỉ được xử lý trong phạm vi của phiên ẩn danh theo chính sách hiện hành và không tự động được gắn vào tài khoản được tạo sau đó. Kết quả PHQ-9 và GAD-7 chỉ mang tính sàng lọc, không phải chẩn đoán y khoa và không thay thế đánh giá hoặc tư vấn của chuyên gia. Sự đồng ý này chỉ áp dụng cho việc xử lý dữ liệu cần thiết để thực hiện và lưu kết quả bài sàng lọc. Sự đồng ý này không bao gồm xử lý dữ liệu bằng AI, sử dụng dữ liệu cho nghiên cứu, tiếp thị hoặc chia sẻ dữ liệu với chuyên gia. Các mục đích đó, nếu được triển khai, phải có quyết định đồng ý riêng. Bạn có thể rút lại sự đồng ý đối với các hoạt động xử lý mới trong tương lai. Việc rút lại sự đồng ý không tự động xóa dữ liệu đã được lưu trước đó; yêu cầu xóa dữ liệu là một quy trình riêng theo chính sách hiện hành.',
        capstoneOnly: true,
      })
      return
    }

    if (
      request.method === 'GET' &&
      url.pathname === '/api/v1/ai-processing-disclosures/current'
    ) {
      json(response, 200, {
        consentType: 'AI_PROCESSING',
        version: 'ai-processing-capstone-v2',
        locale: 'vi-VN',
        title: 'Đồng ý xử lý nhật ký bằng AI',
        content:
          'Chỉ phiên bản nhật ký bạn chủ động chọn mới được gửi để tạo phản ánh không mang tính chẩn đoán. Bạn có thể rút lại đồng ý cho các yêu cầu mới bất cứ lúc nào.',
        capstoneOnly: true,
      })
      return
    }

    if (request.method === 'GET' && url.pathname === '/api/v1/consents') {
      const actor = accessSessions.get(bearerToken(request))
      if (!actor || !actor.roles.includes('USER')) {
        problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
        return
      }
      const decisions = [...careConsents.entries()]
        .filter(([key]) => key.startsWith(`${actor.accountId}:`))
        .map(([, decision]) => decision)
      json(response, 200, { decisions })
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/v1/consent-decisions'
    ) {
      const actor = accessSessions.get(bearerToken(request))
      if (!actor || !actor.roles.includes('USER')) {
        problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
        return
      }
      const body = await readBody(request)
      const expectedVersion =
        body.consentType === 'AI_PROCESSING'
          ? 'ai-processing-capstone-v2'
          : body.consentType === 'PRIVACY_POLICY'
            ? 'privacy-capstone-v3'
            : null
      if (!expectedVersion || body.policyVersion !== expectedVersion) {
        problem(response, 400, 'VALIDATION_FAILED', 'Invalid consent decision')
        return
      }
      const decision = {
        decisionId: crypto.randomUUID(),
        consentType: body.consentType,
        policyVersion: expectedVersion,
        granted: body.granted === true,
        decidedAt: new Date().toISOString(),
      }
      careConsents.set(consentKey(actor.accountId, body.consentType), decision)
      json(response, 201, decision)
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/__test/care/initial-check-fault'
    ) {
      const mode = url.searchParams.get('mode')
      if (mode !== 'GAD_UNAVAILABLE') {
        problem(response, 400, 'VALIDATION_FAILED', 'Unsupported fault mode')
        return
      }
      questionnaireFault = mode
      response.writeHead(204)
      response.end()
      return
    }

    const currentQuestionnaireGet = url.pathname.match(
      /^\/api\/v1\/questionnaires\/(PHQ9|GAD7)\/current$/,
    )
    if (request.method === 'GET' && currentQuestionnaireGet) {
      if (url.searchParams.get('locale') !== 'vi-VN') {
        problem(
          response,
          404,
          'QUESTIONNAIRE_NOT_FOUND',
          'Questionnaire not found',
        )
        return
      }
      if (
        currentQuestionnaireGet[1] === 'GAD7' &&
        questionnaireFault === 'GAD_UNAVAILABLE'
      ) {
        questionnaireFault = null
        problem(
          response,
          503,
          'QUESTIONNAIRE_UNAVAILABLE',
          'GAD-7 is unavailable',
        )
        return
      }
      state.questionnaireCount += 1
      json(
        response,
        200,
        currentQuestionnaireGet[1] === 'GAD7'
          ? gadQuestionnaire
          : careQuestionnaire,
      )
      return
    }

    const questionnaireDefinitionGet = url.pathname.match(
      /^\/api\/v1\/questionnaires\/definitions\/([^/]+)$/,
    )
    if (request.method === 'GET' && questionnaireDefinitionGet) {
      const questionnaire = careQuestionnaires.get(
        questionnaireDefinitionGet[1],
      )
      if (!questionnaire) {
        problem(
          response,
          404,
          'QUESTIONNAIRE_NOT_FOUND',
          'Questionnaire not found',
        )
        return
      }
      json(response, 200, questionnaire)
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/v1/anonymous-assessment-sessions'
    ) {
      const sessionId = crypto.randomUUID()
      const sessionToken = `synthetic-anonymous-${'a'.repeat(43)}`
      const expiresAt = '2099-01-01T00:30:00Z'
      anonymousCareSessions.set(sessionId, { sessionToken, expiresAt })
      json(response, 201, { sessionId, sessionToken, expiresAt })
      return
    }

    const anonymousSubmit = url.pathname.match(
      /^\/api\/v1\/anonymous-assessment-sessions\/([^/]+)\/assessments$/,
    )
    if (request.method === 'POST' && anonymousSubmit) {
      const sessionId = anonymousSubmit[1]
      const session = anonymousCareSessions.get(sessionId)
      if (
        !session ||
        Date.parse(session.expiresAt) <= careNow.getTime() ||
        request.headers['x-anonymous-session-token'] !== session.sessionToken
      ) {
        problem(
          response,
          Date.parse(session?.expiresAt ?? '') <= careNow.getTime() ? 410 : 401,
          Date.parse(session?.expiresAt ?? '') <= careNow.getTime()
            ? 'ANONYMOUS_SESSION_EXPIRED'
            : 'INVALID_ANONYMOUS_SESSION',
          Date.parse(session?.expiresAt ?? '') <= careNow.getTime()
            ? 'Anonymous session expired'
            : 'Invalid session',
        )
        return
      }
      const body = await readBody(request)
      const questionnaire = careQuestionnaires.get(
        body.questionnaireDefinitionId,
      )
      if (
        questionnaire?.instrument !== 'PHQ9' ||
        body.privacyPolicyVersion !== 'privacy-capstone-v3' ||
        body.privacyDisclosureAcknowledged !== true ||
        Object.hasOwn(body, 'totalScore')
      ) {
        problem(response, 400, 'VALIDATION_FAILED', 'Invalid submission')
        return
      }
      const assessmentId = crypto.randomUUID()
      const assessment = careAssessment(assessmentId, body, session.expiresAt)
      anonymousAssessments.set(`${sessionId}:${assessmentId}`, assessment)
      state.anonymousAssessmentCount += 1
      json(response, 201, assessment)
      return
    }

    const anonymousGet = url.pathname.match(
      /^\/api\/v1\/anonymous-assessment-sessions\/([^/]+)\/assessments\/([^/]+)$/,
    )
    if (request.method === 'GET' && anonymousGet) {
      const [, sessionId, assessmentId] = anonymousGet
      const session = anonymousCareSessions.get(sessionId)
      const assessment = anonymousAssessments.get(
        `${sessionId}:${assessmentId}`,
      )
      if (
        !session ||
        Date.parse(session.expiresAt) <= careNow.getTime() ||
        request.headers['x-anonymous-session-token'] !== session.sessionToken
      ) {
        problem(
          response,
          Date.parse(session?.expiresAt ?? '') <= careNow.getTime() ? 410 : 401,
          Date.parse(session?.expiresAt ?? '') <= careNow.getTime()
            ? 'ANONYMOUS_SESSION_EXPIRED'
            : 'INVALID_ANONYMOUS_SESSION',
          Date.parse(session?.expiresAt ?? '') <= careNow.getTime()
            ? 'Anonymous session expired'
            : 'Invalid session',
        )
        return
      }
      if (!assessment) {
        problem(response, 404, 'ASSESSMENT_NOT_FOUND', 'Assessment not found')
        return
      }
      json(response, 200, assessment)
      return
    }

    if (url.pathname.startsWith('/api/v1/screening-episodes')) {
      const actor = accessSessions.get(bearerToken(request))
      if (!actor || actor.expired || !actor.roles.includes('USER')) {
        problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
        return
      }
      if (url.pathname === '/api/v1/screening-episodes/current') {
        const episode = screeningEpisodes.get(
          `${actor.accountId}:${url.searchParams.get('purpose')}`,
        )
        if (!episode) {
          problem(
            response,
            404,
            'SCREENING_EPISODE_NOT_FOUND',
            'No current episode',
          )
          return
        }
        json(response, 200, episode)
        return
      }
      if (
        request.method === 'POST' &&
        url.pathname === '/api/v1/screening-episodes'
      ) {
        const { purpose } = await readBody(request)
        if (!['INITIAL_CHECK', 'REASSESSMENT'].includes(purpose)) {
          problem(response, 400, 'VALIDATION_FAILED', 'Unknown episode purpose')
          return
        }
        const key = `${actor.accountId}:${purpose}`
        let episode = screeningEpisodes.get(key)
        if (!episode || episode.status === 'COMPLETED') {
          episode = {
            episodeId: crypto.randomUUID(),
            purpose,
            status: 'IN_PROGRESS',
            phq9AssessmentId: null,
            gad7AssessmentId: null,
            supportEvaluationId: null,
            presentationEvaluationId: null,
            createdAt: careNow.toISOString(),
            updatedAt: careNow.toISOString(),
            completedAt: null,
            version: 0,
          }
          screeningEpisodes.set(key, episode)
        }
        json(response, 201, episode)
        return
      }
      const command = url.pathname.match(
        /^\/api\/v1\/screening-episodes\/([^/]+)\/(?:assessments\/(PHQ9|GAD7)|(support-evaluation))$/,
      )
      if (request.method === 'POST' && command) {
        const episode = [...screeningEpisodes.entries()].find(
          ([key, item]) =>
            key.startsWith(`${actor.accountId}:`) &&
            item.episodeId === command[1],
        )?.[1]
        if (!episode) {
          problem(
            response,
            404,
            'SCREENING_EPISODE_NOT_FOUND',
            'No owned episode',
          )
          return
        }
        if (command[2]) {
          const body = await readBody(request)
          const questionnaire = careQuestionnaires.get(
            body.questionnaireDefinitionId,
          )
          if (
            questionnaire?.instrument !== command[2] ||
            body.privacyPolicyVersion !== 'privacy-capstone-v3' ||
            body.privacyDisclosureAcknowledged !== true ||
            careConsents.get(consentKey(actor.accountId, 'PRIVACY_POLICY'))
              ?.granted !== true
          ) {
            problem(
              response,
              409,
              'PRIVACY_DISCLOSURE_REQUIRED',
              'Privacy disclosure required',
            )
            return
          }
          const field =
            command[2] === 'PHQ9' ? 'phq9AssessmentId' : 'gad7AssessmentId'
          let assessment = authenticatedAssessments.get(
            `${actor.accountId}:${episode[field]}`,
          )
          if (!assessment) {
            assessment = careAssessment(crypto.randomUUID(), body)
            authenticatedAssessments.set(
              `${actor.accountId}:${assessment.assessmentId}`,
              assessment,
            )
            episode[field] = assessment.assessmentId
            episode.version += 1
            episode.updatedAt = careNow.toISOString()
            state.authenticatedAssessmentCount += 1
          }
          json(response, 201, assessment)
          return
        }
        const phq9 = authenticatedAssessments.get(
          `${actor.accountId}:${episode.phq9AssessmentId}`,
        )
        const gad7 = authenticatedAssessments.get(
          `${actor.accountId}:${episode.gad7AssessmentId}`,
        )
        if (!phq9 || !gad7) {
          problem(
            response,
            409,
            'SCREENING_EPISODE_INCOMPLETE',
            'Both assessments are required',
          )
          return
        }
        let evaluation = supportEvaluations.get(
          `${actor.accountId}:${episode.presentationEvaluationId}`,
        )
        if (!evaluation) {
          evaluation = supportEvaluation(phq9, gad7)
          supportEvaluations.set(
            `${actor.accountId}:${evaluation.supportEvaluationId}`,
            evaluation,
          )
          Object.assign(episode, {
            status: 'COMPLETED',
            supportEvaluationId: evaluation.supportEvaluationId,
            presentationEvaluationId: evaluation.supportEvaluationId,
            updatedAt: careNow.toISOString(),
            completedAt: careNow.toISOString(),
            version: episode.version + 1,
          })
        }
        json(response, 201, { episode, presentationEvaluation: evaluation })
        return
      }
    }

    const combinedMeaningGet = url.pathname.match(
      /^\/api\/v1\/support-evaluations\/([^/]+)\/combined-meaning$/,
    )
    if (request.method === 'GET' && combinedMeaningGet) {
      const actor = accessSessions.get(bearerToken(request))
      if (!actor || actor.expired || !actor.roles.includes('USER')) {
        problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
        return
      }
      const evaluation = supportEvaluations.get(
        `${actor.accountId}:${combinedMeaningGet[1]}`,
      )
      const episode = [...screeningEpisodes.entries()].find(
        ([key, item]) =>
          key.startsWith(`${actor.accountId}:`) &&
          item.presentationEvaluationId === combinedMeaningGet[1],
      )?.[1]
      if (!evaluation || !episode) {
        problem(
          response,
          404,
          'SUPPORT_EVALUATION_NOT_FOUND',
          'No owned evaluation',
        )
        return
      }
      const evidence = evaluation.evidence.map((item) => ({
        assessmentId: item.assessmentId,
        instrument: item.instrument,
        questionnaireVersion: item.questionnaireVersion,
        scoringVersion: item.scoringVersion,
        screeningLevel: item.screeningLevel,
        safetyStatus: item.safetyStatus,
        totalScore: authenticatedAssessments.get(
          `${actor.accountId}:${item.assessmentId}`,
        ).result.totalScore,
      }))
      const [phq9, gad7] = evidence
      const professional = [phq9, gad7].some((item) =>
        ['MODERATE', 'MODERATELY_SEVERE', 'SEVERE'].includes(
          item.screeningLevel,
        ),
      )
      json(response, 200, {
        supportEvaluationId: evaluation.supportEvaluationId,
        sourcePolicyVersion: evaluation.policyVersion,
        evaluatedAt: evaluation.evaluatedAt,
        presentationPolicyVersion: 'mb-combined-screening-meaning-v1',
        contentVersion: 'mb-combined-screening-meaning-vi-vn-v1-draft.3',
        referencePeriodDays: 14,
        episodeId: episode.episodeId,
        episodePurpose: episode.purpose,
        episodeCompletedAt: episode.completedAt,
        domainSupportEvaluationId: episode.supportEvaluationId,
        supportGuideId: null,
        evidence,
        supportTier: evaluation.supportTier,
        baseMeaning: {
          code: `PHQ9_${phq9.screeningLevel}_GAD7_${gad7.screeningLevel}`,
          text: 'Kết quả phản ánh câu trả lời trong 14 ngày qua.',
          rationale: 'Bạn có thể xem từng kết quả và bước hỗ trợ phù hợp.',
          supportTier: professional
            ? 'PROFESSIONAL_SUPPORT_RECOMMENDED'
            : 'SELF_GUIDED_SUPPORT',
        },
        presentationPriority: evaluation.safetyGuidance
          ? 'SAFETY'
          : professional
            ? 'PROFESSIONAL_SUPPORT'
            : 'SELF_GUIDED',
        nextStep: evaluation.nextStep,
        safetyGuidance: evaluation.safetyGuidance,
        disclaimerCode: evaluation.disclaimerCode,
        disclaimer: evaluation.disclaimer,
      })
      return
    }

    if (request.method === 'POST' && url.pathname === '/api/v1/assessments') {
      const accessToken = bearerToken(request)
      const actor = accessSessions.get(accessToken)
      if (!actor || actor.expired || !actor.roles.includes('USER')) {
        problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
        return
      }
      const body = await readBody(request)
      const questionnaire = careQuestionnaires.get(
        body.questionnaireDefinitionId,
      )
      if (
        !questionnaire ||
        body.privacyPolicyVersion !== 'privacy-capstone-v3' ||
        body.privacyDisclosureAcknowledged !== true ||
        careConsents.get(consentKey(actor.accountId, 'PRIVACY_POLICY'))
          ?.granted !== true
      ) {
        problem(
          response,
          409,
          'PRIVACY_DISCLOSURE_REQUIRED',
          'Privacy disclosure required',
        )
        return
      }
      const assessmentId = crypto.randomUUID()
      const assessment = careAssessment(assessmentId, body)
      authenticatedAssessments.set(
        `${actor.accountId}:${assessmentId}`,
        assessment,
      )
      state.authenticatedAssessmentCount += 1
      json(response, 201, assessment)
      return
    }

    if (request.method === 'GET' && url.pathname === '/api/v1/assessments') {
      const actor = accessSessions.get(bearerToken(request))
      if (!actor || actor.expired || !actor.roles.includes('USER')) {
        problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
        return
      }
      const items = [...authenticatedAssessments.entries()]
        .filter(([key]) => key.startsWith(`${actor.accountId}:`))
        .map(([, assessment]) => assessment)
        .sort(
          (left, right) =>
            right.submittedAt.localeCompare(left.submittedAt) ||
            right.assessmentId.localeCompare(left.assessmentId),
        )
      json(response, 200, { items, nextCursor: null, hasMore: false })
      return
    }

    if (
      url.pathname === '/api/v1/profile' &&
      (request.method === 'GET' || request.method === 'PUT')
    ) {
      const actor = accessSessions.get(bearerToken(request))
      if (!actor || !actor.roles.includes('USER')) {
        problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
        return
      }
      if (request.method === 'GET') {
        const profile = careProfiles.get(actor.accountId)
        if (!profile) {
          problem(response, 404, 'PROFILE_NOT_FOUND', 'Profile not found')
          return
        }
        json(response, 200, profile)
        return
      }
      const body = await readBody(request)
      const existing = careProfiles.get(actor.accountId)
      const profile = {
        accountId: actor.accountId,
        locale: existing?.locale ?? 'vi-VN',
        timezone: existing?.timezone ?? 'Asia/Ho_Chi_Minh',
        reminderEnabled: existing?.reminderEnabled ?? false,
        ...body,
        locale: body.locale ?? existing?.locale ?? 'vi-VN',
        timezone: body.timezone ?? existing?.timezone ?? 'Asia/Ho_Chi_Minh',
        reminderEnabled:
          body.reminderEnabled ?? existing?.reminderEnabled ?? false,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        version: (existing?.version ?? -1) + 1,
      }
      careProfiles.set(actor.accountId, profile)
      json(response, existing ? 200 : 201, profile)
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/__test/care/anonymous-expire'
    ) {
      for (const session of anonymousCareSessions.values()) {
        session.expiresAt = new Date(careNow.getTime() - 1).toISOString()
      }
      response.writeHead(204)
      response.end()
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/__test/care/clock/advance'
    ) {
      if (!accessSessions.has(bearerToken(request))) {
        problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
        return
      }

      if (url.searchParams.get('duration') !== 'PT1H') {
        problem(response, 400, 'VALIDATION_FAILED', 'Unsupported duration')
        return
      }
      careNow = new Date(careNow.getTime() + 60 * 60 * 1000)
      response.writeHead(204)
      response.end()
      return
    }

    const scoringVersionControl = url.pathname.match(
      /^\/__test\/care\/assessments\/([^/]+)\/scoring-version$/,
    )
    if (request.method === 'POST' && scoringVersionControl) {
      const actor = accessSessions.get(bearerToken(request))
      const assessment = actor
        ? authenticatedAssessments.get(
            `${actor.accountId}:${scoringVersionControl[1]}`,
          )
        : null
      const value = url.searchParams.get('value')
      if (!assessment || !value) {
        problem(response, 404, 'ASSESSMENT_NOT_FOUND', 'Assessment not found')
        return
      }
      assessment.result.scoringVersion = value
      response.writeHead(204)
      response.end()
      return
    }

    const voidControl = url.pathname.match(
      /^\/__test\/care\/assessments\/([^/]+)\/(void|restore)$/,
    )
    if (request.method === 'POST' && voidControl) {
      const actor = accessSessions.get(bearerToken(request))
      const assessment = actor
        ? authenticatedAssessments.get(`${actor.accountId}:${voidControl[1]}`)
        : null
      if (!assessment) {
        problem(response, 404, 'ASSESSMENT_NOT_FOUND', 'Assessment not found')
        return
      }
      assessment.voidedAt =
        voidControl[2] === 'void' ? careNow.toISOString() : null
      response.writeHead(204)
      response.end()
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/__test/care/progress-fault'
    ) {
      if (!accessSessions.has(bearerToken(request))) {
        problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
        return
      }
      progressFault = url.searchParams.get('mode')
      response.writeHead(204)
      response.end()
      return
    }

    const progressGet = url.pathname.match(
      /^\/api\/v1\/assessments\/([^/]+)\/progress$/,
    )
    if (request.method === 'GET' && progressGet) {
      const actor = accessSessions.get(bearerToken(request))
      if (!actor || actor.expired || !actor.roles.includes('USER')) {
        problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
        return
      }
      const current = authenticatedAssessments.get(
        `${actor.accountId}:${progressGet[1]}`,
      )
      if (!current || current.voidedAt) {
        problem(response, 404, 'ASSESSMENT_NOT_FOUND', 'Assessment not found')
        return
      }

      const fault = progressFault
      progressFault = null
      if (fault === 'TIMEOUT') {
        await new Promise((resolveTimeout) => setTimeout(resolveTimeout, 4000))
      } else if (fault === 'UNAVAILABLE') {
        problem(response, 503, 'CARE_UNAVAILABLE', 'Care is unavailable')
        return
      } else if (fault === 'MALFORMED') {
        json(response, 200, { instrument: 'PHQ9' })
        return
      }

      const previous = [...authenticatedAssessments.entries()]
        .filter(
          ([key, assessment]) =>
            key.startsWith(`${actor.accountId}:`) &&
            assessment.assessmentId !== current.assessmentId &&
            assessment.voidedAt === null &&
            assessment.instrument === current.instrument &&
            assessment.result.scoringVersion ===
              current.result.scoringVersion &&
            (assessment.submittedAt < current.submittedAt ||
              (assessment.submittedAt === current.submittedAt &&
                assessment.assessmentId < current.assessmentId)),
        )
        .map(([, assessment]) => assessment)
        .sort(
          (left, right) =>
            right.submittedAt.localeCompare(left.submittedAt) ||
            right.assessmentId.localeCompare(left.assessmentId),
        )[0]
      if (!previous) {
        problem(
          response,
          409,
          'INSUFFICIENT_COMPARABLE_DATA',
          'Comparable assessment is unavailable',
        )
        return
      }

      const rawDelta = current.result.totalScore - previous.result.totalScore
      const elapsedHours = Math.floor(
        (Date.parse(current.submittedAt) - Date.parse(previous.submittedAt)) /
          (60 * 60 * 1000),
      )
      const point = (assessment) => ({
        assessmentId: assessment.assessmentId,
        questionnaireVersion: assessment.questionnaireVersion,
        submittedAt: assessment.submittedAt,
        totalScore: assessment.result.totalScore,
        screeningLevel: assessment.result.screeningLevel,
      })
      json(response, 200, {
        instrument: current.instrument,
        scoringVersion: current.result.scoringVersion,
        previous: point(previous),
        current: point(current),
        rawDelta,
        scoreDirection:
          rawDelta > 0 ? 'INCREASED' : rawDelta < 0 ? 'DECREASED' : 'UNCHANGED',
        bandTransition: {
          previous: previous.result.screeningLevel,
          current: current.result.screeningLevel,
        },
        elapsedDuration: elapsedHours > 0 ? `PT${elapsedHours}H` : 'PT0S',
      })
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/v1/support-evaluations'
    ) {
      const actor = accessSessions.get(bearerToken(request))
      if (!actor || actor.expired || !actor.roles.includes('USER')) {
        problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
        return
      }
      const body = await readBody(request)
      const phq9 = authenticatedAssessments.get(
        `${actor.accountId}:${body.phq9AssessmentId}`,
      )
      const gad7 = authenticatedAssessments.get(
        `${actor.accountId}:${body.gad7AssessmentId}`,
      )
      if (!phq9 || !gad7) {
        problem(
          response,
          404,
          'ASSESSMENT_NOT_FOUND',
          'Screening evidence was not found for the authenticated user',
        )
        return
      }
      if (
        phq9.voidedAt ||
        gad7.voidedAt ||
        phq9.instrument !== 'PHQ9' ||
        gad7.instrument !== 'GAD7'
      ) {
        problem(
          response,
          409,
          'SUPPORT_EVIDENCE_INCOMPATIBLE',
          'Support evidence is incompatible',
        )
        return
      }
      const pairKey = `${actor.accountId}:${phq9.assessmentId}:${gad7.assessmentId}`
      let evaluationId = supportEvaluationByPair.get(pairKey)
      let evaluation = evaluationId
        ? supportEvaluations.get(`${actor.accountId}:${evaluationId}`)
        : null
      if (!evaluation) {
        evaluation = supportEvaluation(phq9, gad7)
        evaluationId = evaluation.supportEvaluationId
        supportEvaluationByPair.set(pairKey, evaluationId)
        supportEvaluations.set(`${actor.accountId}:${evaluationId}`, evaluation)
      }
      json(response, 201, evaluation)
      return
    }

    const supportEvaluationGet = url.pathname.match(
      /^\/api\/v1\/support-evaluations\/([^/]+)$/,
    )
    if (request.method === 'GET' && supportEvaluationGet) {
      const actor = accessSessions.get(bearerToken(request))
      if (!actor || actor.expired || !actor.roles.includes('USER')) {
        problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
        return
      }
      const evaluation = supportEvaluations.get(
        `${actor.accountId}:${supportEvaluationGet[1]}`,
      )
      if (!evaluation) {
        problem(
          response,
          404,
          'SUPPORT_EVALUATION_NOT_FOUND',
          'Support evaluation not found',
        )
        return
      }
      json(response, 200, evaluation)
      return
    }

    const authenticatedGet = url.pathname.match(
      /^\/api\/v1\/assessments\/([^/]+)$/,
    )
    if (request.method === 'GET' && authenticatedGet) {
      const actor = accessSessions.get(bearerToken(request))
      if (!actor || actor.expired || !actor.roles.includes('USER')) {
        problem(response, 401, 'UNAUTHENTICATED', 'Authentication is required')
        return
      }
      const assessment = authenticatedAssessments.get(
        `${actor.accountId}:${authenticatedGet[1]}`,
      )
      if (!assessment) {
        problem(response, 404, 'ASSESSMENT_NOT_FOUND', 'Assessment not found')
        return
      }
      json(response, 200, assessment)
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/v1/auth/email-verifications'
    ) {
      const body = await readBody(request)
      if (typeof body.challenge !== 'string' || body.challenge.length < 32) {
        problem(response, 400, 'INVALID_CHALLENGE', 'Challenge is invalid')
        return
      }
      const actor = actors.get('user@example.com')
      json(response, 200, {
        accountId: actor.accountId,
        status: 'ACTIVE',
        roles: actor.roles,
        emailVerified: true,
      })
      return
    }

    if (
      request.method === 'POST' &&
      (url.pathname === '/api/v1/auth/email-verification-requests' ||
        url.pathname === '/api/v1/auth/password-recovery-requests')
    ) {
      const body = await readBody(request)
      if (typeof body.email !== 'string' || !body.email.includes('@')) {
        problem(response, 400, 'VALIDATION_FAILED', 'Request validation failed')
        return
      }
      if (url.pathname.endsWith('email-verification-requests')) {
        state.verificationRequestCount += 1
      } else {
        state.passwordRecoveryRequestCount += 1
      }
      response.writeHead(202, { 'X-Correlation-Id': correlationId })
      response.end()
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/v1/auth/password-resets'
    ) {
      const body = await readBody(request)
      if (
        typeof body.challenge !== 'string' ||
        body.challenge.length < 32 ||
        typeof body.newPassword !== 'string' ||
        body.newPassword.length < 12
      ) {
        problem(response, 400, 'INVALID_CHALLENGE', 'Challenge is invalid')
        return
      }
      state.passwordResetCount += 1
      response.writeHead(204, { 'X-Correlation-Id': correlationId })
      response.end()
      return
    }

    if (
      request.method === 'PUT' &&
      url.pathname === '/api/v1/account/password'
    ) {
      const accessToken = bearerToken(request)
      const actor = accessSessions.get(accessToken)
      const body = await readBody(request)
      if (
        !actor ||
        typeof body.currentPassword !== 'string' ||
        typeof body.newPassword !== 'string' ||
        body.newPassword.length < 12
      ) {
        problem(response, 401, 'INVALID_CREDENTIALS', 'Credentials are invalid')
        return
      }
      for (const [token, session] of accessSessions) {
        if (session.accountId === actor.accountId) accessSessions.delete(token)
      }
      for (const [token, session] of refreshSessions) {
        if (session.accountId === actor.accountId) refreshSessions.delete(token)
      }
      state.passwordChangeCount += 1
      response.writeHead(204, { 'X-Correlation-Id': correlationId })
      response.end()
      return
    }

    if (request.method === 'POST' && url.pathname === '/api/v1/auth/login') {
      const body = await readBody(request)
      const actor = actors.get(body.email)

      if (!actor || body.password !== 'synthetic-e2e-password') {
        problem(response, 401, 'AUTHENTICATION_FAILED', 'Authentication failed')
        return
      }

      state.loginCount += 1
      const tokens = tokenPair(actor, `${actor.accountId}-initial`)
      if (actor.initialAccessExpired) {
        accessSessions.set(tokens.accessToken, { ...actor, expired: true })
      }
      json(response, 200, tokens)
      return
    }

    if (request.method === 'POST' && url.pathname === '/api/v1/auth/refresh') {
      const body = await readBody(request)
      const actor = refreshSessions.get(body.refreshToken)

      if (!actor) {
        problem(response, 401, 'INVALID_SESSION', 'Session is invalid')
        return
      }

      for (const [token, session] of accessSessions) {
        if (session.accountId === actor.accountId) accessSessions.delete(token)
      }
      refreshSessions.delete(body.refreshToken)
      state.refreshCount += 1
      json(response, 200, tokenPair(actor, `${actor.accountId}-rotated`))
      return
    }

    if (url.pathname === '/api/v1/admin/retention/policies') {
      const session = accessSessions.get(bearerToken(request))
      if (!session?.roles.includes('ADMIN')) {
        problem(response, 403, 'FORBIDDEN', 'Administrator access is required')
        return
      }
      if (request.method !== 'GET') {
        problem(response, 405, 'METHOD_NOT_ALLOWED', 'Method is not allowed')
        return
      }
      json(response, 200, retentionPolicies)
      return
    }

    const sweepMatch = url.pathname.match(
      /^\/api\/v1\/admin\/retention\/policies\/([^/]+)\/sweep$/,
    )
    if (request.method === 'POST' && sweepMatch) {
      const session = accessSessions.get(bearerToken(request))
      if (!session?.roles.includes('ADMIN')) {
        problem(response, 403, 'FORBIDDEN', 'Administrator access is required')
        return
      }
      const policyId = sweepMatch[1]
      const target = retentionPolicies.find((p) => p.policyId === policyId)
      if (!target) {
        problem(
          response,
          404,
          'POLICY_NOT_FOUND',
          'Retention policy was not found',
        )
        return
      }
      if (!target.automatedExecutionSupported) {
        problem(
          response,
          422,
          'CAPABILITY_UNSUPPORTED',
          target.unsupportedCapabilityNotice ??
            'Capability unsupported by owner',
        )
        return
      }
      const executionRecord = {
        executionId: crypto.randomUUID(),
        policyId: target.policyId,
        ownerService: target.ownerService,
        jobName: target.jobName,
        jobStatus: 'SUCCEEDED',
        startedAt: new Date(Date.now() - 30000).toISOString(),
        completedAt: new Date().toISOString(),
        itemsEvaluated: 120,
        recordsPurged: 15,
        tombstonesCreated: 0,
        holdsHonored: 0,
      }
      target.lastExecution = executionRecord
      json(response, 200, executionRecord)
      return
    }

    if (url.pathname === '/api/v1/admin/retention/deletions') {
      const session = accessSessions.get(bearerToken(request))
      if (!session?.roles.includes('ADMIN')) {
        problem(response, 403, 'FORBIDDEN', 'Administrator access is required')
        return
      }
      if (request.method !== 'GET') {
        problem(response, 405, 'METHOD_NOT_ALLOWED', 'Method is not allowed')
        return
      }
      const statusFilter = url.searchParams.get('status')
      const holdFilter = url.searchParams.get('holdType')
      const limit = Number(url.searchParams.get('limit') ?? '20')
      const page = Number(url.searchParams.get('page') ?? '0')
      const filtered = deletionRequests.filter((candidate) => {
        return (
          (!statusFilter || candidate.status === statusFilter) &&
          (!holdFilter || candidate.holdType === holdFilter)
        )
      })
      const start = page * limit
      const items = filtered.slice(start, start + limit)
      const nextCursor =
        start + limit < filtered.length ? String(page + 1) : null
      json(response, 200, { items, total: filtered.length, nextCursor })
      return
    }

    const retryMatch = url.pathname.match(
      /^\/api\/v1\/admin\/retention\/deletions\/([^/]+)\/retry$/,
    )
    if (request.method === 'POST' && retryMatch) {
      const session = accessSessions.get(bearerToken(request))
      if (!session?.roles.includes('ADMIN')) {
        problem(response, 403, 'FORBIDDEN', 'Administrator access is required')
        return
      }
      const requestId = retryMatch[1]
      const target = deletionRequests.find((d) => d.requestId === requestId)
      if (!target) {
        problem(
          response,
          404,
          'DELETION_REQUEST_NOT_FOUND',
          'Deletion request was not found',
        )
        return
      }
      if (target.holdType !== 'NONE') {
        problem(
          response,
          409,
          'DELETION_HOLD_ACTIVE',
          'Cannot execute deletion while an active hold is in place',
        )
        return
      }
      if (target.retryCount >= target.maxRetries) {
        problem(
          response,
          409,
          'DELETION_RETRY_EXHAUSTED',
          'Deletion retry limit reached. Manual escalation is required.',
        )
        return
      }
      target.retryCount += 1
      if (target.retryCount >= target.maxRetries) {
        target.status = 'FAILED'
        target.escalationState = 'RETRY_EXHAUSTED'
      } else {
        target.status = 'IN_PROGRESS'
      }
      json(response, 200, target)
      return
    }

    const holdsMatch = url.pathname.match(
      /^\/api\/v1\/admin\/retention\/deletions\/([^/]+)\/holds$/,
    )
    if (holdsMatch) {
      const session = accessSessions.get(bearerToken(request))
      if (!session?.roles.includes('ADMIN')) {
        problem(response, 403, 'FORBIDDEN', 'Administrator access is required')
        return
      }
      const requestId = holdsMatch[1]
      const target = deletionRequests.find((d) => d.requestId === requestId)
      if (!target) {
        problem(
          response,
          404,
          'DELETION_REQUEST_NOT_FOUND',
          'Deletion request was not found',
        )
        return
      }
      if (request.method === 'POST' || request.method === 'PUT') {
        if (target.status === 'COMPLETED') {
          problem(
            response,
            409,
            'CONFLICT',
            'Không thể áp dụng Hold lên yêu cầu xóa đã hoàn tất (COMPLETED).',
          )
          return
        }
        const body = await readBody(request)
        const allowedReasons = new Set([
          'STATUTORY_INQUIRY',
          'PENDING_DISPUTE',
          'ACTIVE_SAFETY_REVIEW',
          'SCHEDULED_APPOINTMENT_ACTIVE',
          'USER_CONTESTED',
          'AUDIT_COMPLIANCE_HOLD',
        ])
        if (!body.holdReason || !allowedReasons.has(body.holdReason)) {
          problem(
            response,
            400,
            'VALIDATION_FAILED',
            'Mã lý do Hold không hợp lệ hoặc chứa nội dung không an toàn.',
          )
          return
        }
        target.holdType = body.holdType
        target.holdReason = body.holdReason
        target.status = 'HELD'
        json(response, 200, target)
        return
      }
      if (request.method === 'DELETE') {
        target.holdType = 'NONE'
        target.holdReason = null
        if (target.retryCount >= target.maxRetries && target.maxRetries > 0) {
          target.status = 'FAILED'
        } else if (target.retryCount > 0) {
          target.status = 'IN_PROGRESS'
        } else {
          target.status = 'PENDING'
        }
        json(response, 200, target)
        return
      }
      problem(response, 405, 'METHOD_NOT_ALLOWED', 'Method is not allowed')
      return
    }

    if (url.pathname === '/api/v1/admin/accounts') {
      const session = accessSessions.get(bearerToken(request))
      if (!session?.roles.includes('ADMIN')) {
        problem(response, 403, 'FORBIDDEN', 'Administrator access is required')
        return
      }
      if (request.method !== 'GET') {
        problem(response, 405, 'METHOD_NOT_ALLOWED', 'Method is not allowed')
        return
      }
      const items = adminAccounts.filter((candidate) => {
        const status = url.searchParams.get('status')
        const role = url.searchParams.get('role')
        const email = url.searchParams.get('email')
        return (
          (!status || candidate.status === status) &&
          (!role || candidate.roles.includes(role)) &&
          (!email || candidate.email === email.toLowerCase())
        )
      })
      json(response, 200, { items, nextCursor: null })
      return
    }

    const adminAccountState = url.pathname.match(
      /^\/api\/v1\/admin\/accounts\/([^/]+)\/state$/,
    )
    if (request.method === 'PUT' && adminAccountState) {
      const session = accessSessions.get(bearerToken(request))
      if (!session?.roles.includes('ADMIN')) {
        problem(response, 403, 'FORBIDDEN', 'Administrator access is required')
        return
      }
      const target = adminAccounts.find(
        ({ accountId }) => accountId === adminAccountState[1],
      )
      if (!target) {
        problem(response, 404, 'ACCOUNT_NOT_FOUND', 'Account was not found')
        return
      }
      if (target.roles.includes('ADMIN')) {
        problem(
          response,
          403,
          'DEDICATED_ADMIN_PROTECTED',
          'Account is protected',
        )
        return
      }
      if (request.headers['if-match'] !== `"${target.version}"`) {
        problem(response, 412, 'VERSION_CONFLICT', 'Account version changed')
        return
      }
      const body = await readBody(request)
      const nextStatus = body.status === 'DISABLED' ? 'DISABLED' : 'ACTIVE'
      if (target.status !== nextStatus) {
        target.status = nextStatus
        target.updatedAt = '2026-10-02T00:00:00Z'
        target.version += 1
      }
      json(response, 200, target, 'application/json', {
        ETag: `"${target.version}"`,
      })
      return
    }

    const adminAccountDetail = url.pathname.match(
      /^\/api\/v1\/admin\/accounts\/([^/]+)$/,
    )
    if (request.method === 'GET' && adminAccountDetail) {
      const session = accessSessions.get(bearerToken(request))
      if (!session?.roles.includes('ADMIN')) {
        problem(response, 403, 'FORBIDDEN', 'Administrator access is required')
        return
      }
      const target = adminAccounts.find(
        ({ accountId }) => accountId === adminAccountDetail[1],
      )
      if (!target) {
        problem(response, 404, 'ACCOUNT_NOT_FOUND', 'Account was not found')
        return
      }
      json(response, 200, target, 'application/json', {
        ETag: `"${target.version}"`,
      })
      return
    }

    if (request.method === 'GET' && url.pathname === '/api/v1/account') {
      const session = accessSessions.get(bearerToken(request))
      state.accountCount += 1

      if (!session || session.expired) {
        problem(response, 401, 'UNAUTHORIZED', 'Authentication is required')
        return
      }

      json(response, 200, account(session))
      return
    }

    if (request.method === 'POST' && url.pathname === '/api/v1/auth/logout') {
      const accessToken = bearerToken(request)
      const session = accessSessions.get(accessToken)
      const body = await readBody(request)
      const refreshSession = refreshSessions.get(body.refreshToken)

      if (!session || refreshSession?.accountId !== session.accountId) {
        problem(response, 401, 'UNAUTHORIZED', 'Authentication is required')
        return
      }

      accessSessions.delete(accessToken)
      refreshSessions.delete(body.refreshToken)
      state.logoutCount += 1
      response.writeHead(204, { 'X-Correlation-Id': correlationId })
      response.end()
      return
    }

    if (
      request.method === 'POST' &&
      url.pathname === '/api/v1/auth/logout-all'
    ) {
      const session = accessSessions.get(bearerToken(request))
      if (!session) {
        problem(response, 401, 'UNAUTHORIZED', 'Authentication is required')
        return
      }

      for (const [token, actor] of accessSessions) {
        if (actor.accountId === session.accountId) accessSessions.delete(token)
      }
      for (const [token, actor] of refreshSessions) {
        if (actor.accountId === session.accountId) refreshSessions.delete(token)
      }
      state.logoutAllCount += 1
      response.writeHead(204, { 'X-Correlation-Id': correlationId })
      response.end()
      return
    }

    problem(response, 404, 'NOT_FOUND', 'Resource not found')
  } catch {
    problem(response, 400, 'VALIDATION_FAILED', 'Request validation failed')
  }
})

reset()
server.listen(port, host)

function shutdown() {
  server.close(() => process.exit(0))
  server.closeAllConnections?.()
  setTimeout(() => process.exit(0), 1000).unref()
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
