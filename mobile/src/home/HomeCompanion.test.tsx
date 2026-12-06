// Ported from mentalbridge/features/mam/MamFocusPicker.test.tsx, CommitmentPicker.test.tsx and the Home cards' tests.
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import type { AxiosInstance } from 'axios'

import {
  bindCompanionApi,
  resetCompanionStateForTests,
} from '@/mam/companion-state'
import { COMMITMENT_PHRASE, localToday } from '@/mam/core/companion-copy'
import { mamEventBus } from '@/mam/core/mam-events'
import { setMamAccountId } from '@/mam/mam-account'

import { HomeCommitment } from './HomeCommitment'
import { HomeFocus } from './HomeFocus'

const ACCOUNT = 'acc-home'
const COMMITMENT_ID = '30000000-0000-4000-8000-000000000001'
const base = {
  focus: null,
  chapters: [],
  commitments: [],
  ui: { guide: null, seen: [] },
  revision: 1,
}
const commitment = (patch: Record<string, unknown> = {}) => ({
  id: COMMITMENT_ID,
  kind: 'MOVE',
  minutes: 5,
  dueOn: localToday(),
  status: 'OPEN',
  source: 'CHAT',
  resolvedAt: null,
  createdAt: '2026-11-27T01:00:00Z',
  ...patch,
})

let serverState: Record<string, unknown> = base
const patch = jest.fn()
const post = jest.fn()
const patchCommitment = jest.fn()
beforeEach(() => {
  resetCompanionStateForTests()
  serverState = base
  patch.mockReset()
  post.mockReset()
  patchCommitment.mockReset()
  bindCompanionApi({
    get: jest.fn(async () => ({ data: serverState })),
    patch: jest.fn(async (url: string, body: unknown) =>
      url.includes('/commitments/')
        ? patchCommitment(url, body)
        : patch(url, body),
    ),
    post,
  } as unknown as AxiosInstance)
})
afterEach(() => setMamAccountId(null))

describe('HomeFocus', () => {
  it('shows nothing before a screening and no goal', async () => {
    await render(<HomeFocus accountId={ACCOUNT} hasScreening={false} />)
    await act(async () => undefined)
    expect(screen.queryByTestId('home-focus')).toBeNull()
  })

  it("offers the picker after a screening, saves the goal, and then shows Mầm's line", async () => {
    patch.mockResolvedValue({
      data: {
        ...base,
        focus: { goal: 'SLEEP', chosenOn: localToday() },
        revision: 2,
      },
    })
    await render(<HomeFocus accountId={ACCOUNT} hasScreening />)
    await fireEvent.press(await screen.findByTestId('home-focus-toggle'))
    expect(screen.getAllByRole('radio')).toHaveLength(7)
    expect(screen.getByTestId('mam-focus-save')).toBeDisabled()
    await fireEvent.press(screen.getAllByRole('radio')[0]!)
    await fireEvent.press(screen.getByTestId('mam-focus-save'))
    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          focus: { goal: expect.any(String), chosenOn: localToday() },
        }),
      ),
    )
    await waitFor(() =>
      expect(screen.queryByTestId('mam-focus-save')).toBeNull(),
    )
  })

  it('says so and keeps the choice when saving fails', async () => {
    patch.mockRejectedValue(new Error('offline'))
    await render(<HomeFocus accountId={ACCOUNT} hasScreening />)
    await fireEvent.press(await screen.findByTestId('home-focus-toggle'))
    await fireEvent.press(screen.getAllByRole('radio')[0]!)
    await fireEvent.press(screen.getByTestId('mam-focus-save'))
    expect(
      await screen.findByText('Chưa lưu được lựa chọn. Bạn thử lại nhé.'),
    ).toBeOnTheScreen()
    expect(screen.getByTestId('mam-focus-save')).toBeEnabled()
  })
})

describe('HomeCommitment', () => {
  it('stays away when nothing is due', async () => {
    await render(<HomeCommitment accountId={ACCOUNT} />)
    await act(async () => undefined)
    expect(screen.queryByTestId('home-commitment')).toBeNull()
  })

  it('asks about a due lời hẹn and tells Mầm when it is done', async () => {
    setMamAccountId(ACCOUNT)
    const heard: unknown[] = []
    const stop = mamEventBus.subscribe((event) => heard.push(event))
    serverState = { ...base, commitments: [commitment()] }
    patchCommitment.mockResolvedValue({
      data: commitment({ status: 'DONE' }),
    })
    await render(<HomeCommitment accountId={ACCOUNT} />)
    expect(
      await screen.findByText(
        new RegExp(`Hôm nay bạn hẹn Mầm: ${COMMITMENT_PHRASE.MOVE}`),
      ),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByTestId('home-commitment-done'))
    expect(
      await screen.findByText('Giỏi lắm nè, Mầm ghi lại rồi.'),
    ).toBeOnTheScreen()
    expect(heard).toMatchObject([{ type: 'commitment-done' }])
    stop()
  })

  it('"Chưa" offers one rebooking for tomorrow, and a full list says so', async () => {
    serverState = { ...base, commitments: [commitment()] }
    patchCommitment.mockResolvedValue({
      data: commitment({ status: 'NOT_YET' }),
    })
    post.mockRejectedValue({
      isAxiosError: true,
      response: { data: { code: 'COMMITMENT_LIMIT' } },
    })
    await render(<HomeCommitment accountId={ACCOUNT} />)
    await fireEvent.press(await screen.findByTestId('home-commitment-not-yet'))
    await fireEvent.press(await screen.findByTestId('home-commitment-rebook'))
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1))
    expect(post.mock.calls[0]![1]).toMatchObject({
      kind: 'MOVE',
      minutes: 5,
      source: 'HOME',
    })
    expect(await screen.findByRole('alert')).toBeOnTheScreen()
  })
})
