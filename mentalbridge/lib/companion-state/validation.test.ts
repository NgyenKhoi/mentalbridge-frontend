import { describe, expect, it } from 'vitest'

import {
  parseCompanionState,
  parseCompanionStressSession,
  parseCreateStressSession,
  parseUpdateCompanionState,
  parseUpdateStressSession,
} from './validation'

const id = '30000000-0000-4000-8000-000000000001'
const stamp = '2026-12-07T02:00:00.000Z'
const state = {
  focus: null,
  chapters: [],
  commitments: [],
  ui: { guide: null, seen: [] },
  revision: 1,
}
const session = {
  id,
  localDate: '2026-12-07',
  before: 8,
  after: null,
  factors: ['work'],
  tool: null,
  createdAt: stamp,
  updatedAt: stamp,
}

describe('stress session validation', () => {
  it('reads a state from before sessions existed as having none', () => {
    expect(parseCompanionState(state)?.sessions).toEqual([])
  })

  it('reads a state with sessions and rejects a malformed one', () => {
    expect(
      parseCompanionState({ ...state, sessions: [session] })?.sessions,
    ).toHaveLength(1)
    expect(
      parseCompanionState({
        ...state,
        sessions: [{ ...session, before: 11 }],
      }),
    ).toBeNull()
  })

  it('reads a stored session that repeats a factor, so one such session never hides the whole state', () => {
    const repeated = { ...session, factors: ['work', 'work'] }
    expect(parseCompanionStressSession(repeated)).not.toBeNull()
    expect(
      parseCompanionState({ ...state, sessions: [repeated] })?.sessions,
    ).toHaveLength(1)
    expect(
      parseCompanionStressSession({ ...session, factors: ['money'] }),
    ).toBeNull()
  })

  it('reads a chapter with its kind and WHO-5 answers', () => {
    const chapter = {
      startedOn: '2026-12-07',
      kind: 'STRESS',
      who5Start: [1, 2, 3, 4, 5],
      updatedAt: stamp,
    }
    expect(
      parseCompanionState({ ...state, chapters: [chapter] }),
    ).not.toBeNull()
    expect(
      parseCompanionState({
        ...state,
        chapters: [{ ...chapter, who5Start: [1, 2, 3, 4, 6] }],
      }),
    ).toBeNull()
  })

  it('accepts the chapter kind and WHO-5 answers in an update', () => {
    expect(
      parseUpdateCompanionState({
        chapter: {
          startedOn: '2026-12-07',
          kind: 'STRESS',
          who5End: [0, 1, 2, 3, 4],
        },
      }),
    ).not.toBeNull()
    expect(
      parseUpdateCompanionState({
        chapter: { startedOn: '2026-12-07', who5End: [0, 1, 2] },
      }),
    ).toBeNull()
  })

  it('accepts a create body with or without a tool', () => {
    const body = { localDate: '2026-12-07', before: 0, factors: [] }
    expect(parseCreateStressSession(body)).toEqual(body)
    expect(
      parseCreateStressSession({ ...body, tool: 'BREATHE' }),
    ).not.toBeNull()
  })

  it.each([
    ['vented text', { text: 'viết ra hết' }],
    ['a note', { note: 'x' }],
    ['after', { after: 3 }],
    ['level 11', { before: 11 }],
    ['level -1', { before: -1 }],
    ['a half level', { before: 2.5 }],
    ['a repeated factor', { factors: ['work', 'work'] }],
    ['four factors', { factors: ['work', 'study', 'sleep', 'family'] }],
    ['an unknown factor', { factors: ['money'] }],
  ])('rejects a create body with %s', (_name, patch) => {
    expect(
      parseCreateStressSession({
        localDate: '2026-12-07',
        before: 8,
        factors: ['work'],
        ...patch,
      }),
    ).toBeNull()
  })

  it('accepts an update with after, tool or both, and rejects the rest', () => {
    expect(parseUpdateStressSession({ after: 5 })).toEqual({ after: 5 })
    expect(parseUpdateStressSession({ tool: 'STRETCH' })).not.toBeNull()
    expect(parseUpdateStressSession({ after: 10, tool: null })).not.toBeNull()
    expect(parseUpdateStressSession({})).toBeNull()
    expect(parseUpdateStressSession({ after: 11 })).toBeNull()
    expect(parseUpdateStressSession({ after: 3, text: 'x' })).toBeNull()
    expect(parseUpdateStressSession({ after: 3, before: 1 })).toBeNull()
  })

  it('checks a session answer against its own shape', () => {
    expect(parseCompanionStressSession(session)).not.toBeNull()
    expect(parseCompanionStressSession({ ...session, id: 'x' })).toBeNull()
    expect(parseCompanionStressSession({ ...session, tool: 'RUN' })).toBeNull()
  })
})
