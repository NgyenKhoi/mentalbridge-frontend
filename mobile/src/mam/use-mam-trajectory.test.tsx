// Ported (the delivery rules) from mentalbridge/features/mam/use-mam-trajectory.test.tsx; keep in sync.
import { act, renderHook, waitFor } from '@testing-library/react-native'

import type { JournalReply } from './core/companion-contract'
import { dispatchMamEvent } from './core/mam-events'
import { MAM_JOURNAL_SAFETY } from './core/mam-lines'
import { mamToday } from './core/mam-time'
import type { MamTrajectoryView } from './core/mam-trajectory-source'
import { setMamAccountId } from './mam-account'
import { resetMamStore } from './mam-store'
import { useMamTrajectory, type MamReads } from './use-mam-trajectory'

const ACCOUNT = 'acc-traj'
const JOURNAL_ID = '11111111-1111-4111-8111-111111111111'

const view = (days: [string, number | null][]): MamTrajectoryView => ({
  asOfLocalDate: mamToday(),
  days: days.map(([localDate, emotionLevel]) => ({ localDate, emotionLevel })),
  narrative: 'NONE' as MamTrajectoryView['narrative'],
  band: { readable: true, moderatePlus: false, transition: null },
  partial: false,
})

const reads = (patch: Partial<MamReads> = {}): MamReads => ({
  trajectory: jest.fn(async () => {
    throw new Error('offline')
  }),
  journalReply: jest.fn(async () => null),
  aiConsent: jest.fn(async () => ({ l1: false, l2: false })),
  homeNextStep: jest.fn(async () => {
    throw new Error('offline')
  }),
  ...patch,
})

type Props = Parameters<typeof useMamTrajectory>[0]
const setup = (patch: Partial<Props> = {}) =>
  renderHook((props: Props) => useMamTrajectory(props), {
    initialProps: {
      reads: reads(),
      accountId: ACCOUNT,
      mode: 'quiet',
      hard: false,
      ready: true,
      ...patch,
    } as Props,
  })

beforeEach(() => {
  resetMamStore()
  setMamAccountId(ACCOUNT)
})
afterEach(() => setMamAccountId(null))

describe('a verified event', () => {
  it('answers a check-in at once with the emotion line, past the caps (the series could not be read)', async () => {
    const hook = await setup()
    await act(async () =>
      dispatchMamEvent({
        type: 'checkin-saved',
        emotion: 'LOW',
        intensity: 3,
        localDate: mamToday(),
      }),
    )
    await waitFor(() => expect(hook.result.current.reaction).not.toBeNull())
    expect(hook.result.current.reaction).toMatchObject({
      intent: 'COMFORT',
      direct: true,
    })
    expect(hook.result.current.reaction?.text.length).toBeGreaterThan(10)
  })

  it('waits while she is busy and speaks when she is ready, and drops it when she is muted or hidden', async () => {
    const hook = await setup({ ready: false })
    await act(async () =>
      dispatchMamEvent({
        type: 'checkin-saved',
        emotion: 'GOOD',
        intensity: 2,
        localDate: mamToday(),
      }),
    )
    await act(async () => undefined)
    expect(hook.result.current.reaction).toBeNull()
    await hook.rerender({ ...baseProps(), ready: true })
    await waitFor(() => expect(hook.result.current.reaction).not.toBeNull())

    const muted = await setup({ hard: true })
    await act(async () =>
      dispatchMamEvent({
        type: 'checkin-saved',
        emotion: 'LOW',
        intensity: 4,
        localDate: mamToday(),
      }),
    )
    await act(async () => undefined)
    expect(muted.result.current.reaction).toBeNull()
  })

  it('ignores another account and speaks to a journal save with the template line', async () => {
    const hook = await setup()
    await act(async () => {
      setMamAccountId('someone-else')
      dispatchMamEvent({ type: 'journal-saved', mood: 'LOW' })
      setMamAccountId(ACCOUNT)
    })
    await act(async () => undefined)
    expect(hook.result.current.reaction).toBeNull()
    await act(async () =>
      dispatchMamEvent({ type: 'journal-saved', mood: 'LOW' }),
    )
    await waitFor(() =>
      expect(hook.result.current.reaction).toMatchObject({ intent: 'COMFORT' }),
    )
  })

  it('speaks the model reply to a hard entry when the user allowed it, with the chat and voice links', async () => {
    const reply: JournalReply = {
      delivery: 'GENERATED',
      text: 'Mình nghe bạn.',
    }
    const journalReply = jest.fn(async () => reply)
    const hook = await setup({
      reads: reads({
        journalReply,
        aiConsent: jest.fn(async () => ({ l1: true, l2: true })),
      }),
    })
    await act(async () =>
      dispatchMamEvent({
        type: 'journal-saved',
        mood: 'VERY_LOW',
        journalId: JOURNAL_ID,
      }),
    )
    await waitFor(() =>
      expect(hook.result.current.reaction?.text).toBe('Mình nghe bạn.'),
    )
    expect(journalReply).toHaveBeenCalledWith(JOURNAL_ID)
    expect(hook.result.current.reaction?.actions).toHaveLength(2)
    expect(hook.result.current.reaction?.close).toBeDefined()
  })

  it('shows the crisis help, not comfort, when the backend flags a safety cue', async () => {
    const reply: JournalReply = { delivery: 'TEMPLATE', reason: 'SAFETY' }
    const hook = await setup({
      reads: reads({
        journalReply: jest.fn(async () => reply),
        aiConsent: jest.fn(async () => ({ l1: true, l2: true })),
      }),
    })
    await act(async () =>
      dispatchMamEvent({
        type: 'journal-saved',
        mood: 'VERY_LOW',
        journalId: JOURNAL_ID,
      }),
    )
    await waitFor(() =>
      expect(hook.result.current.reaction?.text).toBe(MAM_JOURNAL_SAFETY),
    )
    expect(hook.result.current.reaction?.actions?.[0]?.href).toBe(
      '/safety-directory',
    )
  })

  it('without the L2 consent the model is never asked and the template speaks', async () => {
    const journalReply = jest.fn(async () => null)
    const hook = await setup({ reads: reads({ journalReply }) })
    await act(async () =>
      dispatchMamEvent({
        type: 'journal-saved',
        mood: 'LOW',
        journalId: JOURNAL_ID,
      }),
    )
    await waitFor(() => expect(hook.result.current.reaction).not.toBeNull())
    expect(journalReply).not.toHaveBeenCalled()
  })
})

describe('the daily read', () => {
  const baseDays = (): [string, number | null][] => {
    const today = new Date(`${mamToday()}T00:00:00Z`)
    return [3, 2, 1].map((back) => [
      new Date(today.getTime() - back * 86_400_000).toISOString().slice(0, 10),
      2,
    ])
  }

  it('reads the series once on the first FULL visit of the day, and not on a QUIET route', async () => {
    const trajectory = jest.fn(async () => view(baseDays()))
    const quiet = await setup({ reads: reads({ trajectory }) })
    await act(async () => undefined)
    expect(trajectory).not.toHaveBeenCalled()
    await quiet.unmount()

    const hook = await setup({ reads: reads({ trajectory }), mode: 'full' })
    await waitFor(() => expect(trajectory).toHaveBeenCalledTimes(1))
    await hook.rerender({
      ...baseProps(),
      reads: reads({ trajectory }),
      mode: 'full',
    })
    await act(async () => undefined)
    expect(trajectory).toHaveBeenCalledTimes(1)
  })

  it('stays silent and reads nothing while hidden', async () => {
    const trajectory = jest.fn(async () => view(baseDays()))
    await setup({ reads: reads({ trajectory }), mode: 'full', hard: true })
    await act(async () => undefined)
    expect(trajectory).not.toHaveBeenCalled()
  })
})

function baseProps(): Props {
  return {
    reads: reads(),
    accountId: ACCOUNT,
    mode: 'quiet',
    hard: false,
    ready: true,
  }
}
