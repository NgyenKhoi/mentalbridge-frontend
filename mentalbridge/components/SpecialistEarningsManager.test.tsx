import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import SpecialistEarningsManager from './SpecialistEarningsManager'
import { ApiError } from '@/lib/api/api-error'

const api = vi.hoisted(() => ({
  get: vi.fn(),
  saveDestination: vi.fn(),
  createPayout: vi.fn(),
}))
vi.mock('@/features/specialist-earnings/api/browser-client', () => ({
  specialistEarningsBrowserClient: api,
}))
const profile = vi.hoisted(() => ({ own: vi.fn() }))
vi.mock('@/features/specialist-profile/api/browser-client', () => ({
  browserConsultation: profile,
}))

const response = {
  currency: 'VND' as const,
  earningPolicyVersion: 'specialist-earning-v1' as const,
  settlementHoldDays: 7 as const,
  minimumWithdrawalVnd: 100000 as const,
  generatedAt: '2026-10-06T10:00:00Z',
  balance: {
    pendingSettlementVnd: 210000,
    availableVnd: 210000,
    processingVnd: 0,
    paidVnd: 0,
  },
  destination: {
    id: '1e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
    provider: 'FAKE' as const,
    destinationType: 'MOMO_WALLET' as const,
    displayHint: '•••• 6789',
    status: 'VERIFIED' as const,
    verifiedAt: '2026-10-06T09:00:00Z',
  },
  earnings: [
    {
      id: '2e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
      appointmentId: '3e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
      consumedCreditId: '4e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
      planVersion: 'sandbox-catalog-v1',
      creditAllocationVnd: 300000 as const,
      sharePercent: 70 as const,
      earningAmountVnd: 210000 as const,
      status: 'AVAILABLE' as const,
      earnedAt: '2026-10-05T10:00:00Z',
      settlementAvailableAt: '2026-10-06T10:00:00Z',
    },
  ],
  payouts: [],
}

describe('SpecialistEarningsManager', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.get.mockResolvedValue(response)
    api.saveDestination.mockResolvedValue(response.destination)
    api.createPayout.mockResolvedValue(response)
    profile.own.mockRejectedValue(new Error('offline'))
  })

  async function openWithdraw(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Rút tiền' }))
    return screen.getByLabelText('Số tiền rút (VND)')
  }
  const submit = () => screen.getByRole('button', { name: 'Xác nhận rút tiền' })

  it('prefills the withdraw amount with the full balance and drops the daily-limit copy', async () => {
    const user = userEvent.setup()
    render(<SpecialistEarningsManager />)
    const field = await openWithdraw(user)
    expect(
      screen.getByRole('heading', { name: 'Rút tiền' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Nhập số tiền muốn rút, tối thiểu/),
    ).toBeInTheDocument()
    expect(field).toHaveValue('210.000')
    expect(field).toHaveAttribute('inputmode', 'numeric')
    expect(screen.getByText(/Khả dụng:/)).toHaveTextContent('210.000')
    expect(screen.queryByText(/tối đa một yêu cầu trong ngày/)).toBeNull()
    expect(submit()).toBeEnabled()
    await user.click(submit())
    await waitFor(() =>
      expect(api.createPayout).toHaveBeenCalledWith(
        response.destination.id,
        expect.any(String),
        210000,
      ),
    )
  })

  it('sends the typed amount grouped with dots, and "Rút hết" restores the balance', async () => {
    const user = userEvent.setup()
    render(<SpecialistEarningsManager />)
    const field = await openWithdraw(user)
    await user.clear(field)
    await user.type(field, '150000')
    expect(field).toHaveValue('150.000')
    await user.click(screen.getByRole('button', { name: 'Rút hết' }))
    expect(field).toHaveValue('210.000')
    await user.clear(field)
    await user.type(field, '120000')
    await user.click(submit())
    await waitFor(() =>
      expect(api.createPayout).toHaveBeenCalledWith(
        response.destination.id,
        expect.any(String),
        120000,
      ),
    )
  })

  it('blocks empty, below-minimum and above-available amounts inline', async () => {
    const user = userEvent.setup()
    render(<SpecialistEarningsManager />)
    const field = await openWithdraw(user)
    await user.clear(field)
    expect(screen.getByText('Nhập số tiền muốn rút.')).toBeInTheDocument()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(submit()).toBeDisabled()
    await user.type(field, '2000')
    expect(field).toHaveValue('2.000')
    expect(
      within(screen.getByRole('dialog')).getByText(/^Tối thiểu 100\.000/),
    ).toBeInTheDocument()
    expect(field).toHaveAttribute(
      'aria-describedby',
      'withdraw-amount-hint withdraw-amount-error',
    )
    expect(submit()).toBeDisabled()
    await user.clear(field)
    await user.type(field, '999999')
    expect(
      screen.getByText(/^Vượt quá số dư khả dụng 210\.000/),
    ).toBeInTheDocument()
    expect(submit()).toBeDisabled()
    expect(api.createPayout).not.toHaveBeenCalled()
  })

  it('uses a new idempotency key when the amount changes after a definite refusal', async () => {
    const user = userEvent.setup()
    api.createPayout
      .mockRejectedValueOnce(
        new ApiError({
          status: 409,
          code: 'PAYOUT_IN_PROGRESS',
          message: 'x',
        }),
      )
      .mockResolvedValueOnce(response)
    render(<SpecialistEarningsManager />)
    const field = await openWithdraw(user)
    await user.click(submit())
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bạn đang có một yêu cầu rút tiền chưa xong. Hãy chờ yêu cầu đó hoàn tất.',
    )
    await user.clear(field)
    await user.type(field, '150000')
    await user.click(submit())
    await waitFor(() => expect(api.createPayout).toHaveBeenCalledTimes(2))
    expect(api.createPayout.mock.calls[1][2]).toBe(150000)
    expect(api.createPayout.mock.calls[1][1]).not.toBe(
      api.createPayout.mock.calls[0][1],
    )
  })

  it('locks the amount after an unconfirmed attempt and rechecks it with the same key and amount', async () => {
    const user = userEvent.setup()
    api.createPayout
      .mockRejectedValueOnce(new Error('connection lost'))
      .mockResolvedValueOnce(response)
    render(<SpecialistEarningsManager />)
    const field = await openWithdraw(user)
    await user.click(submit())
    await screen.findByRole('alert')
    expect(field).toHaveAttribute('readonly')
    expect(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Rút hết',
      }),
    ).toBeDisabled()
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Kiểm tra lại yêu cầu',
      }),
    )
    await waitFor(() => expect(api.createPayout).toHaveBeenCalledTimes(2))
    expect(api.createPayout.mock.calls[1]).toEqual(
      api.createPayout.mock.calls[0],
    )
  })

  it('replays the original amount after a refresh shows its funds reserved', async () => {
    const user = userEvent.setup()
    api.createPayout
      .mockRejectedValueOnce(new Error('connection lost'))
      .mockResolvedValueOnce(response)
    render(<SpecialistEarningsManager />)
    const field = await openWithdraw(user)
    await user.clear(field)
    await user.type(field, '150000')
    await user.click(submit())
    await screen.findByRole('alert')
    api.get.mockResolvedValueOnce({
      ...response,
      balance: {
        ...response.balance,
        availableVnd: 60000,
        processingVnd: 150000,
      },
    })
    await user.click(screen.getByRole('button', { name: 'Đóng' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(screen.getByRole('button', { name: 'Làm mới' }))
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
    await user.click(
      screen.getByRole('button', { name: 'Kiểm tra lại yêu cầu' }),
    )
    expect(screen.getByLabelText('Số tiền rút (VND)')).toHaveValue('150.000')
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Kiểm tra lại yêu cầu',
      }),
    )
    await waitFor(() => expect(api.createPayout).toHaveBeenCalledTimes(2))
    expect(api.createPayout.mock.calls[1]).toEqual(
      api.createPayout.mock.calls[0],
    )
  })

  it('explains an amount the server refuses with the minimum from the loaded data', async () => {
    const user = userEvent.setup()
    api.createPayout.mockRejectedValueOnce(
      new ApiError({
        status: 409,
        code: 'PAYOUT_AMOUNT_INVALID',
        message: 'x',
      }),
    )
    render(<SpecialistEarningsManager />)
    await openWithdraw(user)
    await user.click(submit())
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Số tiền không hợp lệ: cần từ 100\.000.* đến số dư khả dụng\./,
    )
  })

  it('renders pending settlement separately from the available payout balance', async () => {
    render(<SpecialistEarningsManager />)

    expect(await screen.findByText(/Chờ đối soát/)).toBeInTheDocument()
    expect(screen.getAllByText(/210\.000/)).not.toHaveLength(0)
    expect(
      screen.getByText('Đủ điều kiện yêu cầu rút tiền'),
    ).toBeInTheDocument()
  })

  it('keeps earnings visible while an unreadable destination blocks withdrawal', async () => {
    api.get.mockResolvedValue({
      ...response,
      destination: {
        ...response.destination,
        bankCode: null,
        bankName: null,
        usableForPayout: false,
      },
    })
    render(<SpecialistEarningsManager />)
    expect(
      await screen.findByText('Cần kiểm tra lại nơi nhận tiền'),
    ).toBeInTheDocument()
    expect(screen.getAllByText(/210\.000/).length).toBeGreaterThan(0)
    expect(screen.getByText('Cần kiểm tra lại')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rút tiền' })).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Cập nhật nơi nhận tiền' }),
    ).toBeEnabled()
    expect(
      screen.queryByText('Đủ điều kiện yêu cầu rút tiền'),
    ).not.toBeInTheDocument()
    expect(api.createPayout).not.toHaveBeenCalled()
  })

  it('shows a recoverable error state when the API is unavailable', async () => {
    api.get.mockRejectedValue(new Error('offline'))
    render(<SpecialistEarningsManager />)
    expect(
      await screen.findByRole('heading', { name: 'Chưa thể tải thu nhập' }),
    ).toBeInTheDocument()
    api.get.mockResolvedValue(response)
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Thu nhập & thanh toán' }),
      ).toBeInTheDocument(),
    )
  })

  it('cancels and resets the destination form without sending sensitive values', async () => {
    const user = userEvent.setup()
    render(<SpecialistEarningsManager />)
    await user.click(
      await screen.findByRole('button', { name: 'Cập nhật nơi nhận tiền' }),
    )
    await user.type(
      screen.getByLabelText('Tên chủ tài khoản hoặc chủ ví'),
      'Nguyễn Thị An',
    )
    await user.click(screen.getByRole('radio', { name: 'Tài khoản ngân hàng' }))
    await user.type(screen.getByLabelText('Mã ngân hàng'), 'vcb')
    await user.type(screen.getByLabelText('Số tài khoản'), '123456')
    await user.click(screen.getByRole('button', { name: 'Hủy' }))
    await user.click(
      screen.getByRole('button', { name: 'Cập nhật nơi nhận tiền' }),
    )
    expect(screen.getByLabelText('Tên chủ tài khoản hoặc chủ ví')).toHaveValue(
      '',
    )
    expect(screen.getByLabelText('Số điện thoại MoMo')).toHaveValue('')
    expect(screen.queryByLabelText('Mã ngân hàng')).not.toBeInTheDocument()
    expect(api.saveDestination).not.toHaveBeenCalled()
  })

  it('opens the update form with the current type, bank and profile name, and the masked account as a hint', async () => {
    api.get.mockResolvedValue({
      ...response,
      destination: {
        ...response.destination,
        destinationType: 'BANK_ACCOUNT' as const,
        displayHint: '•••• 7890',
        bankCode: 'VCB',
        bankName: 'Vietcombank',
      },
    })
    profile.own.mockResolvedValue({ data: { displayName: 'Nguyễn Thị An' } })
    const user = userEvent.setup()
    render(<SpecialistEarningsManager />)
    await user.click(
      await screen.findByRole('button', { name: 'Cập nhật nơi nhận tiền' }),
    )
    expect(
      screen.getByRole('radio', { name: 'Tài khoản ngân hàng' }),
    ).toBeChecked()
    expect(screen.getByLabelText('Mã ngân hàng')).toHaveValue('VCB')
    await waitFor(() =>
      expect(
        screen.getByLabelText('Tên chủ tài khoản hoặc chủ ví'),
      ).toHaveValue('Nguyễn Thị An'),
    )
    const reference = screen.getByLabelText('Số tài khoản')
    expect(reference).toHaveValue('')
    expect(reference).toHaveAttribute('placeholder', '•••• 7890')
    expect(
      screen.getByText('Nhập lại số tài khoản đầy đủ để lưu thay đổi.'),
    ).toBeInTheDocument()
    // The full number is never prefilled, so it must be retyped before saving.
    await user.click(screen.getByRole('button', { name: 'Lưu thông tin nhận' }))
    expect(screen.getByLabelText('Số tài khoản')).toHaveFocus()
    expect(api.saveDestination).not.toHaveBeenCalled()
  })

  it('keeps what the user typed when the profile name arrives late', async () => {
    let resolveProfile!: (value: unknown) => void
    profile.own.mockReturnValue(
      new Promise((resolve) => {
        resolveProfile = resolve
      }),
    )
    const user = userEvent.setup()
    render(<SpecialistEarningsManager />)
    await user.click(
      await screen.findByRole('button', { name: 'Cập nhật nơi nhận tiền' }),
    )
    await user.type(
      screen.getByLabelText('Tên chủ tài khoản hoặc chủ ví'),
      'Lê Văn B',
    )
    resolveProfile({ data: { displayName: 'Nguyễn Thị An' } })
    await waitFor(() => expect(profile.own).toHaveBeenCalled())
    expect(screen.getByLabelText('Tên chủ tài khoản hoặc chủ ví')).toHaveValue(
      'Lê Văn B',
    )
  })

  it('validates and focuses the invalid input; keeps Vietnamese holder names', async () => {
    const user = userEvent.setup()
    render(<SpecialistEarningsManager />)
    await user.click(
      await screen.findByRole('button', { name: 'Cập nhật nơi nhận tiền' }),
    )
    await user.click(screen.getByRole('button', { name: 'Lưu thông tin nhận' }))
    expect(screen.getByLabelText('Tên chủ tài khoản hoặc chủ ví')).toHaveFocus()
    await user.type(
      screen.getByLabelText('Tên chủ tài khoản hoặc chủ ví'),
      'Nguyễn Thị An',
    )
    await user.type(screen.getByLabelText('Số điện thoại MoMo'), '12345')
    await user.click(screen.getByRole('button', { name: 'Lưu thông tin nhận' }))
    expect(screen.getByLabelText('Số điện thoại MoMo')).toHaveFocus()
    expect(api.saveDestination).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText('Số điện thoại MoMo'), '6')
    await user.click(screen.getByRole('button', { name: 'Lưu thông tin nhận' }))
    await waitFor(() =>
      expect(api.saveDestination).toHaveBeenCalledWith({
        destinationType: 'MOMO_WALLET',
        accountReference: '123456',
        accountHolderName: 'Nguyễn Thị An',
      }),
    )
  })

  it('locks the entire form and cancel while a save is pending', async () => {
    const user = userEvent.setup()
    let finish!: (value: typeof response.destination) => void
    api.saveDestination.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    render(<SpecialistEarningsManager />)
    await user.click(
      await screen.findByRole('button', { name: 'Cập nhật nơi nhận tiền' }),
    )
    await user.type(
      screen.getByLabelText('Tên chủ tài khoản hoặc chủ ví'),
      'Nguyễn An',
    )
    await user.type(screen.getByLabelText('Số điện thoại MoMo'), '123456')
    await user.click(screen.getByRole('button', { name: 'Lưu thông tin nhận' }))
    expect(
      screen.getByLabelText('Tên chủ tài khoản hoặc chủ ví'),
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Hủy' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(api.saveDestination).toHaveBeenCalledTimes(1)
    finish(response.destination)
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Cập nhật nơi nhận tiền' }),
      ).toBeEnabled(),
    )
  })

  it('retries an ambiguous payout with the same key and does not claim rollback', async () => {
    const user = userEvent.setup()
    api.createPayout
      .mockRejectedValueOnce(new Error('connection lost'))
      .mockResolvedValueOnce(response)
    render(<SpecialistEarningsManager />)
    await user.click(await screen.findByRole('button', { name: 'Rút tiền' }))
    await user.click(screen.getByRole('button', { name: 'Xác nhận rút tiền' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa nhận được kết quả',
    )
    const dialog = screen.getByRole('dialog')
    await user.click(
      within(dialog).getByRole('button', { name: 'Kiểm tra lại yêu cầu' }),
    )
    await waitFor(() => expect(api.createPayout).toHaveBeenCalledTimes(2))
    expect(api.createPayout.mock.calls[1]).toEqual(
      api.createPayout.mock.calls[0],
    )
    expect(api.createPayout.mock.calls[0][0]).toBe(response.destination.id)
    expect(api.createPayout.mock.calls[0][2]).toBe(210000)
  })

  it('renders an unknown payout in history without claiming success or failure', async () => {
    api.get.mockResolvedValue({
      ...response,
      balance: { ...response.balance, processingVnd: 210000 },
      payouts: [
        {
          id: 'payout-1',
          destinationId: response.destination.id,
          provider: 'FAKE',
          amountVnd: 210000,
          status: 'UNKNOWN',
          requestedAt: response.generatedAt,
          completedAt: null,
        },
      ],
    })
    render(<SpecialistEarningsManager />)
    await screen.findByText('Chưa rõ kết quả')
    expect(screen.getByRole('button', { name: 'Rút tiền' })).toBeDisabled()
    expect(
      screen.getByText(/Chưa thể xác nhận thanh toán thành công/),
    ).toBeInTheDocument()
  })

  it('disables withdrawals for a disabled destination, even with enough balance', async () => {
    api.get.mockResolvedValue({
      ...response,
      destination: { ...response.destination, status: 'DISABLED' },
    })
    render(<SpecialistEarningsManager />)
    expect(
      await screen.findByRole('button', { name: 'Rút tiền' }),
    ).toBeDisabled()
    expect(screen.getByText('Đã vô hiệu hóa')).toBeInTheDocument()
    expect(screen.queryByText('Đã xác minh')).not.toBeInTheDocument()
  })

  it('retains displayed balances on refresh failure and blocks stale mutations', async () => {
    const user = userEvent.setup()
    render(<SpecialistEarningsManager />)
    await screen.findByRole('button', { name: 'Rút tiền' })
    api.get.mockRejectedValueOnce(new Error('offline'))
    await user.click(screen.getByRole('button', { name: 'Làm mới' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'lần tải thành công gần nhất',
    )
    expect(screen.getAllByText(/210\.000/).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Rút tiền' })).toBeDisabled()
  })

  it('clears protected earnings and destination after access revocation', async () => {
    const user = userEvent.setup()
    render(<SpecialistEarningsManager />)
    await screen.findByRole('button', { name: 'Rút tiền' })
    api.get.mockRejectedValueOnce(
      new ApiError({ status: 403, code: 'FORBIDDEN', message: 'denied' }),
    )
    await user.click(screen.getByRole('button', { name: 'Làm mới' }))
    await screen.findByText(
      'Tài khoản hiện tại chưa có quyền quản lý thu nhập.',
    )
    expect(screen.queryByText('•••• 6789')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Rút tiền' }),
    ).not.toBeInTheDocument()
  })
})
