import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { MamDock } from '../MamDock'
import { MamDockSlot } from '../MamDockSlot'
import { resetMamDailyMemory } from '../mam-daily'
import { resetMamRendererFailure } from '../mam-failure'
import { dispatchMamMoment } from '../mam-moments'
import { setMamHidden } from '../mam-preferences'
import { useMamSuppress } from '../mam-suppression'
import { resetMamWelcomeAttempts } from '../mam-welcome-attempts'
import { loadMamDockHost } from '../testing/load-mam-dock-host'
import { resetMamAssistForTests, usePublishMamAssist } from './mam-assist'
import type { MamAssistSpec } from './mam-assist'

// Mầm assist at the host: the offer a page publishes is shown in the guide's ask bubble, after the moments, and
// under the same gates (hidden, safety, suppression).

const navigation = vi.hoisted(() => ({ pathname: '/specialists' }))
vi.mock('next/navigation', () => ({ usePathname: () => navigation.pathname }))
vi.mock('../MamCharacter', async () => {
  const { useEffect } = await import('react')
  return {
    MamCharacter: (props: {
      behavior: string
      onStatusChange?: (status: 'ready') => void
    }) => {
      useEffect(() => {
        props.onStatusChange?.('ready')
        // Mount only, as the real character reports its status once.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])
      return <span data-testid="mam-character" data-behavior={props.behavior} />
    },
  }
})

const later = vi.fn()
const spec: MamAssistSpec = {
  key: 'specialists',
  text: 'Tìm lịch trống giúp bạn nhé?',
  motion: { loop: 'explaining', shot: 'point' },
  onLater: later,
  body: {
    kind: 'choices',
    chips: [{ label: 'Hôm nay', tone: 'secondary' }],
    buttons: [{ label: 'Để sau', tone: 'later', onClick: later }],
  },
}

function Page({ offer = spec }: Readonly<{ offer?: MamAssistSpec | null }>) {
  usePublishMamAssist(offer)
  return null
}
function Safety() {
  useMamSuppress(true, 'hide')
  return null
}

const mountDock = (page = <Page />) =>
  render(
    <>
      <MamDockSlot accountId="acct-1" />
      <MamDock />
      {page}
    </>,
  )
const assistBubble = () => screen.queryByText('Tìm lịch trống giúp bạn nhé?')

beforeAll(loadMamDockHost, 20_000)

describe('Mầm assist at the host', () => {
  beforeEach(() => {
    navigation.pathname = '/specialists'
    resetMamRendererFailure()
    resetMamWelcomeAttempts()
    resetMamDailyMemory()
    resetMamAssistForTests()
    window.localStorage.clear()
    window.sessionStorage.clear()
    Object.defineProperty(navigator, 'webdriver', {
      value: true,
      configurable: true,
    })
    window.matchMedia = vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn()
        disconnect = vi.fn()
      },
    )
    later.mockReset()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    Reflect.deleteProperty(navigator, 'webdriver')
    setMamHidden(false)
    document.body.innerHTML = ''
  })

  it('shows the published offer in the ask bubble with its look, and the close button is "Để sau"', async () => {
    mountDock()
    await waitFor(() => expect(assistBubble()).toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Hôm nay' })).toBeInTheDocument()
    expect(screen.getByTestId('mam-character')).toHaveAttribute(
      'data-behavior',
      'explaining',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Đóng, để sau' }))
    expect(later).toHaveBeenCalledTimes(1)
  })

  it('waits for a moment to finish: the moment speaks first', async () => {
    mountDock()
    await waitFor(() => expect(assistBubble()).toBeInTheDocument())
    act(() =>
      dispatchMamMoment({ kind: 'booking-requested', key: 'requested:x' }),
    )
    await waitFor(() => expect(assistBubble()).toBeNull())
    expect(screen.getAllByText(/Đặt xong rồi nè/).length).toBeGreaterThan(0)
  })

  it('shows nothing while Mầm is hidden, or on a safety surface', async () => {
    setMamHidden(true)
    const hidden = mountDock()
    await act(async () => {})
    expect(assistBubble()).toBeNull()
    hidden.unmount()
    setMamHidden(false)
    mountDock(
      <>
        <Page />
        <Safety />
      </>,
    )
    await act(async () => {})
    expect(assistBubble()).toBeNull()
  })

  it('shows nothing when no page publishes an offer', async () => {
    mountDock(<Page offer={null} />)
    await screen.findByTestId('mam-character')
    await act(async () => {})
    expect(assistBubble()).toBeNull()
  })
})
