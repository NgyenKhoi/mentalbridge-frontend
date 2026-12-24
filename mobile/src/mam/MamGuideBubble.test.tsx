import { fireEvent, render, screen } from '@testing-library/react-native'
import type { AxiosInstance } from 'axios'

import type { MamBubbleSpec } from './core/mam-guide'
import { MamGuideBubble } from './MamGuideBubble'

const mockOpen = jest.fn()
jest.mock('./mam-href', () => ({
  openMamHref: (href: unknown) => mockOpen(href),
}))

const draw = (spec: MamBubbleSpec, total = 1) => {
  const handlers = {
    onNext: jest.fn(),
    onAct: jest.fn(),
    onConsented: jest.fn(),
    onClose: jest.fn(),
  }
  return {
    handlers,
    ui: (
      <MamGuideBubble
        spec={spec}
        step={0}
        context={false}
        progress={{ at: 0, total }}
        client={{} as AxiosInstance}
        bottom={100}
        left={8}
        width={300}
        {...handlers}
      />
    ),
  }
}

describe('MamGuideBubble', () => {
  beforeEach(() => mockOpen.mockReset())

  it('a story with several steps shows "Tiếp", and the close button leaves the guide', async () => {
    const { ui, handlers } = draw({ kind: 'story', text: 'Chào bạn nè.' }, 3)
    await render(ui)
    expect(screen.getByText('Chào bạn nè.')).toBeOnTheScreen()
    await fireEvent.press(screen.getByTestId('mam-guide-next'))
    expect(handlers.onNext).toHaveBeenCalledTimes(1)
    await fireEvent.press(screen.getByLabelText('Đóng, để sau'))
    expect(handlers.onClose).toHaveBeenCalledTimes(1)
  })

  it('a lone story has no "Tiếp"', async () => {
    await render(draw({ kind: 'story', text: 'Một câu thôi.' }).ui)
    expect(screen.queryByTestId('mam-guide-next')).toBeNull()
  })

  it('an ask records the answer and opens the page its action names', async () => {
    const action = {
      label: 'Viết nhật ký',
      tone: 'primary' as const,
      go: 'journal' as const,
    }
    const { ui, handlers } = draw({
      kind: 'ask',
      text: 'Mình viết thử nhé?',
      actions: [action],
    })
    await render(ui)
    await fireEvent.press(screen.getByText('Viết nhật ký'))
    expect(handlers.onAct).toHaveBeenCalledWith(action)
    expect(mockOpen).toHaveBeenCalledTimes(1)
  })
})
