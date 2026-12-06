// Ported from mentalbridge/features/mam/use-mam-guide.test.tsx; keep in sync.
import { act, renderHook, waitFor } from '@testing-library/react-native'
import type { AxiosInstance } from 'axios'

import {
  bindCompanionApi,
  resetCompanionStateForTests,
} from './companion-state'
import { mamEventBus } from './core/mam-events'
import {
  dispatchMamGuide,
  readGuide,
  resetGuideSyncForTests,
  writeGuideLocal,
  type MamGuideState,
} from './core/mam-guide'
import { setMamAccountId } from './mam-account'
import { resetMamStore } from './mam-store'
import { resetMamGuideSessionForTests, useMamGuide } from './use-mam-guide'

const ACCOUNT = 'acc-1'
const guide = (patch: Partial<MamGuideState>): MamGuideState => ({
  version: 1,
  startedAt: '2026-11-26T08:00:00.000Z',
  done: {},
  declined: {},
  pending: null,
  unwindKind: null,
  plan: null,
  graduatedAt: null,
  ...patch,
})
const seed = (pending: MamGuideState['pending'], account = ACCOUNT) =>
  writeGuideLocal(account, guide({ pending }))

const server = (raw: string | null) => ({
  focus: null,
  chapters: [],
  commitments: [],
  ui: { guide: raw, seen: [] },
  revision: 1,
})
let remote: string | null = null
const patches: { guide?: string }[] = []
let patchFails = false
beforeEach(() => {
  resetMamStore()
  resetCompanionStateForTests()
  resetGuideSyncForTests()
  resetMamGuideSessionForTests()
  remote = null
  patches.length = 0
  patchFails = false
  bindCompanionApi({
    get: jest.fn(async () => ({ data: server(remote) })),
    patch: jest.fn(async (_url: string, body: { guide?: string }) => {
      patches.push(body)
      if (patchFails) throw new Error('offline')
      return { data: server(null) }
    }),
    post: jest.fn(),
  } as unknown as AxiosInstance)
})
afterEach(() => {
  setMamAccountId(null)
})

const mount = async (account: string | null = ACCOUNT, allowed = true) => {
  const hook = await renderHook(
    (p: { allowed: boolean }) => useMamGuide(account, p.allowed),
    { initialProps: { allowed } },
  )
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5))
  })
  return hook
}

describe('useMamGuide', () => {
  it('plays a stored pending sequence once Mầm is free, and holds it while she is not', async () => {
    seed({ after: 'result', next: 'journal' })
    const { result, rerender } = await mount(ACCOUNT, false)
    expect(result.current.bubble).toBeNull()
    await rerender({ allowed: true })
    expect(result.current.bubble).toMatchObject({
      kind: 'story',
      text: expect.stringContaining('Mầm đọc kết quả của bạn rồi nè.'),
      motion: { loop: 'gentle', shot: 'nod' },
    })
    expect(result.current.progress).toEqual({ at: 0, total: 4 })
    expect(result.current.motion).toEqual({ loop: 'gentle', shot: 'nod' })
    await act(async () => result.current.next())
    expect(result.current.bubble?.kind).toBe('story')
    expect(result.current.key).toBe('result:1')
  })

  it('#20: the AI consent bubble holds the gentle look with no one-shot while the user reads', async () => {
    seed({ after: 'journal', next: 'chat' })
    const { result } = await mount()
    expect(result.current.bubble?.kind).toBe('consent')
    expect(result.current.motion).toEqual({ loop: 'gentle' })
  })

  it('resumes at the stored bubble after a reload', async () => {
    seed({ after: 'result', next: 'journal' })
    const first = await mount()
    await act(async () => first.result.current.next())
    await first.unmount()
    const second = await mount()
    expect(second.result.current.step).toBe(1)
  })

  it('a decline closes the sequence and is offered again next session', async () => {
    seed({ after: 'result', next: 'journal' })
    const { result } = await mount()
    await act(async () => result.current.close())
    expect(result.current.bubble).toBeNull()
    expect(readGuide(ACCOUNT)?.declined.journal).toBeDefined()
    // The next app run offers the declined step once more, softly.
    resetMamGuideSessionForTests()
    const again = await mount()
    expect(again.result.current.bubble).toMatchObject({ kind: 'story' })
  })

  it('counts a verified resource completion as the guide practice step', async () => {
    setMamAccountId(ACCOUNT)
    writeGuideLocal(
      ACCOUNT,
      guide({
        done: { journal: 'a', chat: 'b' },
        plan: 'FREE',
      }),
    )
    const { result } = await mount()
    await act(async () =>
      mamEventBus.emit({
        type: 'resource-done',
        accountId: ACCOUNT,
        localDate: '2026-11-26',
      }),
    )
    expect(result.current.status).toBe('pending')
    expect(readGuide(ACCOUNT)?.done.unwind).toBeDefined()
  })

  it('ignores guide events when no account is signed in and none is given', async () => {
    dispatchMamGuide({ type: 'journal-created' })
    expect(readGuide(ACCOUNT)).toBeNull()
  })
})

describe('useMamGuide with the server copy', () => {
  it('lets the server guide win on load and refreshes the local cache', async () => {
    const account = 'acc-server-wins'
    writeGuideLocal(
      account,
      guide({ done: { journal: '2026-11-26T08:30:00.000Z' } }),
    )
    const newer = guide({
      done: { journal: '2026-11-26T09:00:00.000Z' },
      pending: { after: 'result', next: 'journal' },
    })
    remote = JSON.stringify(newer)
    const { result } = await mount(account)
    await waitFor(() => expect(result.current.status).toBe('pending'))
    expect(result.current.bubble).toMatchObject({ kind: 'story' })
    expect(readGuide(account)).toEqual(newer)
  })

  it('keeps a local guide that is further along and moves it up (a lost PATCH must not undo progress)', async () => {
    const account = 'acc-local-ahead'
    const mine = guide({
      done: { journal: '2026-11-26T09:00:00.000Z' },
      pending: { after: 'journal', next: 'chat' },
    })
    writeGuideLocal(account, mine)
    remote = JSON.stringify(guide({ done: {} }))
    await mount(account)
    await waitFor(() => expect(patches).toHaveLength(1))
    expect(JSON.parse(patches[0]!.guide!)).toEqual(mine)
    expect(readGuide(account)).toEqual(mine)
  })

  it('ignores a server guide of another version and keeps the local one', async () => {
    const account = 'acc-bad-version'
    const mine = guide({ pending: { after: 'result', next: 'journal' } })
    writeGuideLocal(account, mine)
    remote = JSON.stringify({ ...mine, version: 2 })
    const { result } = await mount(account)
    await waitFor(() => expect(result.current.status).toBe('pending'))
    expect(readGuide(account)).toEqual(mine)
  })

  it('writes an answer to the server after the debounce, and keeps it locally when that fails', async () => {
    const account = 'acc-write'
    seed({ after: 'result', next: 'journal' }, account)
    patchFails = true
    const { result } = await mount(account)
    await waitFor(() => expect(result.current.status).toBe('pending'))
    await waitFor(() => expect(patches.length).toBeGreaterThan(0))
    patches.length = 0
    const answeredAt = Date.now()
    await act(async () => result.current.close())
    expect(patches).toHaveLength(0)
    await waitFor(() => expect(patches).toHaveLength(1), { timeout: 2000 })
    expect(Date.now() - answeredAt).toBeGreaterThanOrEqual(350)
    expect(JSON.parse(patches[0]!.guide!).declined.journal).toBeDefined()
    expect(readGuide(account)?.declined.journal).toBeDefined()
  })

  it('without a signed-in dock, a result event reads the server first and leaves a finished guide alone', async () => {
    const account = 'acc-no-slot'
    const finished = guide({ graduatedAt: '2026-11-26T09:00:00.000Z' })
    remote = JSON.stringify(finished)
    dispatchMamGuide({ type: 'result', tier: 'SELF_GUIDED_SUPPORT' }, account)
    await waitFor(() =>
      expect(readGuide(account)?.graduatedAt).toBe(finished.graduatedAt),
    )
    expect(readGuide(account)?.pending).toBeNull()
  })
})
