import type {
  CompanionChapter,
  CompanionState,
  CompanionStressSession,
  CreateCompanionStressSessionRequest,
  UpdateCompanionStressSessionRequest,
} from '@/mam/core/companion-contract'
import {
  createCompanionStressSession,
  patchCompanionState,
  refreshCompanionState,
  updateCompanionStressSession,
} from '@/mam/companion-state'

import { activeStressChapter } from './stress-model'
import { daysBetween } from '@/mam/core/mam-trajectory'

export type StressState = Readonly<{
  state: CompanionState
  chapter: CompanionChapter | null
  reportChapter: CompanionChapter | null
  sessions: readonly CompanionStressSession[]
}>

const latestReport = (state: CompanionState, today: string) =>
  state.chapters
    .filter(
      (chapter) =>
        chapter.kind === 'STRESS' &&
        chapter.who5End &&
        daysBetween(chapter.startedOn, today) >= 0 &&
        daysBetween(chapter.startedOn, today) <= 13,
    )
    .sort((a, b) => a.startedOn.localeCompare(b.startedOn))
    .at(-1) ?? null

export async function loadStressState(
  accountId: string,
  today: string,
): Promise<StressState> {
  const state = await refreshCompanionState(accountId)
  if (!state) throw new Error('STRESS_STATE_UNAVAILABLE')
  return {
    state,
    chapter: activeStressChapter(state.chapters, today),
    reportChapter: latestReport(state, today),
    sessions: state.sessions,
  }
}

export async function startStressChapter(
  accountId: string,
  startedOn: string,
  who5Start: number[],
) {
  const state = await patchCompanionState(accountId, {
    chapter: { startedOn, kind: 'STRESS', who5Start },
  })
  if (!state) throw new Error('STRESS_CHAPTER_UNAVAILABLE')
  return {
    state,
    chapter: activeStressChapter(state.chapters, startedOn),
    reportChapter: latestReport(state, startedOn),
    sessions: state.sessions,
  }
}

export async function finishStressChapter(
  accountId: string,
  startedOn: string,
  who5End: number[],
  today: string,
) {
  const state = await patchCompanionState(accountId, {
    chapter: { startedOn, kind: 'STRESS', who5End },
  })
  if (!state) throw new Error('STRESS_CHAPTER_UNAVAILABLE')
  return {
    state,
    chapter: activeStressChapter(state.chapters, today),
    reportChapter: latestReport(state, today),
    sessions: state.sessions,
  }
}

export async function createStressSession(
  accountId: string,
  request: CreateCompanionStressSessionRequest,
) {
  const session = await createCompanionStressSession(accountId, request)
  if (!session) throw new Error('STRESS_SESSION_UNAVAILABLE')
  return session
}

export async function finishStressSession(
  accountId: string,
  sessionId: string,
  request: UpdateCompanionStressSessionRequest,
) {
  const session = await updateCompanionStressSession(
    accountId,
    sessionId,
    request,
  )
  if (!session) throw new Error('STRESS_SESSION_UNAVAILABLE')
  return session
}
