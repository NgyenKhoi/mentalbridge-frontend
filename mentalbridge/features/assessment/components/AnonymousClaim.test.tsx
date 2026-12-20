import { http, HttpResponse } from 'msw'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  bindPendingAnonymousClaim,
  hasPendingAnonymousClaim,
  savePendingAnonymousClaim,
} from '@/features/assessment/api/anonymous-claim'
import { mockServer } from '@/tests/mocks/server'

const replace = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }))

import AnonymousClaim from './AnonymousClaim'

const URL = 'http://localhost/api/care/anonymous-assessments/claim'
const problem = (status: number, code: string) =>
  HttpResponse.json(
    { type: 'about:blank', title: 'x', status, code, correlationId: 'c-1' },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  )
const episode = {
  episodeId: '30000000-0000-4000-8000-000000000001',
  purpose: 'INITIAL_CHECK',
  status: 'COMPLETED',
  phq9AssessmentId: null,
  gad7AssessmentId: null,
  supportEvaluationId: null,
  presentationEvaluationId: '40000000-0000-4000-8000-000000000001',
  createdAt: '2026-12-17T00:00:00Z',
  updatedAt: '2026-12-17T00:00:00Z',
  version: 1,
}

describe('AnonymousClaim', () => {
  beforeEach(() => {
    window.localStorage.clear()
    replace.mockReset()
  })

  it('does nothing without a tapped save: no call, straight to the dashboard', async () => {
    let called = false
    mockServer.use(
      http.post(URL, () => {
        called = true
        return HttpResponse.json({})
      }),
    )
    render(<AnonymousClaim />)
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard'))
    expect(called).toBe(false)
  })

  it('opens the combined meaning of the claimed episode and clears the marker', async () => {
    savePendingAnonymousClaim()
    bindPendingAnonymousClaim('member@example.com')
    mockServer.use(
      http.post(URL, () =>
        HttpResponse.json({
          status: 'CLAIMED',
          profileExists: true,
          assessments: [],
          screeningEpisode: episode,
        }),
      ),
    )
    render(<AnonymousClaim />)
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith(
        `/assessments/results/${episode.presentationEvaluationId}`,
      ),
    )
    expect(hasPendingAnonymousClaim()).toBe(false)
  })

  it('goes to the remaining instrument when only one was claimed', async () => {
    savePendingAnonymousClaim()
    bindPendingAnonymousClaim('member@example.com')
    mockServer.use(
      http.post(URL, () =>
        HttpResponse.json({
          status: 'CLAIMED',
          profileExists: true,
          assessments: [],
          screeningEpisode: {
            ...episode,
            status: 'IN_PROGRESS',
            presentationEvaluationId: null,
            phq9AssessmentId: '20000000-0000-4000-8000-000000000001',
          },
        }),
      ),
    )
    render(<AnonymousClaim />)
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/initial-check'))
    expect(hasPendingAnonymousClaim()).toBe(false)
  })

  it('keeps the marker while the profile is missing so the claim runs again after it', async () => {
    savePendingAnonymousClaim()
    bindPendingAnonymousClaim('member@example.com')
    mockServer.use(
      http.post(URL, () =>
        HttpResponse.json({
          status: 'PROFILE_REQUIRED',
          profileExists: false,
          assessments: [],
        }),
      ),
    )
    render(<AnonymousClaim />)
    // Home explains the wait and leads to the profile step of the screening flow.
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard'))
    expect(hasPendingAnonymousClaim()).toBe(true)
  })

  it.each([
    [410, 'ANONYMOUS_SESSION_EXPIRED'],
    [409, 'ANONYMOUS_SESSION_ALREADY_CLAIMED'],
    [409, 'ANONYMOUS_SESSION_EMPTY'],
    [401, 'INVALID_ANONYMOUS_SESSION'],
  ])(
    'says the result could not be saved on %s %s and clears the marker',
    async (status, code) => {
      savePendingAnonymousClaim()
      bindPendingAnonymousClaim('member@example.com')
      mockServer.use(http.post(URL, () => problem(status, code)))
      render(<AnonymousClaim />)
      expect(
        await screen.findByText(/Chưa lưu được kết quả vừa làm/),
      ).toBeVisible()
      expect(
        screen.getByRole('link', { name: 'Làm bài sàng lọc' }),
      ).toHaveAttribute('href', '/initial-check')
      expect(hasPendingAnonymousClaim()).toBe(false)
      expect(replace).not.toHaveBeenCalled()
    },
  )

  it('explains an unfinished screening and clears the marker', async () => {
    savePendingAnonymousClaim()
    bindPendingAnonymousClaim('member@example.com')
    mockServer.use(
      http.post(URL, () => problem(409, 'SCREENING_EPISODE_IN_PROGRESS')),
    )
    render(<AnonymousClaim />)
    expect(
      await screen.findByText(/đang có một bài sàng lọc làm dở/),
    ).toBeVisible()
    expect(hasPendingAnonymousClaim()).toBe(false)
  })

  it('keeps the marker and offers a retry on a temporary failure', async () => {
    savePendingAnonymousClaim()
    bindPendingAnonymousClaim('member@example.com')
    mockServer.use(http.post(URL, () => problem(503, 'CARE_UNAVAILABLE')))
    render(<AnonymousClaim />)
    await userEvent.click(
      await screen.findByRole('button', { name: 'Thử lại' }),
    )
    expect(hasPendingAnonymousClaim()).toBe(true)
  })
})
