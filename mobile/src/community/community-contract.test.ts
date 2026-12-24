import {
  authorSchema,
  commentReactionSchema,
  commentSchema,
  feedPageSchema,
  postDetailSchema,
  postWriteSchema,
  profileSchema,
  uploadIntentSchema,
  uploadWriteSchema,
} from './community-contract'
import {
  fixtureDate,
  fixturePost,
  fixturePostId,
  fixtureSummary,
  fixtureProfile,
} from './community-fixtures'

describe('Community v1.11 public boundary', () => {
  it('accepts additive verified photos on named authors and profiles without exposing anonymous or deleted identity', () => {
    const avatarImage = {
      mediaId: fixturePostId,
      url: 'https://res.cloudinary.com/qa/image/upload/avatar.jpg',
      width: 512,
      height: 512,
    }
    expect(
      authorSchema.parse({ ...fixturePost.author, avatarImage }).avatarImage,
    ).toEqual(avatarImage)
    expect(
      profileSchema.parse({ ...fixtureProfile.profile, avatarImage })
        .avatarImage,
    ).toEqual(avatarImage)
    expect(
      feedPageSchema.safeParse({
        items: [
          {
            ...fixtureSummary,
            author: { ...fixtureSummary.author, avatarImage },
          },
        ],
        nextCursor: null,
        hasMore: false,
      }).success,
    ).toBe(true)
    for (const state of ['ANONYMOUS', 'DELETED']) {
      expect(
        authorSchema.safeParse({
          ...fixturePost.author,
          communityProfileId: state === 'ANONYMOUS' ? null : fixturePostId,
          avatarPreset: null,
          state,
          avatarImage,
        }).success,
      ).toBe(false)
    }
    for (const invalid of [
      null,
      { ...avatarImage, url: 'http://example.com/avatar.jpg' },
      { ...avatarImage, width: 0 },
      { ...avatarImage, ownerAccountId: fixturePostId },
    ]) {
      expect(
        authorSchema.safeParse({ ...fixturePost.author, avatarImage: invalid })
          .success,
      ).toBe(false)
      expect(
        profileSchema.safeParse({
          ...fixtureProfile.profile,
          avatarImage: invalid,
        }).success,
      ).toBe(false)
    }
  })
  it('accepts only the public post projection, without health or private owner fields', () => {
    expect(postDetailSchema.parse(fixturePost)).toEqual(fixturePost)
    for (const field of [
      'actorId',
      'accountId',
      'ownerAccountId',
      'phq9Score',
      'journalText',
      'sentiment',
    ]) {
      expect(
        postDetailSchema.safeParse({ ...fixturePost, [field]: 'private' })
          .success,
      ).toBe(false)
    }
  })
  it('fails closed on anonymous linkage and unknown author or viewer semantics', () => {
    const anonymous = {
      communityProfileId: null,
      displayName: 'Ẩn danh',
      avatarPreset: null,
      state: 'ANONYMOUS',
    }
    expect(authorSchema.safeParse(anonymous).success).toBe(true)
    expect(
      authorSchema.safeParse({
        ...fixturePost.author,
        state: 'DELETED',
        avatarPreset: null,
      }).success,
    ).toBe(true)
    expect(
      authorSchema.safeParse({
        ...anonymous,
        communityProfileId: fixturePostId,
      }).success,
    ).toBe(false)
    expect(
      authorSchema.safeParse({ ...anonymous, avatarPreset: 'LEAF' }).success,
    ).toBe(false)
    expect(
      postDetailSchema.safeParse({
        ...fixturePost,
        viewerState: { reaction: 'ANGRY', bookmarked: false },
      }).success,
    ).toBe(false)
  })
  it('preserves opaque pagination and refuses malformed continuation or unavailable media leakage', () => {
    const page = {
      items: [fixtureSummary],
      nextCursor: 'opaque-not-an-id',
      hasMore: true,
    }
    expect(feedPageSchema.parse(page).nextCursor).toBe('opaque-not-an-id')
    expect(
      feedPageSchema.safeParse({ ...page, nextCursor: null }).success,
    ).toBe(false)
    expect(
      postDetailSchema.safeParse({
        ...fixturePost,
        mediaAvailability: 'UNAVAILABLE',
        media: [
          {
            mediaId: fixturePostId,
            type: 'IMAGE',
            url: 'https://example.com/image',
            width: null,
            height: null,
            durationSeconds: null,
            altText: null,
          },
        ],
      }).success,
    ).toBe(false)
  })
  it('allows supported tombstones without rendering their returned content as an active comment', () => {
    expect(
      commentSchema.parse({
        commentId: fixturePostId,
        postId: fixturePostId,
        parentCommentId: null,
        author: fixturePost.author,
        content: 'Bình luận đã bị xóa.',
        state: 'OWNER_DELETED',
        version: 1,
        createdAt: fixtureDate,
        updatedAt: fixtureDate,
      }).state,
    ).toBe('OWNER_DELETED')
  })
  it('bounds topic, identity, warning and media writes without actor or clinical payloads', () => {
    const body = {
      content: 'Một chia sẻ',
      topics: ['MY_STORY'],
      mediaIds: [],
      authorMode: 'ANONYMOUS',
      resourceId: null,
      sensitiveContentWarning: null,
    }
    expect(postWriteSchema.safeParse(body).success).toBe(true)
    expect(
      postWriteSchema.safeParse({ ...body, actorId: fixturePostId }).success,
    ).toBe(false)
    expect(
      postWriteSchema.safeParse({ ...body, topics: ['MY_STORY', 'MY_STORY'] })
        .success,
    ).toBe(false)
    expect(
      postWriteSchema.safeParse({
        ...body,
        sensitiveContentWarning: 'HIGH_RISK',
      }).success,
    ).toBe(false)
  })
  it('applies the 1.19 post and reel write rules', () => {
    const body = {
      content: '',
      topics: [],
      mediaIds: [fixturePostId],
      authorMode: 'PROFILE',
      resourceId: null,
      sensitiveContentWarning: null,
    }
    const ok = (value: object) => postWriteSchema.safeParse(value).success
    // A POST needs text or media; topics are optional.
    expect(ok(body)).toBe(true)
    expect(ok({ ...body, kind: 'POST', mediaIds: [] })).toBe(false)
    expect(ok({ ...body, content: '   ', mediaIds: [] })).toBe(false)
    expect(ok({ ...body, content: 'Chỉ chữ', mediaIds: [] })).toBe(true)
    expect(
      ok({
        ...body,
        topics: [
          'MY_STORY',
          'SMALL_MILESTONE',
          'HELPFUL_REFLECTION',
          'PEER_QUESTION',
        ],
      }),
    ).toBe(false)
    // A REEL is one video, no topic, caption optional.
    expect(ok({ ...body, kind: 'REEL' })).toBe(true)
    expect(ok({ ...body, kind: 'REEL', content: 'Chú thích' })).toBe(true)
    expect(ok({ ...body, kind: 'REEL', mediaIds: [] })).toBe(false)
    expect(
      ok({
        ...body,
        kind: 'REEL',
        mediaIds: [fixturePostId, '22222222-2222-4222-8222-222222222222'],
      }),
    ).toBe(false)
    expect(ok({ ...body, kind: 'REEL', topics: ['MY_STORY'] })).toBe(false)
    expect(ok({ ...body, kind: 'LIVE' })).toBe(false)
  })
  it('reads kind, empty text and no topics, and defaults kind to POST before the backend ships it', () => {
    const { kind: _kind, ...legacy } = fixturePost
    expect(postDetailSchema.parse(legacy).kind).toBe('POST')
    expect(
      postDetailSchema.parse({
        ...fixturePost,
        kind: 'REEL',
        content: '',
        topics: [],
      }),
    ).toMatchObject({ kind: 'REEL', content: '', topics: [] })
    const { content: _content, ...summary } = fixturePost
    expect(
      feedPageSchema.safeParse({
        items: [{ ...summary, contentPreview: '', topics: [] }],
        nextCursor: null,
        hasMore: false,
      }).success,
    ).toBe(true)
    expect(
      postDetailSchema.safeParse({ ...fixturePost, kind: 'LIVE' }).success,
    ).toBe(false)
  })
  it('allowlists bounded upload formats and credential-free provider targets', () => {
    expect(
      uploadWriteSchema.safeParse({
        fileName: 'story.jpg',
        mediaType: 'IMAGE',
        mimeType: 'image/jpeg',
        sizeBytes: 10_485_760,
      }).success,
    ).toBe(true)
    expect(
      uploadWriteSchema.safeParse({
        fileName: 'story.jpg',
        mediaType: 'IMAGE',
        mimeType: 'image/jpeg',
        sizeBytes: 10_485_761,
      }).success,
    ).toBe(false)
    const intent = {
      mediaId: fixturePostId,
      state: 'PENDING',
      version: 0,
      uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
      expiresAt: fixtureDate,
      uploadFields: { signature: 'signed', timestamp: '1' },
    }
    expect(uploadIntentSchema.safeParse(intent).success).toBe(true)
    for (const url of [
      'https://evil.test/upload',
      'http://api.cloudinary.com/upload',
      'https://user:pass@api.cloudinary.com/upload',
    ])
      expect(
        uploadIntentSchema.safeParse({ ...intent, uploadUrl: url }).success,
      ).toBe(false)
  })
  it('accepts only the comment reaction shape with a known kind and a non-negative count', () => {
    const value = { commentId: fixturePostId, reaction: null, reactionCount: 0 }
    expect(commentReactionSchema.parse(value)).toEqual(value)
    expect(
      commentReactionSchema.safeParse({ ...value, reaction: 'SUPPORT' })
        .success,
    ).toBe(true)
    expect(
      commentReactionSchema.safeParse({ ...value, reaction: 'ANGRY' }).success,
    ).toBe(false)
    expect(
      commentReactionSchema.safeParse({ ...value, reactionCount: -1 }).success,
    ).toBe(false)
    expect(
      commentReactionSchema.safeParse({ ...value, extra: 1 }).success,
    ).toBe(false)
  })
})
