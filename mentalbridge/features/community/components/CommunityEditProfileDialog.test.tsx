import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MemberProfile } from '../api/community-social'
import CommunityEditProfileDialog from './CommunityEditProfileDialog'

const api = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  avatar: vi.fn(),
  upload: vi.fn(),
}))
vi.mock('../api/browser-community', () => ({
  COMMUNITY_PROFILE_CHANGED: 'mb:community-profile-changed',
  getCommunityProfile: api.get,
  putCommunityProfile: api.put,
  putCommunityAvatar: api.avatar,
  uploadCommunityMedia: api.upload,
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
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    api.get.mockResolvedValue({ etag: '"1"' })
    api.put.mockResolvedValue({ etag: '"2"' })
  })
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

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

  it('MB-1683 reports the saved profile when this browser cannot keep the extras', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    const changed = vi.fn()
    window.addEventListener('mb:community-profile-changed', changed)
    const onSaveSuccess = vi.fn()
    const user = userEvent.setup()
    render(
      <CommunityEditProfileDialog
        open
        onClose={vi.fn()}
        profile={profile}
        onSaveSuccess={onSaveSuccess}
      />,
    )
    await user.click(screen.getByRole('button', { name: /Lưu thay đổi/ }))
    await waitFor(() => expect(onSaveSuccess).toHaveBeenCalled())
    expect(changed).toHaveBeenCalled()
    expect(screen.queryByText(/chưa thành công/)).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Đã lưu bí danh và ảnh đại diện.',
    )
    window.removeEventListener('mb:community-profile-changed', changed)
  })

  it('MB-1683 refuses a cover photo too large to keep', async () => {
    const user = userEvent.setup()
    render(
      <CommunityEditProfileDialog open onClose={vi.fn()} profile={profile} />,
    )
    await user.click(
      screen.getByRole('button', { name: 'Đổi ảnh bìa / chủ đề' }),
    )
    const input =
      document.querySelectorAll<HTMLInputElement>('input[type="file"]')
    const cover = input[input.length - 1]!
    const file = new File(['x'], 'cover.jpg', { type: 'image/jpeg' })
    Object.defineProperty(file, 'size', { value: 4 * 1024 * 1024 })
    fireEvent.change(cover, { target: { files: [file] } })
    expect(screen.getByRole('alert')).toHaveTextContent('nhỏ hơn 1,5 MB')
  })
})
