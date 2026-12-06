// Ported from mentalbridge/features/appointments/components/SessionStepReminder.test.tsx.
import { fireEvent, render, screen } from '@testing-library/react-native'
import type { AxiosInstance } from 'axios'

import { ApiError } from '@/api/api-error'
import {
  bindCompanionApi,
  resetCompanionStateForTests,
} from '@/mam/companion-state'
import { COMMITMENT_LIMIT_LINE, localToday } from '@/mam/core/companion-copy'
import { setMamAccountId } from '@/mam/mam-account'

import { SessionStepReminder } from './SessionStepReminder'

const post = jest.fn()
beforeEach(() => {
  resetCompanionStateForTests()
  post.mockReset()
  bindCompanionApi({
    get: jest.fn(async () => ({
      data: {
        focus: null,
        chapters: [],
        commitments: [],
        ui: { guide: null, seen: [] },
        revision: 1,
      },
    })),
    post,
  } as unknown as AxiosInstance)
  setMamAccountId('acc-session')
})
afterEach(() => setMamAccountId(null))

describe('SessionStepReminder', () => {
  it('renders nothing without Mầm’s account', async () => {
    setMamAccountId(null)
    await render(<SessionStepReminder />)
    expect(screen.queryByTestId('session-step-reminder')).toBeNull()
  })

  it('makes one lời hẹn for tomorrow from the session and says Mầm will ask', async () => {
    post.mockResolvedValue({
      data: {
        id: '30000000-0000-4000-8000-000000000001',
        kind: 'SPECIALIST_STEP',
        minutes: null,
        dueOn: '2099-01-01',
        status: 'OPEN',
        source: 'SESSION',
        resolvedAt: null,
        createdAt: '2026-11-27T01:00:00Z',
      },
    })
    await render(<SessionStepReminder />)
    await fireEvent.press(screen.getByTestId('session-step-reminder'))
    expect(await screen.findByText('Mai Mầm hỏi lại nhé.')).toBeOnTheScreen()
    expect(post.mock.calls[0]![1]).toMatchObject({
      kind: 'SPECIALIST_STEP',
      minutes: null,
      source: 'SESSION',
    })
    expect(post.mock.calls[0]![1].dueOn > localToday()).toBe(true)
  })

  it('says so when the list is full', async () => {
    post.mockRejectedValue(
      new ApiError({ message: 'full', code: 'COMMITMENT_LIMIT', status: 409 }),
    )
    await render(<SessionStepReminder />)
    await fireEvent.press(screen.getByTestId('session-step-reminder'))
    expect(await screen.findByText(COMMITMENT_LIMIT_LINE)).toBeOnTheScreen()
  })
})
