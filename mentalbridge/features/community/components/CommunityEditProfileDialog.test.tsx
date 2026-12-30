import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MemberProfile } from '../api/community-social'
import CommunityEditProfileDialog from './CommunityEditProfileDialog'

vi.mock('../api/browser-community', () => ({
  COMMUNITY_PROFILE_CHANGED: 'mb:community-profile-changed',
  getCommunityProfile: vi.fn().mockResolvedValue({ etag: '"1"' }),
  putCommunityProfile: vi.fn().mockResolvedValue({ etag: '"2"' }),
  putCommunityAvatar: vi.fn(),
  uploadCommunityMedia: vi.fn(),
}))

const profile = {
  member: {
    communityProfileId: 'member-1',
    displayName: 'Lá Nhỏ',
    avatarPreset: 'LEAF',
    avatarImage: null,
  },
} as unknown as MemberProfile

describe('CommunityEditProfileDialog', () => {
  afterEach(() => localStorage.clear())

  it('offers no privacy switch that nothing enforces', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(
      <CommunityEditProfileDialog open onClose={onClose} profile={profile} />,
    )

    expect(screen.queryByText(/Ẩn khỏi danh sách tìm kiếm/)).toBeNull()
    expect(screen.queryByText(/gửi lời động viên/)).toBeNull()

    await user.click(screen.getByRole('button', { name: /Lưu thay đổi/ }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    const saved = JSON.parse(
      localStorage.getItem('mentalbridge:community-profile-custom:member-1')!,
    )
    expect(saved).not.toHaveProperty('hideFromSearch')
    expect(saved).not.toHaveProperty('allowEncouragement')
  })
})
