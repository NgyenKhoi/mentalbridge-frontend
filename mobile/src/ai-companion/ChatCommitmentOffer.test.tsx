// Ported from mentalbridge/features/ai-companion/components/ChatCommitmentOffer.test.tsx.
import { fireEvent, render, screen } from '@testing-library/react-native'

import { resetMamStore } from '@/mam/mam-store'

import { ChatCommitmentOffer } from './ChatCommitmentOffer'

const props = {
  accountId: 'acc-offer',
  conversationId: '11111111-1111-4111-8111-111111111111',
  onCompose: jest.fn(),
}

describe('ChatCommitmentOffer', () => {
  beforeEach(() => resetMamStore())

  it('offers one chip, opens the picker, and is gone the second time that day', async () => {
    const first = await render(<ChatCommitmentOffer {...props} />)
    await fireEvent.press(screen.getByTestId('chat-commitment-chip'))
    expect(screen.getAllByRole('radio').length).toBeGreaterThan(0)
    await first.unmount()

    await render(<ChatCommitmentOffer {...props} />)
    expect(screen.queryByTestId('chat-commitment-offer')).toBeNull()
  })

  it('another conversation gets its own offer', async () => {
    const first = await render(<ChatCommitmentOffer {...props} />)
    await first.unmount()
    await render(
      <ChatCommitmentOffer
        {...props}
        conversationId="22222222-2222-4222-8222-222222222222"
      />,
    )
    expect(screen.getByTestId('chat-commitment-chip')).toBeOnTheScreen()
  })
})
