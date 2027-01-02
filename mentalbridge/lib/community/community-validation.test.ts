import { describe, expect, it } from 'vitest'

import {
  parseCommunityFeedPage,
  parseCommunityProfile,
  parseCommunityProfileInput,
  parseCommunityAvatarInput,
  parseCommunityAvatarImage,
  parseCommunityPostDetail,
  parseCommunityPostWrite,
  parseCommunityTopics,
  parseCreateMediaUploadIntent,
  parseMediaUploadIntent,
  parseCommunityMediaRecord,
  parseModerationActionInput,
  parseModerationCase,
  parseOwnerVersion,
  parseCommunityCommentPage,
  parseCreateCommentRequest,
  parseUpdateCommentRequest,
  parsePutReactionRequest,
  parseCommunityPostReactionList,
} from './community-validation'

const post = {
  postId: '20000000-0000-4000-8000-000000000009',
  kind: 'POST',
  author: {
    communityProfileId: '10000000-0000-4000-8000-000000000002',
    avatarPreset: 'LEAF',
    displayName: 'Minh An',
    state: 'ACTIVE',
  },
  topics: ['MY_STORY'],
  media: [
    {
      mediaId: '30000000-0000-4000-8000-000000000001',
      type: 'IMAGE',
      url: 'https://media.example.test/story.webp',
      width: 1200,
      height: 800,
      durationSeconds: null,
      altText: 'Hình minh họa',
    },
  ],
  mediaAvailability: 'READY',
  counts: { comments: 2, reactions: 3 },
  viewerState: { reaction: null, bookmarked: false },
  publishedAt: '2026-09-29T05:00:00Z',
  updatedAt: '2026-09-29T05:00:00Z',
}

describe('Community response validation', () => {
  it('accepts text-free, topic-free posts, reads a missing kind as POST and rejects an unknown kind', () => {
    expect(
      parseCommunityPostDetail({ ...post, content: '', topics: [] }),
    ).not.toBeNull()
    expect(
      parseCommunityPostDetail({
        ...post,
        kind: 'REEL',
        content: '',
        topics: [],
      }),
    ).toMatchObject({ kind: 'REEL' })
    const withoutKind = { ...post, content: 'x' }
    Reflect.deleteProperty(withoutKind, 'kind')
    // An older backend sends no kind: the post is a POST.
    expect(parseCommunityPostDetail(withoutKind)).toMatchObject({
      kind: 'POST',
    })
    expect(
      parseCommunityPostDetail({ ...post, kind: 'STORY', content: 'x' }),
    ).toBeNull()
    expect(
      parseCommunityPostDetail({
        ...post,
        content: 'x',
        topics: ['MY_STORY', 'SMALL_MILESTONE', 'PEER_QUESTION', 'MY_STORY'],
      }),
    ).toBeNull()
  })

  it('mirrors the POST and REEL write rules with optional topics', () => {
    const video = '30000000-0000-4000-8000-000000000002'
    expect(
      parseCommunityPostWrite({
        content: 'Chỉ có chữ',
        topics: [],
        mediaIds: [],
      }),
    ).not.toBeNull()
    expect(
      parseCommunityPostWrite({ content: '', topics: [], mediaIds: [video] }),
    ).not.toBeNull()
    expect(
      parseCommunityPostWrite({ content: '  ', topics: [], mediaIds: [] }),
    ).toBeNull()
    expect(
      parseCommunityPostWrite({
        kind: 'REEL',
        content: '',
        topics: [],
        mediaIds: [video],
      }),
    ).not.toBeNull()
    for (const reel of [
      { content: 'Chú thích', topics: [], mediaIds: [] },
      { content: '', topics: [], mediaIds: [video, video] },
      { content: '', topics: ['MY_STORY'], mediaIds: [video] },
    ])
      expect(parseCommunityPostWrite({ kind: 'REEL', ...reel })).toBeNull()
    expect(
      parseCommunityPostWrite({
        kind: 'STORY',
        content: 'x',
        topics: [],
        mediaIds: [],
      }),
    ).toBeNull()
  })

  it('accepts only an owned-media selection shape, never a photo URL or another owner', () => {
    const mediaId = '30000000-0000-4000-8000-000000000001'
    expect(parseCommunityAvatarInput({ mediaId })).toEqual({ mediaId })
    expect(parseCommunityAvatarInput({ mediaId: null })).toEqual({
      mediaId: null,
    })
    for (const input of [
      {},
      { mediaId: '1-1-1-1-1' },
      { mediaId, accountId: mediaId },
      { url: 'https://example.test/photo' },
    ]) {
      expect(parseCommunityAvatarInput(input)).toBeNull()
    }
  })

  it('validates photo metadata and rejects anonymous or deleted author photo leakage', () => {
    const avatarImage = {
      mediaId: '30000000-0000-4000-8000-000000000001',
      url: 'https://media.example.test/avatar.webp',
      width: 800,
      height: 800,
    }
    expect(parseCommunityAvatarImage(avatarImage)).toEqual(avatarImage)
    expect(
      parseCommunityPostDetail({
        ...post,
        author: { ...post.author, avatarImage },
        content: 'Hôm nay',
      })?.author.avatarImage,
    ).toEqual(avatarImage)
    for (const invalid of [
      { ...avatarImage, url: 'javascript:alert(1)' },
      { ...avatarImage, width: null },
      { ...avatarImage, height: 0 },
      { ...avatarImage, storageKey: 'private' },
    ]) {
      expect(parseCommunityAvatarImage(invalid)).toBeNull()
    }
    for (const state of ['DELETED', 'ANONYMOUS']) {
      expect(
        parseCommunityPostDetail({
          ...post,
          author: { ...post.author, state, avatarImage },
          content: 'Hôm nay',
        }),
      ).toBeNull()
    }
  })
  it('accepts contract-shaped feed and detail payloads', () => {
    expect(
      parseCommunityFeedPage({
        items: [{ ...post, contentPreview: 'Một câu chuyện.' }],
        nextCursor: null,
        hasMore: false,
      }),
    ).not.toBeNull()
    expect(
      parseCommunityPostDetail({ ...post, content: 'Nội dung đầy đủ.' }),
    ).not.toBeNull()
  })

  it('accepts one resource reference, normalizes legacy posts and rejects drift', () => {
    const resourceId = '40000000-0000-4000-8000-000000000001'
    const legacy = parseCommunityPostDetail({
      ...post,
      content: 'Nội dung cũ vẫn đọc được.',
    })
    const current = parseCommunityPostDetail({
      ...post,
      content: 'Nội dung có tài nguyên.',
      resourceAttachment: { resourceId },
    })

    expect(legacy?.resourceAttachment).toBeNull()
    expect(current?.resourceAttachment).toEqual({ resourceId })
    expect(
      parseCommunityPostDetail({
        ...post,
        content: 'Không chấp nhận metadata do Community tự giữ.',
        resourceAttachment: { resourceId, title: 'Bản sao không hợp lệ' },
      }),
    ).toBeNull()
    expect(
      parseCommunityPostWrite({
        content: 'Chia sẻ tài nguyên',
        topics: ['HELPFUL_RESOURCE'],
        mediaIds: [],
        resourceId,
      }),
    ).not.toBeNull()
    expect(
      parseCommunityPostWrite({
        content: 'Sai định danh',
        topics: ['HELPFUL_RESOURCE'],
        mediaIds: [],
        resourceId: 'not-a-uuid',
      }),
    ).toBeNull()
  })

  it('normalizes absent warnings and accepts only the bounded explicit warning', () => {
    const legacy = parseCommunityPostDetail({
      ...post,
      content: 'Nội dung không có cảnh báo.',
    })
    const warned = parseCommunityPostDetail({
      ...post,
      content: 'Nội dung có cảnh báo.',
      sensitiveContentWarning: 'SENSITIVE_CONTENT',
    })

    expect(legacy?.sensitiveContentWarning).toBeNull()
    expect(warned?.sensitiveContentWarning).toBe('SENSITIVE_CONTENT')
    expect(
      parseCommunityPostDetail({
        ...post,
        content: 'Không nhận nhãn suy diễn.',
        sensitiveContentWarning: 'INFERRED_DISTRESS',
      }),
    ).toBeNull()
    expect(
      parseCommunityPostWrite({
        content: 'Tác giả chủ động cảnh báo.',
        topics: ['MY_STORY'],
        mediaIds: [],
        sensitiveContentWarning: 'SENSITIVE_CONTENT',
      }),
    ).not.toBeNull()
    expect(
      parseCommunityPostWrite({
        content: 'Không nhận nhãn tự động.',
        topics: ['MY_STORY'],
        mediaIds: [],
        sensitiveContentWarning: 'NEGATIVE_SENTIMENT',
      }),
    ).toBeNull()
  })

  it('requires moderation evidence media', () => {
    const moderationCase = {
      caseId: '30db3d3e-fa1b-4e1e-907c-581e2272c7cd',
      targetType: 'POST',
      targetId: '4b1f3af2-1f09-47a0-97de-d53af155249b',
      state: 'OPEN',
      priority: 'NORMAL',
      reportReasons: ['SPAM'],
      reportContexts: [],
      evidence: { content: '', state: 'ACTIVE', version: 1, media: [] },
      actions: [],
      createdAt: '2026-11-06T16:48:59Z',
      updatedAt: '2026-11-06T16:48:59Z',
      version: 0,
    }
    const media = {
      mediaId: '8a1f3af2-1f09-47a0-97de-d53af155249b',
      type: 'VIDEO',
      url: 'https://res.cloudinary.com/demo/video/upload/reel.mp4',
      width: null,
      height: null,
      durationSeconds: 12,
      altText: null,
    }
    expect(parseModerationCase(moderationCase)?.evidence.media).toEqual([])
    expect(
      parseModerationCase({
        ...moderationCase,
        evidence: { content: '', state: 'ACTIVE', version: 1 },
      }),
    ).toBeNull()
    expect(
      parseModerationCase({
        ...moderationCase,
        evidence: { ...moderationCase.evidence, media: [media] },
      })?.evidence.media,
    ).toEqual([media])
    expect(
      parseModerationCase({
        ...moderationCase,
        evidence: {
          ...moderationCase.evidence,
          media: [{ ...media, url: 'http://example.test/reel.mp4' }],
        },
      }),
    ).toBeNull()
  })

  it('accepts only declared moderator warning commands with stable reason codes', () => {
    expect(
      parseModerationActionInput({
        action: 'APPLY_SENSITIVE_WARNING',
        reasonCode: 'AUTHOR_REQUESTED_REVIEW',
      }),
    ).toEqual({
      action: 'APPLY_SENSITIVE_WARNING',
      reasonCode: 'AUTHOR_REQUESTED_REVIEW',
    })
    expect(
      parseModerationActionInput({
        action: 'INFER_DISTRESS_WARNING',
        reasonCode: 'MODEL_SCORE',
      }),
    ).toBeNull()
  })

  it('accepts legacy v1.5 posts without inventing interaction capability', () => {
    const legacyPost = { ...post }
    Reflect.deleteProperty(legacyPost, 'viewerState')
    const feed = parseCommunityFeedPage({
      items: [{ ...legacyPost, contentPreview: 'Má»™t cĂ¢u chuyá»‡n.' }],
      nextCursor: null,
      hasMore: false,
    })
    const detail = parseCommunityPostDetail({
      ...legacyPost,
      content: 'Ná»™i dung Ä‘áº§y Ä‘á»§.',
    })

    expect(feed).not.toBeNull()
    expect(detail).not.toBeNull()
    expect(feed?.items[0]).not.toHaveProperty('viewerState')
    expect(detail).not.toHaveProperty('viewerState')
  })

  it('accepts both rollout author shapes and normalizes the legacy avatar', () => {
    const legacyAuthor = {
      communityProfileId: post.author.communityProfileId,
      displayName: post.author.displayName,
      state: post.author.state,
    }
    const legacyFeed = parseCommunityFeedPage({
      items: [
        { ...post, author: legacyAuthor, contentPreview: 'Một câu chuyện.' },
      ],
      nextCursor: null,
      hasMore: false,
    })
    const currentFeed = parseCommunityFeedPage({
      items: [{ ...post, contentPreview: 'Một câu chuyện.' }],
      nextCursor: null,
      hasMore: false,
    })
    const legacyDetail = parseCommunityPostDetail({
      ...post,
      author: legacyAuthor,
      content: 'Nội dung đầy đủ.',
    })
    const currentDetail = parseCommunityPostDetail({
      ...post,
      content: 'Nội dung đầy đủ.',
    })

    expect(legacyFeed?.items[0].author.avatarPreset).toBeNull()
    expect(legacyDetail?.author.avatarPreset).toBeNull()
    expect(currentFeed?.items[0].author.avatarPreset).toBe('LEAF')
    expect(currentDetail?.author.avatarPreset).toBe('LEAF')
    expect(
      parseCommunityPostDetail({
        ...post,
        author: {
          ...legacyAuthor,
          accountSubject: '00000000-0000-4000-8000-000000000001',
        },
        content: 'Nội dung đầy đủ.',
      }),
    ).toBeNull()
  })

  it('measures user text limits by Unicode code point', () => {
    const emoji = '🙂'
    expect(
      parseCommunityFeedPage({
        items: [
          {
            ...post,
            author: { ...post.author, displayName: emoji.repeat(80) },
            contentPreview: emoji.repeat(421),
          },
        ],
        nextCursor: null,
        hasMore: false,
      }),
    ).not.toBeNull()
    expect(
      parseCommunityPostDetail({ ...post, content: emoji.repeat(5000) }),
    ).not.toBeNull()

    expect(
      parseCommunityFeedPage({
        items: [
          {
            ...post,
            author: { ...post.author, displayName: emoji.repeat(81) },
            contentPreview: emoji.repeat(421),
          },
        ],
        nextCursor: null,
        hasMore: false,
      }),
    ).toBeNull()
    expect(
      parseCommunityFeedPage({
        items: [{ ...post, contentPreview: emoji.repeat(422) }],
        nextCursor: null,
        hasMore: false,
      }),
    ).toBeNull()
    expect(
      parseCommunityPostDetail({ ...post, content: emoji.repeat(5001) }),
    ).toBeNull()
    expect(
      parseCommunityPostWrite({
        content: emoji.repeat(5000),
        topics: ['MY_STORY'],
        mediaIds: [],
      }),
    ).not.toBeNull()
    expect(
      parseCommunityPostWrite({
        content: emoji.repeat(5001),
        topics: ['MY_STORY'],
        mediaIds: [],
      }),
    ).toBeNull()
  })

  it('accepts only quoted safe owner versions', () => {
    expect(parseOwnerVersion('"0"')).toBe(0)
    expect(parseOwnerVersion('"42"')).toBe(42)
    expect(parseOwnerVersion('42')).toBeNull()
    expect(parseOwnerVersion('"01"')).toBeNull()
  })

  it('rejects unsafe media URLs and inconsistent cursor state', () => {
    expect(
      parseCommunityPostDetail({
        ...post,
        content: 'Nội dung đầy đủ.',
        media: [{ ...post.media[0], url: 'javascript:alert(1)' }],
      }),
    ).toBeNull()
    expect(
      parseCommunityFeedPage({ items: [], nextCursor: null, hasMore: true }),
    ).toBeNull()
  })

  it('rejects undeclared fields so private owner or health data cannot cross the BFF', () => {
    expect(
      parseCommunityPostDetail({
        ...post,
        content: 'Nội dung đầy đủ.',
        accountSubject: '00000000-0000-4000-8000-000000000001',
      }),
    ).toBeNull()
    expect(
      parseCommunityFeedPage({
        items: [
          {
            ...post,
            contentPreview: 'Một câu chuyện.',
            inferredEmotion: 'SAD',
          },
        ],
        nextCursor: null,
        hasMore: false,
      }),
    ).toBeNull()
  })

  it('accepts only the contract-safe anonymous author projection and write mode', () => {
    const anonymousAuthor = {
      communityProfileId: null,
      avatarPreset: null,
      displayName: 'Thành viên ẩn danh',
      state: 'ANONYMOUS',
    }

    expect(
      parseCommunityPostDetail({
        ...post,
        author: anonymousAuthor,
        content: 'Một chia sẻ ẩn danh.',
      }),
    ).not.toBeNull()
    expect(
      parseCommunityPostDetail({
        ...post,
        author: {
          ...anonymousAuthor,
          communityProfileId: post.author.communityProfileId,
        },
        content: 'Không được làm lộ hồ sơ cộng đồng.',
      }),
    ).toBeNull()
    expect(
      parseCommunityPostWrite({
        content: 'Một chia sẻ ẩn danh.',
        topics: ['MY_STORY'],
        mediaIds: [],
        authorMode: 'ANONYMOUS',
      }),
    ).not.toBeNull()
    expect(
      parseCommunityPostWrite({
        content: 'Sai chế độ tác giả.',
        topics: ['MY_STORY'],
        mediaIds: [],
        authorMode: 'HIDDEN',
      }),
    ).toBeNull()
  })

  it('accepts an empty or partially active unique governed topic catalogue', () => {
    const topics = [
      'MY_STORY',
      'SMALL_MILESTONE',
      'HELPFUL_REFLECTION',
      'PEER_QUESTION',
      'EXPERIENCE_SHARING',
      'HELPFUL_RESOURCE',
    ].map((code) => ({ code, label: code, description: `Mô tả ${code}` }))

    expect(parseCommunityTopics(topics)).not.toBeNull()
    expect(parseCommunityTopics([])).toEqual([])
    expect(parseCommunityTopics(topics.slice(0, 5))).toEqual(topics.slice(0, 5))
    expect(parseCommunityTopics([...topics.slice(0, 5), topics[0]])).toBeNull()
  })

  it('accepts only the bounded public Community display identity contract', () => {
    const profile = {
      communityProfileId: '10000000-0000-4000-8000-000000000002',
      displayName: '🌿'.repeat(80),
      avatarPreset: 'LEAF',
      status: 'ACTIVE',
      version: 1,
      createdAt: '2026-09-29T05:00:00Z',
      updatedAt: '2026-09-29T05:10:00Z',
    }
    expect(parseCommunityProfile(profile)).not.toBeNull()
    expect(
      parseCommunityProfile({
        ...profile,
        accountSubject: '00000000-0000-4000-8000-000000000001',
      }),
    ).toBeNull()
    expect(
      parseCommunityProfileInput({
        displayName: 'Mầm Xanh',
        avatarPreset: null,
      }),
    ).not.toBeNull()
    expect(
      parseCommunityProfileInput({
        displayName: 'Mầm Xanh',
        avatarPreset: 'https://example.test/me.png',
      }),
    ).toBeNull()
  })

  it('validates bounded media commands and Cloudinary-only signed intents', () => {
    expect(
      parseCreateMediaUploadIntent({
        fileName: 'ảnh.webp',
        mediaType: 'IMAGE',
        mimeType: 'image/webp',
        sizeBytes: 10_485_760,
      }),
    ).not.toBeNull()
    expect(
      parseCreateMediaUploadIntent({
        fileName: 'ảnh.svg',
        mediaType: 'IMAGE',
        mimeType: 'image/svg+xml',
        sizeBytes: 100,
      }),
    ).toBeNull()
    expect(
      parseCreateMediaUploadIntent({
        fileName: 'ảnh.png',
        mediaType: 'IMAGE',
        mimeType: 'image/png',
        sizeBytes: 10_485_761,
      }),
    ).toBeNull()

    const intent = {
      mediaId: '30000000-0000-4000-8000-000000000001',
      state: 'PENDING',
      uploadUrl: 'https://api.cloudinary.com/v1_1/test/image/upload',
      expiresAt: '2026-09-30T08:30:00Z',
      uploadFields: {
        api_key: 'public-key',
        public_id: 'scoped-id',
        signature: 'signed-value',
      },
      version: 0,
    }
    expect(parseMediaUploadIntent(intent)).not.toBeNull()
    expect(
      parseMediaUploadIntent({
        ...intent,
        uploadUrl: 'https://uploads.attacker.example/file',
      }),
    ).toBeNull()
    expect(
      parseMediaUploadIntent({ ...intent, apiSecret: 'must-not-cross-bff' }),
    ).toBeNull()

    expect(
      parseCommunityMediaRecord({
        mediaId: intent.mediaId,
        mediaType: 'IMAGE',
        state: 'READY',
        version: 1,
        createdAt: '2026-09-30T08:20:00Z',
        updatedAt: '2026-09-30T08:21:00Z',
      }),
    ).not.toBeNull()
  })

  it('accepts only bounded comment pages and one-level write shapes', () => {
    const comment = {
      commentId: '40000000-0000-4000-8000-000000000001',
      postId: post.postId,
      parentCommentId: null,
      author: post.author,
      content: 'Mình đang lắng nghe bạn.',
      state: 'ACTIVE',
      version: 0,
      createdAt: post.publishedAt,
      updatedAt: post.updatedAt,
    }
    expect(
      parseCommunityCommentPage({
        items: [comment],
        nextCursor: null,
        hasMore: false,
      }),
    ).not.toBeNull()
    expect(
      parseCommunityCommentPage({
        items: [{ ...comment, journalEntryId: 'private' }],
        nextCursor: null,
        hasMore: false,
      }),
    ).toBeNull()
    expect(
      parseCommunityCommentPage({
        items: [{ ...comment, postAuthor: true, viewerIsAuthor: false }],
        nextCursor: null,
        hasMore: false,
      }),
    ).not.toBeNull()
    expect(
      parseCommunityCommentPage({
        items: [{ ...comment, viewerIsAuthor: 'yes' }],
        nextCursor: null,
        hasMore: false,
      }),
    ).toBeNull()
    expect(
      parseCreateCommentRequest({
        content: 'Một lời động viên.',
        parentCommentId: comment.commentId,
      }),
    ).not.toBeNull()
    expect(
      parseCreateCommentRequest({
        content: 'Không nhận cấp lồng.',
        parentCommentId: comment.commentId,
        grandparentCommentId: comment.commentId,
      }),
    ).toBeNull()
    expect(
      parseUpdateCommentRequest({ content: 'Đã chỉnh sửa.' }),
    ).not.toBeNull()
    expect(parseUpdateCommentRequest({ content: ' '.repeat(3) })).toBeNull()
  })
})

describe('parsePutReactionRequest', () => {
  it('accepts the seven supportive reactions and nothing else', () => {
    for (const reaction of [
      'SUPPORT',
      'RELATE',
      'THANK_YOU',
      'LIKE',
      'EMPATHY',
      'CHEER',
      'GROWTH',
    ])
      expect(parsePutReactionRequest({ reaction })).toEqual({ reaction })
    expect(parsePutReactionRequest({ reaction: 'ANGRY' })).toBeNull()
  })
})

describe('parseCommunityPostReactionList', () => {
  const reactor = {
    communityProfileId: '10000000-0000-4000-8000-000000000002',
    displayName: 'Minh An',
    avatarPreset: null,
    reaction: 'EMPATHY',
    reactedAt: '2026-09-29T05:00:00Z',
    self: false,
  }

  it('accepts a bounded reactor list and rejects malformed shapes', () => {
    const list = { items: [reactor], count: 1 }
    expect(parseCommunityPostReactionList(list)).toEqual(list)
    expect(
      parseCommunityPostReactionList({ items: [], count: 0 }),
    ).not.toBeNull()
    expect(
      parseCommunityPostReactionList({
        items: [{ ...reactor, reaction: 'ANGRY' }],
        count: 1,
      }),
    ).toBeNull()
    expect(
      parseCommunityPostReactionList({
        items: [{ ...reactor, extra: true }],
        count: 1,
      }),
    ).toBeNull()
    expect(
      parseCommunityPostReactionList({ items: [reactor], count: -1 }),
    ).toBeNull()
  })
})
