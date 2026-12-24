import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/api-error'
import AdminSafetyDirectory from './AdminSafetyDirectory'

const api = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  review: vi.fn(),
  deactivate: vi.fn(),
}))
const feedback = vi.hoisted(() => ({
  confirm: vi.fn(),
  showActionToast: vi.fn(),
}))
vi.mock('@/lib/content/safety-directory-admin', () => ({
  safetyDirectoryAdminApi: api,
}))
vi.mock('@/components/ui/FeedbackProvider', () => ({
  useFeedback: () => feedback,
}))

const daNang = {
  level: 'PROVINCE' as const,
  provinceCode: '48',
  provinceName: 'Đà Nẵng',
  districtCode: null,
  districtName: null,
}

function entry(n: number, overrides: Record<string, unknown> = {}) {
  return {
    directoryEntryId: `123e4567-e89b-42d3-a456-42661417400${n}`,
    recordVersion: 3,
    name: `Cơ sở ${n}`,
    type: 'FACILITY',
    phone: '024 000 0000',
    address: `Số ${n} Phố Kiểm thử`,
    coverage: [daNang],
    location: null,
    active: true,
    reviewState: 'UNREVIEWED',
    sourceName: 'Nguồn kiểm thử',
    sourceReference: 'https://example.org/nguon',
    sourceRetrievedAt: '2026-12-10T00:00:00Z',
    reviewedBy: null,
    reviewedAt: null,
    verifiedBy: null,
    verifiedAt: null,
    createdAt: '2026-12-10T00:00:00Z',
    updatedAt: '2026-12-10T00:00:00Z',
    ...overrides,
  }
}

const pending = entry(1)
const current = entry(2, {
  reviewState: 'CURRENT',
  reviewedAt: '2026-12-01T00:00:00Z',
  verifiedAt: '2026-12-01T00:00:00Z',
  location: { latitude: 16.0544, longitude: 108.2022 },
})
const expired = entry(3, {
  reviewState: 'STALE',
  reviewedAt: '2026-06-01T00:00:00Z',
  verifiedAt: '2026-06-01T00:00:00Z',
})
const off = entry(4, {
  reviewState: 'INACTIVE',
  active: false,
  reviewedAt: '2026-11-01T00:00:00Z',
})
const neverReviewedOff = entry(5, { reviewState: 'INACTIVE', active: false })

describe('AdminSafetyDirectory', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.list.mockResolvedValue([
      pending,
      current,
      expired,
      off,
      neverReviewedOff,
    ])
    feedback.confirm.mockResolvedValue(true)
  })

  it('counts each state on its tab and filters by it', async () => {
    const user = userEvent.setup()
    render(<AdminSafetyDirectory />)
    await screen.findByText('Cơ sở 1')

    const tabs = screen.getByRole('group', { name: 'Lọc theo trạng thái' })
    expect(within(tabs).getByRole('button', { name: 'Tất cả 5' })).toBeVisible()
    // INACTIVE that was never reviewed still waits for its first review.
    expect(
      within(tabs).getByRole('button', { name: 'Chờ duyệt 2' }),
    ).toBeVisible()
    expect(
      within(tabs).getByRole('button', { name: 'Đang hiển thị 1' }),
    ).toBeVisible()
    expect(
      within(tabs).getByRole('button', { name: 'Hết hạn 1' }),
    ).toBeVisible()
    expect(within(tabs).getByRole('button', { name: 'Đã tắt 1' })).toBeVisible()

    await user.click(
      within(tabs).getByRole('button', { name: 'Đang hiển thị 1' }),
    )
    expect(screen.getByText('Cơ sở 2')).toBeVisible()
    expect(screen.queryByText('Cơ sở 1')).not.toBeInTheDocument()
    // 2026-12-01 + 90 days
    expect(screen.getByText('01/03/2027')).toBeVisible()
  })

  it('marks entries without coordinates and searches names without diacritics', async () => {
    const user = userEvent.setup()
    api.list.mockResolvedValue([
      pending,
      entry(6, { name: 'Bệnh viện Tâm thần', address: 'Quận 1' }),
    ])
    render(<AdminSafetyDirectory />)
    await screen.findByText('Cơ sở 1')
    expect(screen.getAllByText('Chưa có toạ độ')).toHaveLength(2)

    await user.type(
      screen.getByLabelText('Tìm theo tên hoặc địa chỉ'),
      'tam than',
    )
    expect(screen.getByText('Bệnh viện Tâm thần')).toBeVisible()
    expect(screen.queryByText('Cơ sở 1')).not.toBeInTheDocument()
  })

  it('shows loading, retry on error and the empty list', async () => {
    const user = userEvent.setup()
    api.list.mockRejectedValueOnce(new Error('down'))
    render(<AdminSafetyDirectory />)
    expect(
      await screen.findByText('Chưa tải được danh sách cơ sở'),
    ).toBeVisible()

    api.list.mockResolvedValueOnce([])
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('Chưa có cơ sở nào')).toBeVisible()
  })

  it('shows the source, map link and phone link in the detail', async () => {
    const user = userEvent.setup()
    render(<AdminSafetyDirectory />)
    await user.click(await screen.findByRole('button', { name: /Cơ sở 2/ }))

    const detail = screen.getByRole('complementary', {
      name: 'Chi tiết cơ sở đã chọn',
    })
    expect(
      within(detail).getByRole('link', { name: '024 000 0000' }),
    ).toHaveAttribute('href', 'tel:0240000000')
    const map = within(detail).getByRole('link', { name: /Mở bản đồ/ })
    expect(map).toHaveAttribute(
      'href',
      'https://www.openstreetmap.org/?mlat=16.0544&mlon=108.2022#map=17/16.0544/108.2022',
    )
    expect(map).toHaveAttribute('target', '_blank')
    expect(map).toHaveAttribute('rel', expect.stringContaining('noopener'))
    expect(
      within(detail).getByRole('link', { name: /Nguồn kiểm thử/ }),
    ).toHaveAttribute('href', 'https://example.org/nguon')
    // Already showing: no activate action, but it can still be edited or turned off.
    expect(
      within(detail).queryByRole('button', { name: 'Kích hoạt' }),
    ).not.toBeInTheDocument()
    expect(within(detail).getByRole('button', { name: 'Tắt' })).toBeVisible()
  })

  it('activates only after the source check is ticked and sends the record version', async () => {
    const user = userEvent.setup()
    api.review.mockResolvedValue({
      ...pending,
      reviewState: 'CURRENT',
      recordVersion: 4,
    })
    render(<AdminSafetyDirectory />)
    await user.click(await screen.findByRole('button', { name: /Cơ sở 1/ }))
    await user.click(screen.getByRole('button', { name: 'Kích hoạt' }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent(
      'Cơ sở sẽ hiện cho người dùng trong 90 ngày.',
    )
    const confirmButton = within(dialog).getByRole('button', {
      name: 'Kích hoạt',
    })
    expect(confirmButton).toBeDisabled()

    await user.click(
      within(dialog).getByRole('checkbox', {
        name: 'Tôi đã đối chiếu với nguồn',
      }),
    )
    await user.click(confirmButton)

    await waitFor(() =>
      expect(api.review).toHaveBeenCalledWith(pending.directoryEntryId, 3),
    )
    expect(feedback.showActionToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Đã kích hoạt cơ sở.' }),
    )
    // The list now counts it as showing.
    expect(
      await screen.findByRole('button', { name: 'Đang hiển thị 2' }),
    ).toBeVisible()
  })

  it('deactivates after confirmation and not when declined', async () => {
    const user = userEvent.setup()
    api.deactivate.mockResolvedValue({
      ...current,
      reviewState: 'INACTIVE',
      active: false,
    })
    render(<AdminSafetyDirectory />)
    await user.click(await screen.findByRole('button', { name: /Cơ sở 2/ }))

    feedback.confirm.mockResolvedValueOnce(false)
    await user.click(screen.getByRole('button', { name: 'Tắt' }))
    expect(api.deactivate).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Tắt' }))
    expect(feedback.confirm).toHaveBeenLastCalledWith(
      expect.objectContaining({
        description: 'Người dùng sẽ không thấy cơ sở này nữa.',
        confirmLabel: 'Tắt cơ sở',
      }),
    )
    await waitFor(() =>
      expect(api.deactivate).toHaveBeenCalledWith(current.directoryEntryId, 3),
    )
  })

  it('tells the admin to reload when someone else changed the entry (409)', async () => {
    const user = userEvent.setup()
    api.review.mockRejectedValue(
      new ApiError({
        message: 'conflict',
        code: 'DIRECTORY_VERSION_CONFLICT',
        status: 409,
      }),
    )
    render(<AdminSafetyDirectory />)
    await user.click(await screen.findByRole('button', { name: /Cơ sở 1/ }))
    await user.click(screen.getByRole('button', { name: 'Kích hoạt' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('checkbox'))
    await user.click(within(dialog).getByRole('button', { name: 'Kích hoạt' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(
      'Cơ sở vừa được người khác thay đổi. Tải lại để xem bản mới.',
    )
    api.list.mockResolvedValueOnce([pending])
    await user.click(within(alert).getByRole('button', { name: 'Tải lại' }))
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2))
  })

  describe('form', () => {
    async function openCreate() {
      const user = userEvent.setup()
      render(<AdminSafetyDirectory />)
      await screen.findByText('Cơ sở 1')
      await user.click(screen.getByRole('button', { name: 'Thêm cơ sở' }))
      const dialog = await screen.findByRole('dialog')
      return { user, dialog }
    }

    async function fillValid(
      user: ReturnType<typeof userEvent.setup>,
      dialog: HTMLElement,
    ) {
      await user.type(within(dialog).getByLabelText('Tên'), 'Bệnh viện mới')
      await user.type(
        within(dialog).getByLabelText('Số điện thoại'),
        '0241234567',
      )
      await user.type(within(dialog).getByLabelText('Địa chỉ'), '1 Đường mới')
      await user.selectOptions(
        within(dialog).getByLabelText('Tỉnh/thành phố'),
        '48',
      )
      await user.type(within(dialog).getByLabelText('Tên nguồn'), 'Sở Y tế')
      await user.type(
        within(dialog).getByLabelText('Đường dẫn nguồn'),
        'https://example.org/so-y-te',
      )
    }

    it('validates each field inline and does not submit', async () => {
      const { user, dialog } = await openCreate()
      await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))

      expect(within(dialog).getByText('Nhập tên cơ sở.')).toBeVisible()
      expect(within(dialog).getByText('Nhập số điện thoại.')).toBeVisible()
      expect(within(dialog).getByText('Cơ sở cần có địa chỉ.')).toBeVisible()
      expect(within(dialog).getByText('Chọn tỉnh/thành phố.')).toBeVisible()
      expect(within(dialog).getByText('Nhập tên nguồn.')).toBeVisible()
      expect(within(dialog).getByText('Nhập đường dẫn nguồn.')).toBeVisible()
      expect(within(dialog).getByLabelText('Tên')).toHaveAttribute(
        'aria-invalid',
        'true',
      )
      expect(api.create).not.toHaveBeenCalled()
    })

    it('needs both coordinates or none, inside the valid ranges', async () => {
      const { user, dialog } = await openCreate()
      await fillValid(user, dialog)

      await user.type(within(dialog).getByLabelText('Vĩ độ'), '16.05')
      await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
      expect(
        within(dialog).getByText(
          'Nhập đủ vĩ độ và kinh độ, hoặc để trống cả hai.',
        ),
      ).toBeVisible()

      await user.type(within(dialog).getByLabelText('Kinh độ'), '181')
      await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
      expect(
        within(dialog).getByText('Kinh độ nằm trong khoảng -180 đến 180.'),
      ).toBeVisible()
      expect(api.create).not.toHaveBeenCalled()
    })

    it('creates with the coordinates, province name and one retry key', async () => {
      const { user, dialog } = await openCreate()
      api.create.mockResolvedValue(entry(7, { name: 'Bệnh viện mới' }))
      await fillValid(user, dialog)
      await user.type(within(dialog).getByLabelText('Vĩ độ'), '16,0544')
      await user.type(within(dialog).getByLabelText('Kinh độ'), '108.2022')
      await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))

      await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1))
      const [input, key] = api.create.mock.calls[0]
      expect(input).toMatchObject({
        name: 'Bệnh viện mới',
        type: 'FACILITY',
        coverage: [
          { level: 'PROVINCE', provinceCode: '48', provinceName: 'Đà Nẵng' },
        ],
        location: { latitude: 16.0544, longitude: 108.2022 },
        sourceReference: 'https://example.org/so-y-te',
      })
      expect(key).toMatch(/^[A-Za-z0-9_-]{1,128}$/)
      expect(
        await screen.findByRole('button', { name: /Bệnh viện mới/ }),
      ).toBeVisible()
    })

    it('edits with the saved record version and warns that it needs activating again', async () => {
      const user = userEvent.setup()
      api.update.mockResolvedValue({
        ...current,
        name: 'Tên mới',
        reviewState: 'UNREVIEWED',
      })
      render(<AdminSafetyDirectory />)
      await user.click(await screen.findByRole('button', { name: /Cơ sở 2/ }))
      await user.click(screen.getByRole('button', { name: 'Sửa' }))

      const dialog = await screen.findByRole('dialog')
      expect(dialog).toHaveTextContent('Sửa thông tin sẽ cần kích hoạt lại.')
      const name = within(dialog).getByLabelText('Tên')
      expect(name).toHaveValue('Cơ sở 2')
      expect(within(dialog).getByLabelText('Vĩ độ')).toHaveValue('16.0544')
      await user.clear(name)
      await user.type(name, 'Tên mới')
      await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))

      await waitFor(() =>
        expect(api.update).toHaveBeenCalledWith(
          current.directoryEntryId,
          3,
          expect.objectContaining({
            name: 'Tên mới',
            location: { latitude: 16.0544, longitude: 108.2022 },
          }),
        ),
      )
    })
  })
})
