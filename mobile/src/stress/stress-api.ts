import type { AxiosInstance } from 'axios'

import type {
  CompanionChapter,
  CompanionState,
  CompanionStressSession,
  CreateCompanionStressSessionRequest,
  UpdateCompanionStateRequest,
  UpdateCompanionStressSessionRequest,
} from '@/mam/core/companion-contract'

export type StressState = Readonly<{
  state: CompanionState
  chapter: CompanionChapter | null
  sessions: readonly CompanionStressSession[]
}>

export async function loadStressState(
  client: AxiosInstance,
): Promise<StressState> {
  const { data } = await client.get<CompanionState>('/api/v1/companion-state')
  return {
    state: data,
    chapter: data.chapters.find((chapter) => chapter.kind === 'STRESS') ?? null,
    sessions: data.sessions,
  }
}

export async function startStressChapter(
  client: AxiosInstance,
  startedOn: string,
) {
  const body: UpdateCompanionStateRequest = {
    chapter: { startedOn, kind: 'STRESS' },
  }
  await client.patch('/api/v1/companion-state', body)
  return loadStressState(client)
}

export async function createStressSession(
  client: AxiosInstance,
  request: CreateCompanionStressSessionRequest,
) {
  const { data } = await client.post<CompanionStressSession>(
    '/api/v1/companion-state/sessions',
    request,
  )
  return data
}

export async function finishStressSession(
  client: AxiosInstance,
  sessionId: string,
  request: UpdateCompanionStressSessionRequest,
) {
  const { data } = await client.patch<CompanionStressSession>(
    `/api/v1/companion-state/sessions/${sessionId}`,
    request,
  )
  return data
}
