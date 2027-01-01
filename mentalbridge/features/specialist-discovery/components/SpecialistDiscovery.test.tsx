import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FeedbackProvider } from '@/components/ui/FeedbackProvider'
import { ApiError } from '@/lib/api/api-error'
import SpecialistDiscovery from './SpecialistDiscovery'

const discoveryClient = vi.hoisted(() => ({
  list: vi.fn(),
  detail: vi.fn(),
  badges: vi.fn(),
}))
const appointmentClient = vi.hoisted(() => ({ request: vi.fn() }))
const creditsClient = vi.hoisted(() => ({ get: vi.fn() }))
const communityApi = vi.hoisted(() => ({ getCommunityAvatars: vi.fn() }))
const mamAssist = vi.hoisted(() => ({
  askHelp: null as (() => void) | null,
  askBook: null as (() => void) | null,
}))

vi.mock('@/features/mam/assist/use-specialist-assist', () => ({
  useSpecialistAssist: () => mamAssist,
}))

vi.mock('../api/browser-client', () => ({
  specialistDiscoveryBrowserClient: discoveryClient,
}))
vi.mock('@/features/appointments/api/browser-client', () => ({
  appointmentBrowserClient: appointmentClient,
}))
vi.mock('@/features/community/api/browser-community', () => communityApi)
vi.mock('@/features/service-credits/api/browser-client', () => ({
  browserServiceCredits: creditsClient,
}))

const item = {
  specialistAccountId: '9e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
  displayName: 'Chuyên gia An',
  bio: 'Đồng hành trực tuyến bằng phương pháp hỗ trợ phi lâm sàng.',
  supportAreas: ['ANXIETY_SYMPTOMS'],
  languages: ['vi'],
  yearsOfExperience: 6,
  timezone: 'Asia/Ho_Chi_Minh',
  ratingAggregate: null,
  explanation: {
    compatibility: 'MATCHED',
    languageMatched: true,
    hasSelectableSlot: true,
    earliestSelectableStartAt: '2099-01-02T02:00:00Z',
    timezoneMatch: 'EXACT',
    timezoneOffsetDistanceMinutes: 0,
    ratingTieBreakerApplied: false,
    codes: ['SCREENED_SUPPORT_AREA_MATCH', 'SELECTABLE_SLOT_AVAILABLE'],
  },
  selectableSlots: [
    {
      id: '43b7dbb4-021e-4c75-ae48-bfa7126c7256',
      specialistAccountId: '9e3a8903-3d31-48d0-bf1a-4d81bbcef4b8',
      startAt: '2099-01-02T02:00:00Z',
      endAt: '2099-01-02T03:00:00Z',
      timezone: 'Asia/Ho_Chi_Minh',
      modality: 'IN_APP_CHAT',
      version: 2,
    },
  ],
} as const

function page(packageCode: 'FREE' | 'PLUS' | 'PREMIUM') {
  return {
    items: [item],
    count: 1,
    nextCursor: null,
    rankingPolicyVersion: 'specialist-discovery-v2' as const,
    generatedAt: '2099-01-01T00:00:00Z',
    contextState: 'APPLIED' as const,
    packageCode,
    bookingHandoff:
      packageCode === 'FREE'
        ? ('BROWSE_ONLY' as const)
        : ('BOOKING_POLICY_CHECK_REQUIRED' as const),
    videoEnabled: false,
  }
}

function renderDiscovery() {
  return render(
    <FeedbackProvider>
      <SpecialistDiscovery />
    </FeedbackProvider>,
  )
}

describe('SpecialistDiscovery', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/specialists')
    discoveryClient.list.mockReset()
    discoveryClient.detail.mockReset().mockResolvedValue(item)
    discoveryClient.badges.mockReset().mockResolvedValue([])
    appointmentClient.request.mockReset()
    communityApi.getCommunityAvatars.mockReset().mockResolvedValue([])
    mamAssist.askHelp = null
    mamAssist.askBook = null
    creditsClient.get
      .mockReset()
      .mockResolvedValue({ balance: { available: 2 } })
  })

  it('applies the selected support-area filters to discovery without a language filter', async () => {
    const user = userEvent.setup()
    discoveryClient.list.mockResolvedValue(page('FREE'))
    renderDiscovery()
    await screen.findByRole('heading', { name: 'Chuyên gia An' })

    await user.click(
      screen.getByRole('button', { name: /Lo âu & Căng thẳng/i }),
    )
    await waitFor(() =>
      expect(discoveryClient.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ supportArea: 'ANXIETY_SYMPTOMS' }),
      ),
    )

    expect(
      screen.queryByRole('combobox', { name: /ngôn ngữ/i }),
    ).not.toBeInTheDocument()
  })

  it('allows Free users to browse real details and slots without booking', async () => {
    const user = userEvent.setup()
    discoveryClient.list.mockResolvedValue(page('FREE'))
    renderDiscovery()
    expect(
      await screen.findByRole('heading', { name: 'Chuyên gia An' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Video · sắp có' }),
    ).toBeDisabled()
    expect(screen.getByText('Bạn đang dùng gói Miễn phí.')).toBeInTheDocument()
    expect(screen.queryByText('Free')).not.toBeInTheDocument()
    expect(screen.getByText(item.bio)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hồ sơ' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText(item.bio)).toBeInTheDocument()
    expect(
      within(dialog).getByRole('link', { name: 'Xem quyền lợi các gói' }),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('tab', { name: 'Lịch trống' }))
    expect(within(dialog).getByRole('radio')).toBeInTheDocument()
    expect(appointmentClient.request).not.toHaveBeenCalled()
  })

  it('says verified documents failed to load instead of hiding them, and retries', async () => {
    const user = userEvent.setup()
    discoveryClient.badges
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce([{ title: 'Chứng chỉ hành nghề' }] as never)
    discoveryClient.list.mockResolvedValue(page('FREE'))
    renderDiscovery()
    await screen.findByRole('heading', { name: 'Chuyên gia An' })
    await user.click(screen.getByRole('button', { name: 'Hồ sơ' }))
    const dialog = await screen.findByRole('dialog')
    expect(
      await within(dialog).findByText('Chưa tải được giấy tờ đã xác minh.'),
    ).toBeInTheDocument()
    expect(within(dialog).queryByText('Giấy tờ đã xác minh')).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Thử lại' }))
    expect(
      await within(dialog).findByText('Chứng chỉ hành nghề'),
    ).toBeInTheDocument()
    expect(
      within(dialog).queryByText('Chưa tải được giấy tờ đã xác minh.'),
    ).toBeNull()
  })

  it('shows a specialist photo from one avatar lookup per page', async () => {
    discoveryClient.list.mockResolvedValue(page('PLUS'))
    communityApi.getCommunityAvatars.mockResolvedValue([
      {
        accountId: item.specialistAccountId,
        avatarPreset: null,
        avatarImage: {
          mediaId: '22222222-2222-4222-8222-222222222222',
          url: 'https://cdn.example.test/an.webp',
          width: 96,
          height: 96,
        },
      },
    ])
    renderDiscovery()

    const card = (
      await screen.findByRole('heading', { name: item.displayName })
    ).closest('article')!
    await waitFor(() =>
      expect(card.querySelector('img')).toHaveAttribute(
        'src',
        'https://cdn.example.test/an.webp',
      ),
    )
    expect(communityApi.getCommunityAvatars).toHaveBeenCalledTimes(1)
    expect(communityApi.getCommunityAvatars).toHaveBeenCalledWith([
      item.specialistAccountId,
    ])
  })

  it('writes the card rating in vi-VN with a hidden star and a spoken label', async () => {
    discoveryClient.list.mockResolvedValue({
      ...page('PLUS'),
      items: [
        { ...item, ratingAggregate: { averageRating: 4.4, ratingCount: 12 } },
      ],
    })
    renderDiscovery()

    const card = (
      await screen.findByRole('heading', { name: item.displayName })
    ).closest('article')!
    expect(within(card).getByText('4,4 · 12 đánh giá')).toBeInTheDocument()
    expect(within(card).getByText('Điểm:')).toHaveClass('sr-only')
    expect(card.querySelector('svg.lucide-star')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
  })

  it('keeps initials when the avatar lookup fails', async () => {
    discoveryClient.list.mockResolvedValue(page('PLUS'))
    communityApi.getCommunityAvatars.mockRejectedValue(new Error('down'))
    renderDiscovery()

    const card = (
      await screen.findByRole('heading', { name: item.displayName })
    ).closest('article')!
    await waitFor(() =>
      expect(communityApi.getCommunityAvatars).toHaveBeenCalled(),
    )
    expect(card.querySelector('img')).toBeNull()
    expect(within(card).getByText('GA')).toBeInTheDocument()
  })

  it('opens the slots of the specialist named by a rebook link', async () => {
    discoveryClient.list.mockResolvedValue(page('PLUS'))
    render(
      <FeedbackProvider>
        <SpecialistDiscovery openSpecialistId={item.specialistAccountId} />
      </FeedbackProvider>,
    )

    const dialog = await screen.findByRole('dialog')
    expect(
      await within(dialog).findByRole('tab', {
        name: 'Lịch trống',
        selected: true,
      }),
    ).toBeInTheDocument()
    expect(discoveryClient.detail).toHaveBeenCalledWith(
      item.specialistAccountId,
      expect.anything(),
    )
  })

  it('names the active filter when nothing matches', async () => {
    const user = userEvent.setup()
    discoveryClient.list.mockResolvedValue({
      ...page('PLUS'),
      items: [],
      count: 0,
    })
    renderDiscovery()
    await screen.findByText('Chưa có chuyên gia phù hợp')
    expect(
      screen.queryByText(/quay lại sau khi có hồ sơ được phê duyệt/),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Chat' }))

    expect(
      await screen.findByText(/Chưa có chuyên gia khớp với Chat./),
    ).toBeInTheDocument()
  })

  it('lets the user choose chat or video and books the chosen modality', async () => {
    const user = userEvent.setup()
    const video = {
      ...item.selectableSlots[0],
      id: '43b7dbb4-021e-4c75-ae48-bfa7126c7257',
      startAt: '2099-01-02T04:00:00Z',
      endAt: '2099-01-02T05:00:00Z',
      modality: 'IN_APP_VIDEO' as const,
    }
    const mixed = { ...item, selectableSlots: [item.selectableSlots[0], video] }
    discoveryClient.detail.mockResolvedValue(mixed)
    discoveryClient.list.mockResolvedValue({
      ...page('PLUS'),
      videoEnabled: true,
      items: [mixed],
    })
    appointmentClient.request.mockResolvedValue({ id: 'appointment-id' })
    renderDiscovery()
    await user.click(await screen.findByRole('button', { name: 'Lịch trống' }))
    const dialog = await screen.findByRole('dialog')
    const modality = within(dialog).getByRole('radiogroup', {
      name: 'Hình thức tư vấn',
    })
    const times = within(dialog).getByRole('radiogroup', {
      name: 'Khung giờ trống',
    })
    expect(within(times).getAllByRole('radio')).toHaveLength(2)
    await user.click(within(modality).getByRole('radio', { name: /Video/ }))
    const [onlyVideo] = within(times).getAllByRole('radio')
    expect(within(times).getAllByRole('radio')).toHaveLength(1)
    await user.click(onlyVideo)
    await user.click(within(dialog).getByRole('button', { name: 'Tiếp tục' }))
    await user.click(
      within(dialog).getByRole('button', { name: 'Xác nhận đặt lịch' }),
    )
    await waitFor(() =>
      expect(appointmentClient.request).toHaveBeenCalledWith(
        video.id,
        'IN_APP_VIDEO',
        expect.stringMatching(/^appointment-/),
      ),
    )
  })

  it('opens directly to slots and requests the exact selected time after confirmation', async () => {
    const user = userEvent.setup()
    discoveryClient.list.mockResolvedValue(page('PLUS'))
    appointmentClient.request.mockResolvedValue({ id: 'appointment-id' })
    renderDiscovery()
    await user.click(await screen.findByRole('button', { name: 'Lịch trống' }))
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByRole('tab', { name: 'Lịch trống' }),
    ).toHaveAttribute('aria-selected', 'true')
    await user.click(await within(dialog).findByRole('radio'))
    await user.click(within(dialog).getByRole('button', { name: 'Tiếp tục' }))
    expect(appointmentClient.request).not.toHaveBeenCalled()
    await user.click(
      within(dialog).getByRole('button', { name: 'Xác nhận đặt lịch' }),
    )
    await waitFor(() =>
      expect(appointmentClient.request).toHaveBeenCalledWith(
        item.selectableSlots[0].id,
        'IN_APP_CHAT',
        expect.stringMatching(/^appointment-/),
      ),
    )
    expect(
      await within(dialog).findByText('Đã gửi yêu cầu đặt lịch'),
    ).toBeInTheDocument()
    expect(screen.getByText('Lịch hẹn sắp tới')).toBeInTheDocument()
  })

  it('retains a stale time for explicit retry after a booking conflict', async () => {
    const user = userEvent.setup()
    discoveryClient.list.mockResolvedValue(page('PREMIUM'))
    appointmentClient.request.mockRejectedValue(
      new ApiError({
        message: 'Slot changed.',
        code: 'APPOINTMENT_SLOT_STALE',
        status: 409,
      }),
    )
    renderDiscovery()
    await user.click(await screen.findByRole('button', { name: 'Lịch trống' }))
    const dialog = await screen.findByRole('dialog')
    const slot = await within(dialog).findByRole('radio')
    await user.click(slot)
    await user.click(within(dialog).getByRole('button', { name: 'Tiếp tục' }))
    await user.click(
      within(dialog).getByRole('button', { name: 'Xác nhận đặt lịch' }),
    )
    expect(
      await within(dialog).findByText(
        'Khung giờ này đã thay đổi. Hãy tải lại và chọn giờ khác.',
      ),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Quay lại' }))
    expect(slot).toBeChecked()
  })

  it('refreshes authoritative slots when the user returns from the specialist tab', async () => {
    discoveryClient.list
      .mockResolvedValueOnce({ ...page('PLUS'), items: [], count: 0 })
      .mockResolvedValue(page('PLUS'))

    renderDiscovery()
    await screen.findByText('Chưa có chuyên gia phù hợp')
    fireEvent(window, new Event('focus'))

    expect(
      await screen.findByRole('heading', { name: 'Chuyên gia An' }),
    ).toBeInTheDocument()
  })

  it.each([
    [
      'MATCHED',
      'Có lĩnh vực hỗ trợ trùng với gợi ý sau bài sàng lọc bạn đã chọn dùng.',
    ],
    [
      'NOT_MATCHED',
      'Chưa có lĩnh vực hỗ trợ trùng với gợi ý sau bài sàng lọc.',
    ],
    [
      'UNAVAILABLE',
      'Hiện chưa thể dùng gợi ý sau bài sàng lọc; các tiêu chí còn lại vẫn được áp dụng.',
    ],
    ['NEUTRAL', 'Thứ tự chung không sử dụng nội dung bài sàng lọc.'],
  ] as const)(
    'explains why a %s profile appears without inventing clinical claims',
    async (compatibility, message) => {
      const user = userEvent.setup()
      const explained = {
        ...item,
        explanation: {
          ...item.explanation,
          compatibility,
          ratingTieBreakerApplied: true,
        },
      }
      discoveryClient.list.mockResolvedValue(page('PLUS'))
      discoveryClient.detail.mockResolvedValue(explained)
      renderDiscovery()
      await user.click(await screen.findByRole('button', { name: 'Hồ sơ' }))
      const why = await within(await screen.findByRole('dialog')).findByRole(
        'region',
        { name: 'Vì sao hồ sơ này xuất hiện?' },
      )
      expect(
        within(why)
          .getAllByRole('listitem')
          .map((entry) => entry.textContent),
      ).toEqual([
        message,
        'Có khung giờ 60 phút đang chọn được.',
        'Điểm đánh giá chỉ được dùng để phân định khi các yếu tố chính bằng nhau.',
      ])
    },
  )

  it('re-reads a stale zero balance on return so booking is no longer blocked', async () => {
    const user = userEvent.setup()
    discoveryClient.list.mockResolvedValue(page('PLUS'))
    creditsClient.get.mockResolvedValue({ balance: { available: 0 } })
    renderDiscovery()
    await user.click(await screen.findByRole('button', { name: 'Hồ sơ' }))
    const dialog = await screen.findByRole('dialog')
    await waitFor(() =>
      expect(
        within(dialog).getByRole('button', { name: 'Đặt lịch gần nhất' }),
      ).toBeDisabled(),
    )

    creditsClient.get.mockResolvedValue({ balance: { available: 1 } })
    fireEvent(window, new Event('focus'))

    await waitFor(() =>
      expect(
        within(dialog).getByRole('button', { name: 'Đặt lịch gần nhất' }),
      ).toBeEnabled(),
    )
    expect(within(dialog).getByText(/1 buổi khả dụng/)).toBeInTheDocument()
  })

  it('keeps the newest balance when an older zero read finishes last', async () => {
    const user = userEvent.setup()
    discoveryClient.list.mockResolvedValue(page('PLUS'))
    let finishOlder: (value: unknown) => void = () => {}
    creditsClient.get
      .mockResolvedValueOnce({ balance: { available: 0 } })
      .mockImplementationOnce(
        () => new Promise((resolve) => (finishOlder = resolve)),
      )
      .mockResolvedValue({ balance: { available: 1 } })
    renderDiscovery()
    // Opening the profile starts a read that is still pending (the older one).
    await user.click(await screen.findByRole('button', { name: 'Hồ sơ' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent(window, new Event('focus'))
    await waitFor(() =>
      expect(
        within(dialog).getByRole('button', { name: 'Đặt lịch gần nhất' }),
      ).toBeEnabled(),
    )

    await act(async () => finishOlder({ balance: { available: 0 } }))

    expect(
      within(dialog).getByRole('button', { name: 'Đặt lịch gần nhất' }),
    ).toBeEnabled()
    expect(within(dialog).getByText(/1 buổi khả dụng/)).toBeInTheDocument()
  })

  describe('booking reason card', () => {
    const full = {
      balance: { available: 2 },
      reservationCapacity: { active: 2, maximum: 2, remaining: 0 },
    }

    async function openSlots(packageCode: 'PLUS' | 'FREE' = 'PLUS') {
      const user = userEvent.setup()
      discoveryClient.list.mockResolvedValue(page(packageCode))
      renderDiscovery()
      await user.click(
        await screen.findByRole('button', { name: 'Lịch trống' }),
      )
      return { user, dialog: await screen.findByRole('dialog') }
    }

    it('explains a full reservation capacity and blocks the slot step', async () => {
      creditsClient.get.mockResolvedValue(full)
      const { user, dialog } = await openSlots()
      await user.click(await within(dialog).findByRole('radio'))

      const notice = await within(dialog).findByRole('status')
      expect(notice).toHaveTextContent(
        'Bạn đang giữ 2/2 lịch hẹn của gói. Hãy hủy một lịch đang chờ hoặc chờ phiên diễn ra để đặt thêm.',
      )
      expect(
        within(notice).getByRole('link', { name: 'Xem lịch hẹn' }),
      ).toHaveAttribute('href', '/appointments')
      expect(
        within(dialog).getByRole('button', { name: 'Tiếp tục' }),
      ).toBeDisabled()
    })

    it('blocks the nearest-slot shortcut when capacity is full', async () => {
      creditsClient.get.mockResolvedValue(full)
      discoveryClient.list.mockResolvedValue(page('PLUS'))
      renderDiscovery()
      await userEvent
        .setup()
        .click(await screen.findByRole('button', { name: 'Hồ sơ' }))
      const dialog = await screen.findByRole('dialog')
      await within(dialog).findByText(/Bạn đang giữ 2\/2 lịch hẹn/)
      expect(
        within(dialog).getByRole('button', { name: 'Đặt lịch gần nhất' }),
      ).toBeDisabled()
    })

    it('explains an exhausted credit balance with a package link', async () => {
      creditsClient.get.mockResolvedValue({
        balance: { available: 0 },
        reservationCapacity: { active: 0, maximum: 2, remaining: 2 },
      })
      const { dialog } = await openSlots()

      const notice = await within(dialog).findByRole('status')
      expect(notice).toHaveTextContent('Bạn đã dùng hết buổi tư vấn.')
      expect(
        within(notice).getByRole('link', { name: 'Xem gói dịch vụ' }),
      ).toHaveAttribute('href', '/subscription')
    })

    it('shows no reason card while booking is open', async () => {
      creditsClient.get.mockResolvedValue({
        balance: { available: 2 },
        reservationCapacity: { active: 1, maximum: 2, remaining: 1 },
      })
      const { user, dialog } = await openSlots()
      await user.click(await within(dialog).findByRole('radio'))
      expect(within(dialog).queryByRole('status')).not.toBeInTheDocument()
      expect(
        within(dialog).getByRole('button', { name: 'Tiếp tục' }),
      ).toBeEnabled()
    })

    it('renders one notice per view and clears a 409 card after a refetch', async () => {
      creditsClient.get.mockResolvedValue({
        balance: { available: 2 },
        reservationCapacity: { active: 1, maximum: 2, remaining: 1 },
      })
      appointmentClient.request.mockRejectedValue(
        new ApiError({
          message: 'limit',
          code: 'APPOINTMENT_RESERVATION_LIMIT_REACHED',
          status: 409,
        }),
      )
      const { user, dialog } = await openSlots()
      await user.click(await within(dialog).findByRole('radio'))
      await user.click(within(dialog).getByRole('button', { name: 'Tiếp tục' }))
      await user.click(
        within(dialog).getByRole('button', { name: 'Xác nhận đặt lịch' }),
      )
      expect(await within(dialog).findAllByRole('status')).toHaveLength(1)

      creditsClient.get.mockResolvedValue({
        balance: { available: 2 },
        reservationCapacity: { active: 1, maximum: 2, remaining: 1 },
      })
      fireEvent(window, new Event('focus'))
      await waitFor(() =>
        expect(within(dialog).queryByRole('status')).not.toBeInTheDocument(),
      )
      expect(
        within(dialog).getByRole('button', { name: 'Xác nhận đặt lịch' }),
      ).toBeEnabled()
    })

    it('maps a submit-time reservation limit 409 to the same card', async () => {
      creditsClient.get.mockResolvedValue({
        balance: { available: 2 },
        reservationCapacity: { active: 1, maximum: 2, remaining: 1 },
      })
      appointmentClient.request.mockRejectedValue(
        new ApiError({
          message: 'limit',
          code: 'APPOINTMENT_RESERVATION_LIMIT_REACHED',
          status: 409,
        }),
      )
      const { user, dialog } = await openSlots()
      await user.click(await within(dialog).findByRole('radio'))
      await user.click(within(dialog).getByRole('button', { name: 'Tiếp tục' }))
      await user.click(
        within(dialog).getByRole('button', { name: 'Xác nhận đặt lịch' }),
      )

      const notice = await within(dialog).findByRole('status')
      expect(notice).toHaveTextContent('Bạn đã đạt giới hạn lịch hẹn đang giữ')
      expect(
        within(notice).getByRole('link', { name: 'Xem lịch hẹn' }),
      ).toBeInTheDocument()
      expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()
      expect(
        within(dialog).getByRole('button', { name: 'Xác nhận đặt lịch' }),
      ).toBeDisabled()
    })
  })

  it('uses the enabled backend video capability for discovery filtering', async () => {
    const user = userEvent.setup()
    discoveryClient.list.mockResolvedValue({
      ...page('PLUS'),
      videoEnabled: true,
    })

    renderDiscovery()
    const video = await screen.findByRole('button', { name: /^Video$/ })
    expect(video).toBeEnabled()
    await user.click(video)

    await waitFor(() =>
      expect(discoveryClient.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ modality: 'IN_APP_VIDEO' }),
      ),
    )
  })

  it('retains the originating PlanAction only after the user explicitly books', async () => {
    const user = userEvent.setup()
    const actionId = '20000000-0000-4000-8000-000000000643'
    window.history.replaceState({}, '', `/specialists?planActionId=${actionId}`)
    discoveryClient.list.mockResolvedValue(page('PLUS'))
    appointmentClient.request.mockResolvedValue({ id: 'appointment-id' })

    renderDiscovery()
    await user.click(await screen.findByRole('button', { name: 'Lịch trống' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(await within(dialog).findByRole('radio'))
    await user.click(within(dialog).getByRole('button', { name: 'Tiếp tục' }))
    expect(appointmentClient.request).not.toHaveBeenCalled()
    await user.click(
      within(dialog).getByRole('button', { name: 'Xác nhận đặt lịch' }),
    )

    await waitFor(() =>
      expect(appointmentClient.request).toHaveBeenCalledWith(
        item.selectableSlots[0].id,
        'IN_APP_CHAT',
        expect.stringMatching(/^appointment-/),
        undefined,
        undefined,
        actionId,
      ),
    )
  })

  it('links back to the originating support guide', async () => {
    const guideId = '30000000-0000-4000-8000-000000000668'
    discoveryClient.list.mockResolvedValue(page('PLUS'))
    render(
      <FeedbackProvider>
        <SpecialistDiscovery returnSupportGuideId={guideId} />
      </FeedbackProvider>,
    )

    expect(
      await screen.findByRole('link', { name: 'Quay lại gợi ý hỗ trợ' }),
    ).toHaveAttribute('href', `/support-guides/${guideId}`)
  })

  it('keeps approved profiles visible without slots and opens their detail without enabling booking', async () => {
    const user = userEvent.setup()
    const noSlots = {
      ...item,
      selectableSlots: [],
      explanation: {
        ...item.explanation,
        hasSelectableSlot: false,
        earliestSelectableStartAt: null,
        codes: ['NO_SELECTABLE_SLOT'],
      },
    }
    discoveryClient.list.mockResolvedValue({
      ...page('PLUS'),
      items: [noSlots],
    })
    discoveryClient.detail.mockResolvedValue(noSlots)
    renderDiscovery()

    expect(
      await screen.findByRole('heading', { name: 'Chuyên gia An' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hồ sơ' }))
    const dialog = await screen.findByRole('dialog')
    expect(
      await within(dialog).findByRole('button', { name: 'Đặt lịch gần nhất' }),
    ).toBeDisabled()
    await user.click(within(dialog).getByRole('tab', { name: 'Lịch trống' }))
    expect(
      await within(dialog).findByText('Hiện chưa có lịch trống'),
    ).toBeInTheDocument()
    expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument()
    expect(appointmentClient.request).not.toHaveBeenCalled()
  })

  it('renders empty discovery without inventing specialists or slots', async () => {
    discoveryClient.list.mockResolvedValue({
      ...page('PLUS'),
      items: [],
      count: 0,
    })
    renderDiscovery()

    expect(
      await screen.findByText('Chưa có chuyên gia phù hợp'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
    expect(screen.getByText(/^0 chuyên gia đã duyệt/)).toBeInTheDocument()
    expect(screen.queryByTestId('featured-specialist')).toBeNull()
  })

  it('shows a retry state when discovery is unavailable', async () => {
    const user = userEvent.setup()
    discoveryClient.list
      .mockRejectedValueOnce(
        new ApiError({ message: 'Down', code: 'UNAVAILABLE', status: 503 }),
      )
      .mockResolvedValue(page('PLUS'))
    renderDiscovery()

    const alert = await screen.findByRole('alert')
    await user.click(within(alert).getByRole('button', { name: 'Thử lại' }))
    expect(
      await screen.findByRole('heading', { name: 'Chuyên gia An' }),
    ).toBeInTheDocument()
  })

  it('filters the loaded list from the topbar search event', async () => {
    discoveryClient.list.mockResolvedValue(page('PLUS'))
    renderDiscovery()
    expect(
      await screen.findByRole('heading', { name: 'Chuyên gia An' }),
    ).toBeInTheDocument()
    act(() =>
      window.dispatchEvent(
        new CustomEvent('mentalbridge:specialist-search', {
          detail: 'không tồn tại',
        }),
      ),
    )
    expect(
      await screen.findByText('Chưa có chuyên gia phù hợp'),
    ).toBeInTheDocument()
  })

  describe('featured specialist and layout', () => {
    const second = {
      ...item,
      specialistAccountId: '5c1f6a0e-7a52-4a7e-9d0e-2b6a0f4a9c11',
      displayName: 'Chuyên gia Bình',
      bio: 'Lắng nghe không phán xét.',
      supportAreas: ['ANXIETY_SYMPTOMS', 'DEPRESSIVE_SYMPTOMS'],
      ratingAggregate: { averageRating: 4.75, ratingCount: 23 },
      selectableSlots: [
        '2099-01-04T02:00:00Z',
        '2099-01-03T02:00:00Z',
        '2099-01-05T02:00:00Z',
        '2099-01-06T02:00:00Z',
      ].map((startAt, index) => ({
        ...item.selectableSlots[0],
        id: `b0b0b0b0-0000-4000-8000-00000000000${index}`,
        specialistAccountId: '5c1f6a0e-7a52-4a7e-9d0e-2b6a0f4a9c11',
        startAt,
        endAt: startAt.replace('T02', 'T03'),
      })),
    }
    const noSlots = {
      ...item,
      specialistAccountId: '7d2e1c3b-1111-4222-8333-444455556666',
      displayName: 'Chuyên gia Cúc',
      selectableSlots: [],
      explanation: { ...item.explanation, earliestSelectableStartAt: null },
    }

    function twoSpecialists() {
      discoveryClient.list.mockResolvedValue({
        ...page('PLUS'),
        items: [noSlots, second],
        count: 2,
      })
      discoveryClient.detail.mockResolvedValue(second)
    }

    it('features the first bookable specialist with real slots and rating, and keeps the rest in the grid', async () => {
      twoSpecialists()
      renderDiscovery()

      const hero = await screen.findByTestId('featured-specialist')
      expect(
        within(hero).getByRole('heading', { name: 'Chuyên gia Bình' }),
      ).toBeInTheDocument()
      expect(within(hero).getByText('4,8 · 23 đánh giá')).toBeInTheDocument()
      expect(
        within(hero).getByText('Lo âu · Khí sắc và trầm buồn'),
      ).toBeInTheDocument()
      // Up to three chips, earliest first, no invented times.
      const chips = within(hero)
        .getAllByRole('button')
        .filter((button) =>
          /^(Hôm nay|Ngày mai|T|CN|Th)/.test(button.textContent ?? ''),
        )
      expect(chips).toHaveLength(3)
      expect(
        within(hero).getByText(/Chọn nhanh lịch trống gần nhất/),
      ).toBeInTheDocument()

      const cards = screen.getAllByRole('article')
      expect(cards).toHaveLength(1)
      expect(
        within(cards[0]).getByRole('heading', { name: 'Chuyên gia Cúc' }),
      ).toBeInTheDocument()
      expect(
        within(cards[0]).getByText('Chưa có lịch trống'),
      ).toBeInTheDocument()
      expect(within(cards[0]).getByText('Chưa có đánh giá')).toBeInTheDocument()
      expect(screen.getByText('1 hồ sơ khác')).toBeInTheDocument()
    })

    it('opens the booking dialog on slots with the chosen hero time selected', async () => {
      const user = userEvent.setup()
      twoSpecialists()
      renderDiscovery()
      const hero = await screen.findByTestId('featured-specialist')
      const earliest = within(hero).getAllByRole('button')[0]
      expect(earliest).toHaveTextContent(/09:00/)
      await user.click(
        within(hero).getByRole('button', { name: 'Đặt lịch ngay' }),
      )
      const dialog = await screen.findByRole('dialog')
      expect(
        await within(dialog).findByRole('tab', {
          name: 'Lịch trống',
          selected: true,
        }),
      ).toBeInTheDocument()
      expect(discoveryClient.detail).toHaveBeenCalledWith(
        second.specialistAccountId,
        expect.anything(),
      )
    })

    it('preselects the slot chip that was clicked', async () => {
      const user = userEvent.setup()
      twoSpecialists()
      renderDiscovery()
      const hero = await screen.findByTestId('featured-specialist')
      // Second chip (not the default first slot); weekday text differs across ICU builds.
      const chip = within(hero).getAllByRole('button', { name: / với / })[1]
      await user.click(chip)
      const dialog = await screen.findByRole('dialog')
      const radios = await within(dialog).findAllByRole('radio')
      expect(
        radios.filter((radio) => (radio as HTMLInputElement).checked),
      ).toHaveLength(1)
    })

    it('the helper card applies a topic filter, and list view drops hero and helper', async () => {
      const user = userEvent.setup()
      twoSpecialists()
      renderDiscovery()
      await screen.findByTestId('featured-specialist')
      await user.click(
        screen.getByRole('button', { name: /Lo âu, suy nghĩ nhiều/ }),
      )
      await waitFor(() =>
        expect(discoveryClient.list).toHaveBeenLastCalledWith(
          expect.objectContaining({ supportArea: 'ANXIETY_SYMPTOMS' }),
        ),
      )

      await user.click(
        screen.getByRole('button', { name: 'Xem dạng danh sách' }),
      )
      expect(screen.queryByTestId('featured-specialist')).toBeNull()
      expect(screen.queryByLabelText('Gợi ý chọn chuyên gia nhanh')).toBeNull()
      expect(screen.getAllByRole('article')).toHaveLength(2)
    })

    it('searching hides the hero and matches names', async () => {
      const user = userEvent.setup()
      twoSpecialists()
      renderDiscovery()
      await screen.findByTestId('featured-specialist')
      await user.type(
        screen.getByRole('searchbox', {
          name: 'Tìm trong danh sách chuyên gia',
        }),
        'Cúc',
      )
      expect(screen.queryByTestId('featured-specialist')).toBeNull()
      expect(screen.getAllByRole('article')).toHaveLength(1)
      expect(
        screen.getByRole('heading', { name: 'Chuyên gia Cúc' }),
      ).toBeInTheDocument()
    })

    it('shows no hero when no specialist can be booked', async () => {
      discoveryClient.list.mockResolvedValue({
        ...page('PLUS'),
        items: [
          noSlots,
          {
            ...noSlots,
            specialistAccountId: '7d2e1c3b-1111-4222-8333-444455557777',
            displayName: 'Chuyên gia Dung',
          },
        ],
        count: 2,
      })
      renderDiscovery()
      await screen.findByRole('heading', { name: 'Chuyên gia Cúc' })
      expect(screen.queryByTestId('featured-specialist')).toBeNull()
      expect(screen.getAllByRole('article')).toHaveLength(2)
    })
  })

  describe('Mầm assist', () => {
    it('shows the header button only when Mầm can be asked, and runs the ask', async () => {
      const user = userEvent.setup()
      discoveryClient.list.mockResolvedValue(page('PLUS'))
      const { unmount } = renderDiscovery()
      await screen.findByRole('heading', { name: 'Chuyên gia An' })
      expect(screen.queryByRole('button', { name: 'Nhờ Mầm giúp' })).toBeNull()
      unmount()

      mamAssist.askHelp = vi.fn()
      renderDiscovery()
      await user.click(
        await screen.findByRole('button', { name: 'Nhờ Mầm giúp' }),
      )
      expect(mamAssist.askHelp).toHaveBeenCalledTimes(1)
    })

    it('starts the booking ask once when arriving from the plan', async () => {
      discoveryClient.list.mockResolvedValue(page('PLUS'))
      mamAssist.askBook = vi.fn()
      render(
        <FeedbackProvider>
          <SpecialistDiscovery askBook />
        </FeedbackProvider>,
      )
      await screen.findByRole('heading', { name: 'Chuyên gia An' })
      expect(mamAssist.askBook).toHaveBeenCalledTimes(1)
    })
  })

  it('does not append an older page to a list refreshed in the meantime', async () => {
    const user = userEvent.setup()
    let arrive: (value: unknown) => void = () => {}
    discoveryClient.list
      .mockResolvedValueOnce({ ...page('FREE'), nextCursor: 'c2' })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            arrive = resolve
          }),
      )
      .mockResolvedValue({ ...page('FREE'), nextCursor: 'c2' })
    renderDiscovery()
    await screen.findByRole('heading', { name: 'Chuyên gia An' })

    await user.click(screen.getByRole('button', { name: /Xem thêm/ }))
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await waitFor(() => expect(discoveryClient.list).toHaveBeenCalledTimes(3))
    await act(async () =>
      arrive({
        ...page('FREE'),
        items: [{ ...item, specialistAccountId: 'x', displayName: 'Cũ' }],
      }),
    )

    expect(
      screen.queryByRole('heading', { name: 'Cũ' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Xem thêm/ })).toBeEnabled()
  })

  it('sends the same Idempotency-Key when booking is retried, even after reopening', async () => {
    const user = userEvent.setup()
    discoveryClient.list.mockResolvedValue(page('PREMIUM'))
    appointmentClient.request.mockRejectedValue(new Error('network'))
    renderDiscovery()

    const book = async () => {
      await user.click(
        await screen.findByRole('button', { name: 'Lịch trống' }),
      )
      const dialog = await screen.findByRole('dialog')
      await user.click(await within(dialog).findByRole('radio'))
      await user.click(within(dialog).getByRole('button', { name: 'Tiếp tục' }))
      await user.click(
        within(dialog).getByRole('button', { name: 'Xác nhận đặt lịch' }),
      )
      await within(dialog).findByText(
        'Không thể gửi yêu cầu đặt lịch. Vui lòng thử lại.',
      )
      await user.click(within(dialog).getByRole('button', { name: /Đóng/ }))
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      )
    }
    await book()
    await book()

    const [first, second] = appointmentClient.request.mock.calls
    expect(second[2]).toBe(first[2])
  })
})
