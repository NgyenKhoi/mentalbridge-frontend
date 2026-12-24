import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MotionGlobalConfig } from 'framer-motion'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  getMember: vi.fn(),
  requestFriend: vi.fn(),
  acceptFriend: vi.fn(),
  removeFriend: vi.fn(),
}))
vi.mock('../api/browser-community-social', () => api)

import CommunityAuthorLink from './CommunityAuthorLink'

MotionGlobalConfig.skipAnimations = true

const author = {
  communityProfileId: '10000000-0000-4000-8000-000000000002',
  displayName: 'Mộc Miên',
  avatarPreset: 'LEAF' as const,
  state: 'ACTIVE' as const,
}
const friendshipId = '60000000-0000-4000-8000-000000000001'
const post = (postId: string, contentPreview: string, sensitive: boolean) => ({
  postId,
  contentPreview,
  sensitiveContentWarning: sensitive ? 'SENSITIVE_CONTENT' : null,
  publishedAt: '2026-12-01T00:00:00Z',
})
const member = (state: string, id: string | null = friendshipId) => ({
  member: author,
  friendship: { state, friendshipId: id },
  posts: {
    items: [
      post('p1', 'Nội dung nhạy cảm', true),
      post('p2', 'Sáng nay mình tưới cây.', false),
    ],
    nextCursor: null,
    hasMore: false,
  },
})

async function hover() {
  const user = userEvent.setup()
  render(<CommunityAuthorLink author={author} />)
  await user.hover(screen.getByRole('link', { name: 'Mộc Miên' }))
  // The card fades in: on a slow runner it is in the DOM before it is visible.
  const card = await screen.findByRole('group')
  await waitFor(() => expect(card).toBeVisible())
  return user
}

describe('profile hover card', () => {
  beforeEach(() => vi.resetAllMocks())

  it('sends a friend request, then lets the sender withdraw it', async () => {
    api.getMember.mockResolvedValue(member('NONE', null))
    api.requestFriend.mockResolvedValue({ state: 'OUTGOING', friendshipId })
    api.removeFriend.mockResolvedValue(undefined)
    const user = await hover()

    expect(
      await screen.findByRole('link', { name: 'Nhắn tin' }),
    ).toHaveAttribute(
      'href',
      `/community/messages?to=${author.communityProfileId}`,
    )
    await user.click(screen.getByRole('button', { name: 'Kết bạn' }))
    expect(api.requestFriend).toHaveBeenCalledWith(author.communityProfileId)
    expect(await screen.findByText('Đã gửi lời mời kết bạn')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Hủy lời mời' }))
    expect(api.removeFriend).toHaveBeenCalledWith(friendshipId)
    expect(await screen.findByRole('button', { name: 'Kết bạn' })).toBeVisible()
  })

  it('shows friends as friends and never previews a sensitive post', async () => {
    api.getMember.mockResolvedValue(member('FRIENDS'))
    await hover()
    expect(await screen.findByText('Đã là bạn bè')).toBeVisible()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('Sáng nay mình tưới cây.')).toBeVisible()
    expect(screen.queryByText('Nội dung nhạy cảm')).not.toBeInTheDocument()
  })

  it('keeps the action available after a failure', async () => {
    api.getMember.mockResolvedValue(member('INCOMING'))
    api.acceptFriend.mockRejectedValue(new Error('offline'))
    const user = await hover()
    await user.click(await screen.findByRole('button', { name: 'Chấp nhận' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('thử lại')
    expect(screen.getByRole('button', { name: 'Chấp nhận' })).toBeEnabled()
  })

  it('closes with Escape without reaching the dialog around it', async () => {
    api.getMember.mockResolvedValue(member('FRIENDS'))
    const user = await hover()
    const outer = vi.fn()
    document.addEventListener('keydown', outer)
    await user.keyboard('{Escape}')
    document.removeEventListener('keydown', outer)
    expect(outer).not.toHaveBeenCalled()
    await waitFor(() =>
      expect(screen.queryByRole('group')).not.toBeInTheDocument(),
    )
  })

  it('never previews an anonymous author', async () => {
    const user = userEvent.setup()
    render(
      <CommunityAuthorLink
        author={{
          communityProfileId: null,
          displayName: 'Mây Xanh 42',
          avatarPreset: null,
          state: 'ANONYMOUS',
        }}
      />,
    )
    await user.hover(screen.getByText('Mây Xanh 42'))
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(api.getMember).not.toHaveBeenCalled()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
