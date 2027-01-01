import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SpecialistProfileWorkspace from './SpecialistProfileWorkspace'
import { BrowserConsultationError } from '../api/browser-client'

const profile = {
  accountId: 'f5297ec9-bbc9-4d51-8212-62778245335c',
  displayName: 'Nguyễn An',
  bio: 'Hỗ trợ phi lâm sàng',
  supportAreas: ['DEPRESSIVE_SYMPTOMS'] as const,
  languages: ['vi'],
  yearsOfExperience: 4,
  timezone: 'Asia/Ho_Chi_Minh',
  approvalStatus: 'PENDING' as const,
  submittedAt: null,
  reviewedAt: null,
  reviewedBy: null,
  decisionReasonCode: null,
  createdAt: '2026-09-14T03:00:00Z',
  updatedAt: '2026-09-14T03:00:00Z',
  version: 0,
}
const api = vi.hoisted(() => ({
  own: vi.fn(),
  credentialDocuments: vi.fn(),
  save: vi.fn(),
  submit: vi.fn(),
  resubmit: vi.fn(),
  ownAmendment: vi.fn(),
}))
vi.mock('../api/browser-client', () => ({
  browserConsultation: api,
  BrowserConsultationError: class extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      message: string,
    ) {
      super(message)
    }
  },
}))

describe('SpecialistProfileWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.own.mockResolvedValue({ data: profile, etag: '"0"' })
    api.credentialDocuments.mockResolvedValue({ data: [], etag: null })
    api.save.mockResolvedValue({
      data: { ...profile, displayName: 'Nguyễn Bình', version: 1 },
      etag: '"1"',
    })
    api.submit.mockResolvedValue({
      data: { ...profile, submittedAt: '2026-09-14T03:10:00Z', version: 2 },
      etag: '"2"',
    })
  })

  it('loads, saves, and explicitly submits the real profile flow', async () => {
    const user = userEvent.setup()
    render(<SpecialistProfileWorkspace />)
    const name = await screen.findByLabelText('Tên hiển thị')
    await user.clear(name)
    await user.type(name, 'Nguyễn Bình')
    await user.click(
      screen.getAllByRole('button', { name: 'Lưu thay đổi' }).at(-1)!,
    )
    await waitFor(() =>
      expect(api.save).toHaveBeenCalledWith(
        expect.objectContaining({ displayName: 'Nguyễn Bình' }),
        '"0"',
      ),
    )
    await user.click(screen.getByRole('button', { name: 'Gửi xét duyệt' }))
    await waitFor(() => expect(api.submit).toHaveBeenCalledWith('"1"'))
    expect(
      await screen.findByText('Hồ sơ đã được gửi để quản trị viên xét duyệt.'),
    ).toBeInTheDocument()
  })

  it('always sends Vietnam defaults while language is not in the specialist profile UI', async () => {
    api.own.mockResolvedValueOnce({
      data: { ...profile, languages: ['vi', 'en'] },
      etag: '"0"',
    })
    const user = userEvent.setup()
    render(<SpecialistProfileWorkspace />)
    const name = await screen.findByLabelText('Tên hiển thị')

    expect(screen.queryByText('Ngôn ngữ tư vấn')).not.toBeInTheDocument()
    expect(screen.queryByText('Thời lượng mỗi phiên')).not.toBeInTheDocument()
    expect(screen.queryByText('Hình thức tư vấn')).not.toBeInTheDocument()
    expect(screen.queryByText('Tiếng Việt')).not.toBeInTheDocument()

    await user.type(name, ' đã sửa')
    await user.click(
      screen.getAllByRole('button', { name: 'Lưu thay đổi' }).at(-1)!,
    )
    await waitFor(() =>
      expect(api.save).toHaveBeenCalledWith(
        expect.objectContaining({
          languages: ['vi'],
          timezone: 'Asia/Ho_Chi_Minh',
        }),
        '"0"',
      ),
    )
  })

  it('explains why a new profile must be saved before adding credentials', async () => {
    api.own.mockRejectedValueOnce(
      new BrowserConsultationError(404, 'PROFILE_NOT_FOUND', 'Missing'),
    )
    render(<SpecialistProfileWorkspace />)

    const addCredential = await screen.findByRole('button', {
      name: 'Thêm giấy tờ',
    })
    expect(addCredential).toBeDisabled()
    expect(addCredential).toHaveAccessibleDescription(
      'Lưu hồ sơ trước để thêm giấy tờ.',
    )
    expect(screen.queryByText('Ngôn ngữ tư vấn')).not.toBeInTheDocument()
  })

  it('keeps unsaved changes local until the specialist saves them', async () => {
    const user = userEvent.setup()
    render(<SpecialistProfileWorkspace />)
    const name = await screen.findByLabelText('Tên hiển thị')
    await user.type(name, ' Chưa lưu')
    expect(name).toHaveValue('Nguyễn An Chưa lưu')
    expect(screen.getByRole('button', { name: 'Gửi xét duyệt' })).toBeDisabled()
    expect(api.save).not.toHaveBeenCalled()
    expect(api.submit).not.toHaveBeenCalled()
  })
  it('shows the rejection reason, edits the same profile, and resubmits it', async () => {
    const rejected = {
      ...profile,
      approvalStatus: 'REJECTED' as const,
      submittedAt: '2026-09-14T03:10:00Z',
      decisionReasonCode: 'PROFILE_INFORMATION_INCOMPLETE' as const,
      version: 2,
    }
    api.own.mockResolvedValue({ data: rejected, etag: '"2"' })
    api.save.mockResolvedValue({
      data: { ...rejected, version: 3 },
      etag: '"3"',
    })
    api.resubmit.mockResolvedValue({
      data: {
        ...rejected,
        approvalStatus: 'PENDING',
        decisionReasonCode: null,
        version: 4,
      },
      etag: '"4"',
    })
    const user = userEvent.setup()
    render(<SpecialistProfileWorkspace />)

    expect(
      await screen.findByText('Thông tin hồ sơ chưa đầy đủ.'),
    ).toBeInTheDocument()
    await user.type(screen.getByLabelText('Tên hiển thị'), ' đã sửa')
    await user.click(
      screen.getAllByRole('button', { name: 'Lưu thay đổi' }).at(-1)!,
    )
    await user.click(
      await screen.findByRole('button', { name: 'Gửi lại để xét duyệt' }),
    )

    await waitFor(() => expect(api.resubmit).toHaveBeenCalledWith('"3"'))
    expect(api.submit).not.toHaveBeenCalled()
  })

  it('locks a suspended profile and shows the safe operational reason', async () => {
    api.own.mockResolvedValue({
      data: {
        ...profile,
        approvalStatus: 'SUSPENDED',
        decisionReasonCode: 'QUALITY_REVIEW_REQUIRED',
      },
      etag: '"5"',
    })
    render(<SpecialistProfileWorkspace />)

    expect(
      await screen.findByText('Tài khoản đang được rà soát chất lượng.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Tên hiển thị')).toBeDisabled()
    expect(
      screen.queryByRole('button', { name: 'Lưu thay đổi' }),
    ).not.toBeInTheDocument()
  })
  it('does not save or submit an invalid profile', async () => {
    const user = userEvent.setup()
    render(<SpecialistProfileWorkspace />)
    const name = await screen.findByLabelText('Tên hiển thị')
    await user.clear(name)
    expect(screen.getByRole('button', { name: 'Gửi xét duyệt' })).toBeDisabled()
    expect(
      screen.getAllByRole('button', { name: 'Lưu thay đổi' }).at(-1),
    ).toBeDisabled()
    expect(api.save).not.toHaveBeenCalled()
  })
  it('MB-1677 blocks editing until the pending amendment has been read', async () => {
    api.own.mockResolvedValue({
      data: { ...profile, approvalStatus: 'APPROVED' },
      etag: '"3"',
    })
    api.ownAmendment
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce({
        data: {
          amendment: {
            id: '40000000-0000-4000-8000-000000000001',
            status: 'REJECTED',
            proposedProfile: { ...profile, bio: 'Bản nháp đang chờ' },
          },
        },
        etag: '"1"',
      })
    const user = userEvent.setup()
    render(<SpecialistProfileWorkspace />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Giới thiệu/)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Lưu thay đổi' }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByLabelText(/^Giới thiệu/)).toHaveValue(
      'Bản nháp đang chờ',
    )
    expect(
      screen.getByText('Bản chỉnh sửa (Cần điều chỉnh)'),
    ).toBeInTheDocument()
  })

  it('recovers a failed initial read without creating a blank replacement', async () => {
    api.own.mockRejectedValueOnce(new Error('offline'))
    const user = userEvent.setup()
    render(<SpecialistProfileWorkspace />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa thể tải hồ sơ',
    )
    expect(screen.queryByLabelText('Tên hiển thị')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByLabelText('Tên hiển thị')).toHaveValue(
      'Nguyễn An',
    )
    expect(api.save).not.toHaveBeenCalled()
  })
})
