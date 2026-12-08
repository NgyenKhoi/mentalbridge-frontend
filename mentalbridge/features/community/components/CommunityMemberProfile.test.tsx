import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getMember: vi.fn(),
  block: vi.fn(),
  catalogue: vi.fn(),
  push: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push }),
}))
vi.mock('../api/browser-community-social', () => ({
  acceptFriend: vi.fn(),
  getMember: mocks.getMember,
  removeFriend: vi.fn(),
  requestFriend: vi.fn(),
}))
vi.mock('../api/browser-community', () => ({
  COMMUNITY_PROFILE_CHANGED: 'community-profile-changed',
  blockCommunityProfile: mocks.block,
  getCommunityTopics: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/features/resources/api/browser-resources', () => ({
  getResourceCatalogue: mocks.catalogue,
}))
vi.mock('./useCommunityFriends', () => ({
  useCommunityFriends: () => ({ items: [], loading: false }),
}))
vi.mock('./useOwnCommunityAvatar', () => ({
  useOwnCommunityAvatar: () => null,
}))
vi.mock('./CommunityPostCard', () => ({ default: () => null }))
vi.mock('./CommunityCommentsDialog', () => ({ default: () => null }))
vi.mock('./CommunityEditProfileDialog', () => ({ default: () => null }))

import { ApiError } from '@/lib/api/api-error'
import CommunityMemberProfile from './CommunityMemberProfile'

const profileId = '10000000-0000-4000-8000-000000000002'
const resourceId = '30000000-0000-4000-8000-000000000001'

function profile(state: 'NONE' | 'SELF') {
  return {
    member: {
      communityProfileId: profileId,
      displayName: 'Mầm Xanh',
      avatarPreset: 'LEAF',
      state: 'ACTIVE',
    },
    friendship: { state, friendshipId: null },
    posts: { items: [], nextCursor: null, hasMore: false },
  }
}

async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Thao tác khác' }))
}

describe('CommunityMemberProfile actions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getMember.mockResolvedValue(profile('NONE'))
    mocks.catalogue.mockResolvedValue({
      items: [
        {
          id: resourceId,
          category: 'MEDITATION',
          title: 'Thả lỏng cơ thể',
          summary: 'Một bài thực hành ngắn.',
        },
      ],
      hasMore: false,
    })
  })

  it('has no fake encouragement button and links to messages instead', async () => {
    render(<CommunityMemberProfile profileId={profileId} />)
    const link = await screen.findByRole('link', { name: /Nhắn tin an lành/ })
    expect(link).toHaveAttribute('href', `/community/messages?to=${profileId}`)
    expect(screen.queryByText(/Gửi lời động viên/)).not.toBeInTheDocument()
  })

  it('blocks the member only after the styled confirmation, once', async () => {
    const user = userEvent.setup()
    mocks.block.mockResolvedValue(undefined)
    render(<CommunityMemberProfile profileId={profileId} />)

    await openMenu(user)
    await user.click(
      screen.getByRole('menuitem', { name: 'Chặn thành viên này' }),
    )
    expect(
      screen.getByRole('heading', { name: 'Chặn Mầm Xanh?' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Quay lại' }))
    expect(mocks.block).not.toHaveBeenCalled()

    await openMenu(user)
    await user.click(
      screen.getByRole('menuitem', { name: 'Chặn thành viên này' }),
    )
    await user.dblClick(screen.getByRole('button', { name: 'Chặn' }))
    await waitFor(() => expect(mocks.block).toHaveBeenCalledWith(profileId))
    expect(mocks.block).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Đã chặn Mầm Xanh.')).toBeInTheDocument()
    expect(mocks.push).toHaveBeenCalledWith('/community')
    expect(screen.queryByText(/Báo cáo không gian/)).not.toBeInTheDocument()
  })

  it('tells the truth when blocking fails', async () => {
    const user = userEvent.setup()
    mocks.block.mockRejectedValue(new Error('down'))
    render(<CommunityMemberProfile profileId={profileId} />)
    await openMenu(user)
    await user.click(
      screen.getByRole('menuitem', { name: 'Chặn thành viên này' }),
    )
    await user.click(screen.getByRole('button', { name: 'Chặn' }))
    expect(
      await screen.findByText(
        'Chưa chặn được thành viên này, vui lòng thử lại.',
      ),
    ).toBeInTheDocument()
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('asks to sign in again when blocking is rejected as unauthorised', async () => {
    const user = userEvent.setup()
    mocks.block.mockRejectedValue(
      new ApiError({
        message: 'expired',
        code: 'UNAUTHENTICATED',
        status: 401,
      }),
    )
    render(<CommunityMemberProfile profileId={profileId} />)
    await openMenu(user)
    await user.click(
      screen.getByRole('menuitem', { name: 'Chặn thành viên này' }),
    )
    await user.click(screen.getByRole('button', { name: 'Chặn' }))
    expect(
      await screen.findByText('Phiên đăng nhập đã hết hạn, hãy đăng nhập lại.'),
    ).toBeInTheDocument()
  })

  it('exposes the more menu state and closes it with Escape', async () => {
    const user = userEvent.setup()
    render(<CommunityMemberProfile profileId={profileId} />)
    const trigger = await screen.findByRole('button', { name: 'Thao tác khác' })
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('does not offer blocking on your own profile', async () => {
    const user = userEvent.setup()
    mocks.getMember.mockResolvedValue(profile('SELF'))
    render(<CommunityMemberProfile profileId={profileId} />)
    await openMenu(user)
    expect(screen.getByText('Sao chép liên kết trang')).toBeInTheDocument()
    expect(screen.queryByText('Chặn thành viên này')).not.toBeInTheDocument()
  })

  it('shows an honest resource card without a fake player', async () => {
    render(<CommunityMemberProfile profileId={profileId} />)
    const link = await screen.findByRole('link', {
      name: /Nghe trong Tài nguyên/,
    })
    expect(link.getAttribute('href')).toMatch(
      new RegExp(`^/resources/${resourceId}`),
    )
    expect(screen.queryByText('03:20')).not.toBeInTheDocument()
    expect(screen.queryByText(/Đã tua/)).not.toBeInTheDocument()
    expect(screen.queryByText(/phút/)).not.toBeInTheDocument()
  })

  it('hides the resource card without a meditation or breathing resource', async () => {
    mocks.catalogue.mockResolvedValue({
      items: [
        { id: resourceId, category: 'ARTICLE', title: 'Bài đọc', summary: 'x' },
      ],
      hasMore: false,
    })
    render(<CommunityMemberProfile profileId={profileId} />)
    await screen.findByRole('link', { name: /Nhắn tin an lành/ })
    expect(
      screen.queryByRole('link', { name: /Nghe trong Tài nguyên/ }),
    ).not.toBeInTheDocument()
  })
})
