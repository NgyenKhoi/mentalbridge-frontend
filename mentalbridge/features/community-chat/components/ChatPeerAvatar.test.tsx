import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import ChatPeerAvatar from './ChatPeerAvatar'

const peer = {
  state: 'AVAILABLE' as const,
  communityProfileId: '10000000-0000-4000-8000-000000000001',
  displayName: 'Mầm Nắng',
}

describe('ChatPeerAvatar', () => {
  it('shows the member chosen Community avatar', () => {
    const { container } = render(
      <ChatPeerAvatar peer={{ ...peer, avatarPreset: 'LEAF' }} />,
    )
    expect(container.querySelector('.community-avatar.is-leaf')).not.toBeNull()
  })

  it('keeps initials when the member has no avatar and a dash when unavailable', () => {
    const { container, rerender } = render(<ChatPeerAvatar peer={peer} />)
    expect(container).toHaveTextContent('MN')
    expect(container.querySelector('.community-avatar')).toBeNull()
    rerender(<ChatPeerAvatar peer={{ state: 'UNAVAILABLE' }} />)
    expect(container).toHaveTextContent('—')
  })
})
