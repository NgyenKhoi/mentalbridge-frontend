import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { useEffect, useRef } from 'react'
import { AccessibilityInfo, StyleSheet, View } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'

import { resetMamRendererFailure } from './core/mam-failure'
import {
  readGuide,
  resetGuideSyncForTests,
  writeGuideLocal,
} from './core/mam-guide'
import { resetMamWelcomeAttempts } from './core/mam-welcome-attempts'
import { useMamSuppress } from './core/mam-suppression'
import { TourActiveContext } from '@/onboarding/tour-active'

import { resolveMamTarget } from './core/mam-targets'
import { MamCard } from './MamCard'
import { usePublishMamAssist, type MamAssistSpec } from './mam-assist'
import { emitMamScroll } from './mam-scroll'
import { requestMamSummon } from './mam-summon-request'
import { useMamPageTarget, useMamTarget, type CardRef } from './use-mam-target'
import { MamDockHost } from './MamDockHost'
import { emitMamTouch } from './mam-input'
import { resetMamPreferences, setMamHidden } from './mam-preferences'
import { resetMamStore } from './mam-store'
import { resetMamGuideSessionForTests } from './use-mam-guide'
import { resetMamWelcomeSession, welcomePlayed } from './mam-welcome-session'
import { useMamPageAction } from './mam-yield'

// eslint-disable-next-line @typescript-eslint/no-require-imports
const rive = require('@rive-app/react-native')

let mockPath = '/user'
jest.mock('expo-router', () => ({
  usePathname: () => mockPath,
  useGlobalSearchParams: () => ({}),
}))
jest.mock('@/auth/session-context', () => ({
  useSession: () => ({
    status: 'authenticated',
    session: { role: 'USER', subject: 'host-account' },
  }),
}))
jest.mock('@/config/runtime-config-context', () => ({
  useRuntimeConfig: () => ({
    apiBaseUrl: 'http://localhost',
    apiTimeoutMs: 1000,
  }),
}))
// Mầm's own reads are covered by their own tests: here every one fails quietly (she stays silent).
jest.mock('./mam-data', () => ({
  readMamTrajectory: jest.fn(async () => {
    throw new Error('offline')
  }),
  readMamJournalReply: jest.fn(async () => null),
  readMamHomeNextStep: jest.fn(async () => {
    throw new Error('offline')
  }),
}))
jest.mock('./mam-consent', () => ({
  readAiConsent: jest.fn(async () => {
    throw new Error('offline')
  }),
}))
jest.mock('@/api/api-client', () => ({
  createApiClient: () => ({
    get: jest.fn(async () => {
      throw new Error('offline')
    }),
  }),
}))
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
}))

function Hide() {
  useMamSuppress(true, 'hide')
  return null
}

const loaded = { riveFile: {}, isLoading: false, error: null }
beforeEach(() => {
  rive.useRiveFile.mockReturnValue(loaded)
  mockPath = '/user'
  rive.__reset()
  resetMamPreferences()
  resetMamRendererFailure()
  resetMamWelcomeAttempts()
  resetMamWelcomeSession()
  jest.mocked(useReducedMotion).mockReturnValue(false)
})

// The welcome flight is out of these tests' way: the route is one the flight does not own.
const dock = () => screen.getByTestId('mam-dock')

it('docks on a FULL route as a labelled button of at least 44 dp', async () => {
  await render(<MamDockHost />)
  const pet = dock()
  expect(pet).toBeOnTheScreen()
  expect(pet.props.accessibilityState).toMatchObject({ expanded: false })
  const flat = Object.assign({}, ...[pet.props.style].flat(2).filter(Boolean))
  expect(flat.width).toBeGreaterThanOrEqual(44)
  expect(flat.height).toBeGreaterThanOrEqual(44)
  await waitFor(() => expect(rive.__lastView()).not.toBeNull())
})

it('docks on a QUIET route and renders nothing on a HIDDEN one', async () => {
  mockPath = '/journal'
  const view = await render(<MamDockHost />)
  expect(dock()).toBeOnTheScreen()
  mockPath = '/community'
  await view.rerender(<MamDockHost />)
  expect(screen.queryByRole('button', { name: /^Mầm/ })).toBeNull()
  mockPath = '/appointments/a1/chat'
  await view.rerender(<MamDockHost />)
  expect(screen.queryByTestId('mam-dock')).toBeNull()
  mockPath = '/never-listed'
  await view.rerender(<MamDockHost />)
  expect(screen.queryByTestId('mam-dock')).toBeNull()
})

it('is away while a safety-positive screen asks for it', async () => {
  await render(
    <>
      <Hide />
      <MamDockHost />
    </>,
  )
  expect(screen.queryByTestId('mam-dock')).toBeNull()
  expect(screen.queryByTestId('mam-handle')).toBeNull()
})

it('opens the "Hỏi Mầm" sheet on a screen-reader activation', async () => {
  await render(<MamDockHost />)
  await fireEvent(dock(), 'accessibilityAction', {
    nativeEvent: { actionName: 'activate' },
  })
  expect(await screen.findByText('Hỏi Mầm')).toBeOnTheScreen()
  expect(dock().props.accessibilityState).toMatchObject({ expanded: true })
})

it('opens the menu as a popover: the dock stays tappable, an outside touch closes it', async () => {
  await render(<MamDockHost />)
  await fireEvent(dock(), 'accessibilityAction', {
    nativeEvent: { actionName: 'activate' },
  })
  expect(await screen.findByTestId('mam-menu')).toBeOnTheScreen()
  // Her gesture handlers are still on the dock (not behind a modal), and a second activation closes the menu.
  expect(dock()).toBeOnTheScreen()
  expect(dock().props.onResponderRelease).toEqual(expect.any(Function))
  await fireEvent.press(screen.getByTestId('mam-menu-backdrop'))
  await waitFor(() => expect(screen.queryByTestId('mam-menu')).toBeNull())
  await fireEvent(dock(), 'accessibilityAction', {
    nativeEvent: { actionName: 'activate' },
  })
  expect(await screen.findByTestId('mam-menu')).toBeOnTheScreen()
  await fireEvent(dock(), 'accessibilityAction', {
    nativeEvent: { actionName: 'activate' },
  })
  await waitFor(() => expect(screen.queryByTestId('mam-menu')).toBeNull())
})

it('keeps a hide handle that brings her back', async () => {
  await render(<MamDockHost />)
  await act(async () => setMamHidden(true))
  const handle = await screen.findByRole('button', { name: 'Hiện Mầm' })
  expect(screen.queryByTestId('mam-dock')).toBeNull()
  await fireEvent.press(handle)
  expect(await screen.findByTestId('mam-dock')).toBeOnTheScreen()
})

it('honours reduced motion: the rig is told and the choice stays', async () => {
  jest.mocked(useReducedMotion).mockReturnValue(true)
  await render(<MamDockHost />)
  await waitFor(() =>
    expect(rive.__properties.reducedMotion?.set).toHaveBeenCalledWith(true),
  )
})

it('follows the system reduce-motion setting live', async () => {
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValueOnce(true)
  await render(<MamDockHost />)
  await waitFor(() =>
    expect(rive.__properties.reducedMotion?.set).toHaveBeenCalledWith(true),
  )
})

it('falls back to the pose and the dizzy notice when the renderer fails', async () => {
  rive.useRiveFile.mockReturnValue({
    riveFile: null,
    isLoading: false,
    error: new Error('broken'),
  })
  await render(<MamDockHost />)
  const pet = await screen.findByRole('button', { name: 'Mầm đang gặp sự cố' })
  await fireEvent(pet, 'accessibilityAction', {
    nativeEvent: { actionName: 'activate' },
  })
  expect(await screen.findByText(/Mình đang bị choáng/)).toBeOnTheScreen()
  // The dizzy message offers to hide her, and never opens the sheet.
  expect(screen.getByRole('button', { name: 'Ẩn Mầm' })).toBeOnTheScreen()
  expect(screen.queryByText('Hỏi Mầm')).toBeNull()
})

// A page control the size of the screen: wherever she docks, she is over it.
function ScreenSizedAction() {
  const boxRef = useRef<View>(null)
  useMamPageAction(boxRef)
  useEffect(() => {
    const node = boxRef.current
    if (node)
      node.measureInWindow = (cb: (...n: number[]) => void) =>
        cb(0, 0, 750, 1334)
  }, [])
  return <View ref={boxRef} />
}

describe('yield to the page', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  // The reanimated stub computes animated styles at render, so read after a fresh render.
  const peekX = () =>
    StyleSheet.flatten(screen.getByTestId('mam-peek').props.style)
      .transform?.[0]?.translateX ?? 0

  it('peeks from the edge over a page control, still tappable, then slides back', async () => {
    const Probe = ({ over }: Readonly<{ over: boolean }>) => (
      <>
        {over ? <ScreenSizedAction /> : null}
        <MamDockHost />
      </>
    )
    const view = await render(<Probe over />)
    // At rest only: the control must sit still across two looks before she peeks.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(40)
    })
    await view.rerender(<Probe over />)
    expect(peekX()).toBe(0)
    await act(async () => {
      await jest.advanceTimersByTimeAsync(600)
    })
    await view.rerender(<Probe over />)
    // Mobile adaptation: she slides mostly off-screen instead of fading out.
    expect(screen.getByTestId('mam-yield').props.pointerEvents).toBe('box-none')
    expect(peekX()).toBeLessThan(0)
    await view.rerender(<Probe over={false} />)
    await act(async () => {
      await jest.advanceTimersByTimeAsync(400)
    })
    await view.rerender(<Probe over={false} />)
    expect(peekX()).toBe(0)
  })

  it('looks on events only: not on a beat, not while a finger moves, once after it settles', async () => {
    const measure = jest.fn((cb: (...n: number[]) => void) =>
      cb(0, 0, 750, 1334),
    )
    function Counted() {
      const boxRef = useRef<View>(null)
      useMamPageAction(boxRef)
      useEffect(() => {
        if (boxRef.current) boxRef.current.measureInWindow = measure
      }, [])
      return <View ref={boxRef} />
    }
    await render(
      <>
        <Counted />
        <MamDockHost />
      </>,
    )
    const advance = (ms: number) =>
      act(async () => {
        await jest.advanceTimersByTimeAsync(ms)
      })
    // The welcome and first looks settle (state changes are events too); after that nothing may look on its own.
    await advance(12_000)
    const idle = measure.mock.calls.length
    await advance(10_000)
    expect(measure.mock.calls.length).toBe(idle)
    emitMamTouch({ x: 5, y: 5, start: true })
    for (let i = 0; i < 20; i++) {
      await advance(5)
      emitMamTouch({ x: 5, y: 5 + i, start: false })
    }
    expect(measure.mock.calls.length).toBe(idle)
    await advance(400)
    expect(measure.mock.calls.length).toBeGreaterThan(idle)
  })

  it('does not yield while her menu is open (she is asked for)', async () => {
    const tree = () => (
      <>
        <ScreenSizedAction />
        <MamDockHost />
      </>
    )
    const view = await render(tree())
    await fireEvent(dock(), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    })
    await act(async () => {
      await jest.advanceTimersByTimeAsync(400)
    })
    await view.rerender(tree())
    expect(screen.getByTestId('mam-yield').props.pointerEvents).toBe('box-none')
    expect(peekX()).toBe(0)
  })
})

describe('life', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())
  const advance = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms)
    })

  it('plays the welcome once per account and session on a FULL route', async () => {
    await render(<MamDockHost />)
    expect(welcomePlayed('host-account')).toBe(false)
    await advance(1500)
    expect(welcomePlayed('host-account')).toBe(true)
  })

  it('waits for the tour, then flies', async () => {
    let tour = true
    const Probe = () => (
      <TourActiveContext.Provider value={tour}>
        <MamDockHost />
      </TourActiveContext.Provider>
    )
    const view = await render(<Probe />)
    await advance(6000)
    expect(welcomePlayed('host-account')).toBe(false)
    tour = false
    await view.rerender(<Probe />)
    await advance(1500)
    expect(welcomePlayed('host-account')).toBe(true)
  })

  it('plays no welcome on a QUIET route', async () => {
    mockPath = '/journal'
    await render(<MamDockHost />)
    await advance(6000)
    expect(welcomePlayed('host-account')).toBe(false)
  })

  it('falls asleep after 60 s without touch and wakes on a tap', async () => {
    mockPath = '/journal'
    await render(<MamDockHost />)
    await advance(1000)
    emitMamTouch({ x: 5, y: 5, start: true })
    await advance(59_000)
    expect(dock().props.accessibilityLabel).toBe('Mầm')
    await advance(8000)
    expect(dock().props.accessibilityLabel).toBe(
      'Mầm đang ngủ, bấm để đánh thức',
    )
    await fireEvent(dock(), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    })
    await advance(3000)
    expect(dock().props.accessibilityLabel).toBe('Mầm')
  })

  it('stays awake while the sheet is open', async () => {
    mockPath = '/journal'
    await render(<MamDockHost />)
    await advance(1000)
    await fireEvent(dock(), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    })
    await advance(90_000)
    expect(dock().props.accessibilityLabel).toBe('Mầm')
  })
})

it('plays the guide bubble on the dock, and its close button is a decline', async () => {
  resetMamStore()
  resetGuideSyncForTests()
  resetMamGuideSessionForTests()
  writeGuideLocal('host-account', {
    version: 1,
    startedAt: '2026-11-26T08:00:00.000Z',
    done: {},
    declined: {},
    pending: { after: 'result', next: 'journal' },
    unwindKind: null,
    plan: null,
    graduatedAt: null,
  })
  mockPath = '/journal'
  await render(<MamDockHost />)
  expect(
    await screen.findByText(/Mầm đọc kết quả của bạn rồi nè\./),
  ).toBeOnTheScreen()
  await fireEvent.press(screen.getByLabelText('Đóng, để sau'))
  await waitFor(() =>
    expect(screen.queryByText(/Mầm đọc kết quả của bạn rồi nè\./)).toBeNull(),
  )
  expect(readGuide('host-account')?.pending).toBeNull()
})

it('explains a held card at the dock, and stays quiet when Mầm is hidden', async () => {
  const view = await render(
    <>
      <MamCard target={{ kind: 'home.appointment' }} testID="card">
        <View />
      </MamCard>
      <MamDockHost />
    </>,
  )
  await fireEvent(screen.getByTestId('card'), 'longPress')
  expect(
    await screen.findByText(/Thẻ này hiện buổi hẹn gần nhất/),
  ).toBeOnTheScreen()
  await fireEvent.press(screen.getByTestId('mam-summon-close'))
  await waitFor(() => expect(screen.queryByTestId('mam-summon')).toBeNull())

  setMamHidden(true)
  await view.rerender(
    <>
      <MamCard target={{ kind: 'home.appointment' }} testID="card">
        <View />
      </MamCard>
      <MamDockHost />
    </>,
  )
  await fireEvent(screen.getByTestId('card'), 'longPress')
  expect(screen.queryByTestId('mam-summon')).toBeNull()
})

// A registered card whose window rectangle the test sets (the test renderer has no layout).
let cardAt: [number, number, number, number] = [20, 500, 700, 200]
let heldCard: CardRef | null = null
function MeasuredCard() {
  const ref = useMamTarget({ kind: 'home.appointment' })
  useEffect(() => {
    heldCard = ref
    const node = ref.current
    if (node)
      node.measureInWindow = (cb: (...n: number[]) => void) => cb(...cardAt)
  }, [ref])
  return <View ref={ref} testID="card" />
}
function PageTarget() {
  useMamPageTarget({ kind: 'dashboard.page' })
  return null
}
const holdCard = () =>
  act(async () =>
    requestMamSummon({
      target: resolveMamTarget({ kind: 'home.appointment' })!,
      ref: heldCard!,
      intent: 'EXPLAIN',
    }),
  )

describe('climb to a card (MB-814/819)', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    cardAt = [20, 500, 700, 200]
    // A QUIET route: the welcome flight stays out of the way.
    mockPath = '/journal'
  })
  afterEach(() => jest.useRealTimers())
  const advance = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms)
    })
  const host = () =>
    render(
      <>
        <MeasuredCard />
        <MamDockHost />
      </>,
    )

  it('climbs to a held card, perches with the answer beside her, and rides out with a scroll', async () => {
    await host()
    await advance(300)
    await holdCard()
    // On her way: the answer waits for the perch.
    expect(screen.queryByTestId('mam-summon')).toBeNull()
    await advance(2500)
    expect(
      screen.getByTestId('mam-paws', { includeHiddenElements: true }),
    ).toBeOnTheScreen()
    expect(screen.getByText(/Thẻ này hiện buổi hẹn gần nhất/)).toBeOnTheScreen()
    // The bubble sits beside her on the card, not above the dock.
    const bubble = screen.getByTestId('mam-summon')
    const flat = Object.assign(
      {},
      ...[bubble.props.style].flat(2).filter(Boolean),
    )
    expect(flat.top).toEqual(expect.any(Number))
    // The screen scrolls the card away under the header: she goes home and the answer closes.
    cardAt = [20, -400, 700, 200]
    await act(async () => emitMamScroll())
    await advance(1500)
    expect(screen.queryByTestId('mam-summon')).toBeNull()
    // The way home (retreat, hop back up) starts once the closed answer has rendered.
    await advance(1500)
    expect(
      screen.queryByTestId('mam-paws', { includeHiddenElements: true }),
    ).toBeNull()
  })

  it('goes home after "Cảm ơn Mầm"', async () => {
    await host()
    await advance(300)
    await holdCard()
    await advance(2500)
    await fireEvent.press(screen.getByRole('button', { name: 'Cảm ơn Mầm' }))
    await advance(2000)
    expect(screen.queryByTestId('mam-summon')).toBeNull()
    expect(
      screen.queryByTestId('mam-paws', { includeHiddenElements: true }),
    ).toBeNull()
  })

  it('keeps the answer at the dock when the card has no room on the screen', async () => {
    cardAt = [20, 10, 700, 200]
    await host()
    await advance(300)
    await holdCard()
    await advance(2500)
    expect(screen.getByTestId('mam-summon')).toBeOnTheScreen()
    expect(
      screen.queryByTestId('mam-paws', { includeHiddenElements: true }),
    ).toBeNull()
  })

  it('is placed on the card at once under reduced motion', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true)
    await host()
    await advance(300)
    await holdCard()
    await advance(50)
    expect(
      screen.getByTestId('mam-paws', { includeHiddenElements: true }),
    ).toBeOnTheScreen()
    expect(screen.getByTestId('mam-summon')).toBeOnTheScreen()
  })

  it('asks about the page from her menu', async () => {
    await render(
      <>
        <PageTarget />
        <MamDockHost />
      </>,
    )
    await advance(300)
    await fireEvent(dock(), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    })
    await fireEvent.press(screen.getByTestId('mam-ask-page'))
    await advance(50)
    expect(screen.getByText('Bạn muốn Mầm giúp gì?')).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Mầm giải thích' }),
    )
    await advance(50)
    expect(screen.getByText(/Đây là trang chính của bạn/)).toBeOnTheScreen()
  })
})

const later = jest.fn()
const offer: MamAssistSpec = {
  key: 'test-offer',
  text: 'Mầm gợi ý một việc nhỏ nè.',
  body: {
    kind: 'note',
    status: 'Một gợi ý',
    tone: 'plain',
    buttons: [{ label: 'Để sau', tone: 'later', onClick: later }],
  },
  onLater: later,
}
function Offer() {
  usePublishMamAssist(offer)
  return null
}

it('shows a page offer (Mầm assist) in her bubble, and its close button silences it', async () => {
  mockPath = '/journal'
  await render(
    <>
      <Offer />
      <MamDockHost />
    </>,
  )
  expect(
    await screen.findByText('Mầm gợi ý một việc nhỏ nè.'),
  ).toBeOnTheScreen()
  expect(screen.getByTestId('mam-assist')).toBeOnTheScreen()
  await fireEvent.press(screen.getByLabelText('Đóng, để sau'))
  expect(later).toHaveBeenCalled()
})
