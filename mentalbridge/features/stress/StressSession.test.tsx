import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { StressSession } from './StressSession'
import { CALM_MS } from './StressSteps'

const mocks = vi.hoisted(() => ({
  createStressSession: vi.fn(),
  updateStressSession: vi.fn(),
  createCommitment: vi.fn(),
  patch: vi.fn(),
  dispatchMamEvent: vi.fn(),
  sessions: [] as unknown[],
  chapters: [] as unknown[],
}))

vi.mock('@/features/mam/MamDockSlot', () => ({
  useMamAccountId: () => 'acct-1',
}))
vi.mock('@/features/mam/mam-events', () => ({
  dispatchMamEvent: mocks.dispatchMamEvent,
}))
vi.mock('@/features/mam/use-companion-state', () => ({
  useCompanionState: () => ({
    state: { sessions: mocks.sessions, chapters: mocks.chapters },
    patch: mocks.patch,
    createStressSession: mocks.createStressSession,
    updateStressSession: mocks.updateStressSession,
    createCommitment: mocks.createCommitment,
  }),
}))

const VENT = 'chuyện riêng tư không được rời khỏi máy này'
const saved = {
  id: '30000000-0000-4000-8000-000000000001',
  localDate: '2026-12-07',
  before: 8,
  after: null,
  factors: [],
  tool: null,
  createdAt: '2026-12-07T01:00:00.000Z',
  updatedAt: '2026-12-07T01:00:00.000Z',
}

const user = () => userEvent.setup()
const level = (value: number) =>
  fireEvent.click(screen.getByLabelText(String(value), { selector: 'input' }))
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }))
// The calm timer reads the clock on every 200 ms tick: moving the clock is enough to spend its minute.
// Flush effects first so the timer has read its start time before the clock moves.
let now = 1_700_000_000_000
const skip = async (ms: number) => {
  await act(async () => {})
  now += ms
}

beforeEach(() => {
  now = 1_700_000_000_000
  vi.spyOn(Date, 'now').mockImplementation(() => now)
  mocks.sessions = []
  mocks.chapters = []
  mocks.patch.mockReset().mockResolvedValue({})
  mocks.createStressSession.mockReset().mockResolvedValue(saved)
  mocks.updateStressSession
    .mockReset()
    .mockImplementation(async (_id, body) => ({ ...saved, ...body }))
  mocks.createCommitment.mockReset().mockResolvedValue({ id: 'c-1' })
  mocks.dispatchMamEvent.mockReset()
})
afterEach(() => vi.restoreAllMocks())

async function toRemeasure(start = 8) {
  level(start)
  click('Tiếp')
  await screen.findByRole('heading', { name: /gõ hết ra đây/ })
  click('Bỏ qua')
  await screen.findByRole('heading', { name: /Cho cơ thể chậm lại/ })
  click('Bắt đầu 1 phút')
  await skip(CALM_MS + 400)
  await screen.findByRole('heading', { name: /việc nhỏ trong tầm tay/ })
  click('Để sau')
  await screen.findByRole('heading', { name: 'Giờ thì sao?' })
}

describe('StressSession', () => {
  it('runs the five steps and shows the change, saving only levels, factors and the tool', async () => {
    render(<StressSession initialTool={null} quick={false} />)
    expect(screen.getByText('1/5')).toBeInTheDocument()
    const next = screen.getByRole('button', { name: 'Tiếp' })
    expect(next).toBeDisabled()

    level(8)
    for (const label of ['Công việc', 'Học', 'Ngủ', 'Gia đình'])
      fireEvent.click(screen.getByRole('button', { name: label }))
    // The fourth chip does nothing.
    expect(screen.getByRole('button', { name: 'Gia đình' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Gia đình' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    click('Tiếp')
    expect(mocks.createStressSession).toHaveBeenCalledWith({
      localDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      before: 8,
      factors: ['work', 'study', 'sleep'],
    })

    await screen.findByRole('heading', { name: /gõ hết ra đây/ })
    expect(screen.getByText('2/5')).toBeInTheDocument()
    await user().type(screen.getByLabelText('Điều đang đè lên bạn'), VENT)
    click('Bỏ qua')

    await screen.findByRole('heading', { name: /Cho cơ thể chậm lại/ })
    click('Bắt đầu 1 phút')
    expect(await screen.findByText('Hít vào')).toBeInTheDocument()
    expect(screen.getByText(/còn 1:00|còn 0:5\d/)).toBeInTheDocument()
    await skip(CALM_MS + 400)

    await screen.findByRole('heading', { name: /việc nhỏ trong tầm tay/ })
    fireEvent.click(screen.getByLabelText('Đi bộ một vòng'))
    click('Hẹn với Mầm')
    expect(mocks.createCommitment).toHaveBeenCalledWith({
      kind: 'MOVE',
      minutes: 10,
      dueOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      source: 'SESSION',
    })

    await screen.findByRole('heading', { name: 'Giờ thì sao?' })
    level(5)
    click('Xem kết quả')
    await waitFor(() =>
      expect(screen.getByTestId('stress-figures')).toHaveTextContent('8 → 5'),
    )
    expect(screen.getByText('Nhẹ đi 3 bậc.')).toBeInTheDocument()
    expect(mocks.updateStressSession).toHaveBeenCalledWith(saved.id, {
      after: 5,
      tool: 'BREATHE',
    })
    await waitFor(() =>
      expect(mocks.dispatchMamEvent).toHaveBeenCalledWith({
        type: 'stress-done',
        change: 'LOWER',
      }),
    )
    expect(screen.queryByText(/chưa lưu được/)).toBeNull()
    expect(screen.queryByText(/quá sức/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute(
      'href',
      '/dashboard',
    )
    // The typed text is in no call to any save.
    for (const mock of Object.values(mocks))
      if ('mock' in mock)
        expect(JSON.stringify(mock.mock.calls)).not.toContain(VENT)
  })

  it('burns the vent: the text fades, the field empties and the flow moves on', async () => {
    render(<StressSession initialTool={null} quick={false} />)
    level(6)
    click('Tiếp')
    await screen.findByRole('heading', { name: /gõ hết ra đây/ })
    const field = screen.getByLabelText('Điều đang đè lên bạn')
    expect(screen.getByRole('button', { name: 'Đốt đi' })).toBeDisabled()
    await user().type(field, VENT)
    expect(
      screen.getByText('Chỉ nằm trên máy bạn. Bấm đốt là mất hẳn.'),
    ).toBeInTheDocument()

    click('Đốt đi')
    // While it burns the field is read-only and the lines drift in an aria-hidden layer.
    expect(field).toHaveAttribute('readonly')
    expect(screen.getByRole('button', { name: 'Đốt đi' })).toBeDisabled()

    await screen.findByRole('heading', { name: /Cho cơ thể chậm lại/ })
    expect(screen.queryByText(VENT)).toBeNull()
    expect(document.querySelector('textarea')).toBeNull()
  })

  it('quick mode skips the vent and the task, and starts the chosen tool at once', async () => {
    render(<StressSession initialTool="STRETCH" quick />)
    expect(screen.getByText('1/3')).toBeInTheDocument()
    level(7)
    click('Tiếp')
    expect(mocks.createStressSession).toHaveBeenCalledWith(
      expect.objectContaining({ before: 7, tool: 'STRETCH' }),
    )

    await screen.findByText('Nhún vai lên sát tai, rồi thả rơi xuống.')
    expect(screen.getByText('2/3')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Bắt đầu/ })).toBeNull()
    await skip(20_500)
    expect(
      // Real 200 ms ticks: give a loaded CI runner more than the default 1 s.
      await screen.findByText(
        'Nghiêng đầu sang trái, rồi sang phải, thật chậm.',
        {},
        { timeout: 3000 },
      ),
    ).toBeInTheDocument()
    click('Xong sớm')

    await screen.findByRole('heading', { name: 'Giờ thì sao?' })
    expect(screen.getByText('3/3')).toBeInTheDocument()
    level(6)
    click('Xem kết quả')
    await waitFor(() =>
      expect(mocks.updateStressSession).toHaveBeenCalledWith(saved.id, {
        after: 6,
        tool: 'STRETCH',
      }),
    )
  })

  it('says so inline when three lời hẹn are already open, and goes on', async () => {
    mocks.createCommitment.mockResolvedValue('COMMITMENT_LIMIT')
    render(<StressSession initialTool={null} quick={false} />)
    level(8)
    click('Tiếp')
    await screen.findByRole('heading', { name: /gõ hết ra đây/ })
    click('Bỏ qua')
    await screen.findByRole('heading', { name: /Cho cơ thể chậm lại/ })
    click('Bắt đầu 1 phút')
    await skip(CALM_MS + 400)
    await screen.findByRole('heading', { name: /việc nhỏ trong tầm tay/ })
    fireEvent.click(screen.getByLabelText('Nghỉ 10 phút thật sự'))
    click('Hẹn với Mầm')

    expect(
      await screen.findByText('Bạn đang có 3 lời hẹn rồi, để sau nha.'),
    ).toBeInTheDocument()
    click('Tiếp tục')
    await screen.findByRole('heading', { name: 'Giờ thì sao?' })
  })

  it('carries on when the session cannot be saved and says so once on the result', async () => {
    mocks.createStressSession.mockResolvedValue(null)
    render(<StressSession initialTool={null} quick={false} />)
    await toRemeasure()
    level(5)
    click('Xem kết quả')

    expect(await screen.findByTestId('stress-figures')).toHaveTextContent('8')
    expect(
      await screen.findByText('Lần này chưa lưu được.'),
    ).toBeInTheDocument()
    expect(mocks.updateStressSession).not.toHaveBeenCalled()
    expect(mocks.dispatchMamEvent).not.toHaveBeenCalled()
  })

  it('shows the way to people who help now, still and without a cheer, when it ends at 9 or more', async () => {
    render(<StressSession initialTool={null} quick={false} />)
    await toRemeasure()
    level(9)
    click('Xem kết quả')

    expect(
      await screen.findByText('Nếu đang quá sức, có người trực ngay bây giờ.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Tôi cần hỗ trợ ngay' }),
    ).toHaveAttribute('href', '/safety-directory')
    expect(screen.getByTestId('stress-figures')).toHaveTextContent('8 → 9')
    await waitFor(() => expect(mocks.updateStressSession).toHaveBeenCalled())
    // It rose, so Mầm comforts; she never cheers here.
    await waitFor(() =>
      expect(mocks.dispatchMamEvent).toHaveBeenCalledWith({
        type: 'stress-done',
        change: 'HIGHER',
      }),
    )
  })

  it('does not cheer a drop that still ends at 9 or more', async () => {
    mocks.createStressSession.mockResolvedValue({ ...saved, before: 10 })
    render(<StressSession initialTool={null} quick={false} />)
    level(10)
    click('Tiếp')
    await screen.findByRole('heading', { name: /gõ hết ra đây/ })
    click('Bỏ qua')
    await screen.findByRole('heading', { name: /Cho cơ thể chậm lại/ })
    click('Bắt đầu 1 phút')
    await skip(CALM_MS + 400)
    await screen.findByRole('heading', { name: /việc nhỏ trong tầm tay/ })
    click('Để sau')
    await screen.findByRole('heading', { name: 'Giờ thì sao?' })
    level(9)
    click('Xem kết quả')

    await screen.findByText('Nếu đang quá sức, có người trực ngay bây giờ.')
    await waitFor(() => expect(mocks.updateStressSession).toHaveBeenCalled())
    expect(mocks.dispatchMamEvent).not.toHaveBeenCalled()
  })

  it('treats a session that began at 10 as needing help even when it ends lower, with no offer and no cheer', async () => {
    render(<StressSession initialTool={null} quick={false} />)
    await toRemeasure(10)
    level(8)
    click('Xem kết quả')

    await screen.findByText('Nếu đang quá sức, có người trực ngay bây giờ.')
    expect(
      screen.getByRole('link', { name: 'Tôi cần hỗ trợ ngay' }),
    ).toBeInTheDocument()
    await waitFor(() => expect(mocks.updateStressSession).toHaveBeenCalled())
    expect(mocks.dispatchMamEvent).not.toHaveBeenCalled()
    expect(screen.queryByText('Đi cùng Mầm 7 ngày?')).toBeNull()
  })

  it('names a higher result plainly, offers Mầm, and shows the last session', async () => {
    mocks.sessions = [
      {
        ...saved,
        id: '30000000-0000-4000-8000-000000000002',
        before: 7,
        after: 4,
        tool: 'BREATHE',
      },
    ]
    render(<StressSession initialTool={null} quick={false} />)
    await toRemeasure()
    level(9)
    click('Xem kết quả')
    // 9 shows the help panel; use 8 to the same end for the plain line.
    await screen.findByText('Căng hơn lúc đầu. Mình nói tiếp với Mầm nhé?')
    expect(screen.getByRole('link', { name: 'Nói với Mầm' })).toHaveAttribute(
      'href',
      '/ai-companion',
    )
    expect(screen.getByText('Lần trước: 7 → 4 · Thở chậm')).toBeInTheDocument()
  })

  it('starts over from the result', async () => {
    render(<StressSession initialTool={null} quick={false} />)
    await toRemeasure()
    level(7)
    click('Xem kết quả')
    await screen.findByText('Nhẹ đi chút xíu.')
    click('Làm thêm một lần')

    await screen.findByRole('heading', { name: 'Giờ bạn đang căng cỡ nào?' })
    expect(screen.getByRole('button', { name: 'Tiếp' })).toBeDisabled()
    expect(screen.getByText('1/5')).toBeInTheDocument()
  })

  describe('the 7-day offer', () => {
    const toResult = async (after = 7) => {
      render(<StressSession initialTool={null} quick={false} />)
      await toRemeasure()
      level(after)
      click('Xem kết quả')
      await screen.findByRole('heading', { name: 'Đây là lần này của bạn.' })
    }
    const answerAll = async () => {
      const u = user()
      for (const [at, label] of [
        'Mọi lúc',
        'Hầu hết thời gian',
        'Hơn nửa thời gian',
        'Ít hơn nửa thời gian',
        'Thỉnh thoảng',
      ].entries()) {
        await screen.findByText(`Câu ${at + 1}/5`)
        await u.click(screen.getByLabelText(label))
      }
    }

    it('invites once, starts the chặng with the WHO-5 answers and confirms', async () => {
      await toResult()
      expect(screen.getByText('Đi cùng Mầm 7 ngày?')).toBeInTheDocument()
      click('Bắt đầu 7 ngày')
      await screen.findByRole('heading', { name: 'Trước khi bắt đầu' })
      await answerAll()
      await screen.findByRole('heading', { name: 'Chặng 7 ngày bắt đầu rồi.' })
      expect(mocks.patch).toHaveBeenCalledWith({
        chapter: {
          startedOn: expect.stringMatching(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/),
          kind: 'STRESS',
          who5Start: [5, 4, 3, 2, 1],
        },
      })
      expect(
        screen.getByRole('link', { name: 'Về trang chủ' }),
      ).toHaveAttribute('href', '/dashboard')
    })

    it('keeps the answers and offers a retry when saving fails', async () => {
      mocks.patch.mockResolvedValueOnce(null)
      await toResult()
      click('Bắt đầu 7 ngày')
      await answerAll()
      expect(
        await screen.findByText('Chưa lưu được, thử lại nhé.'),
      ).toBeInTheDocument()
      expect(screen.getByLabelText('Thỉnh thoảng')).toBeChecked()
      click('Thử lại')
      await screen.findByRole('heading', { name: 'Chặng 7 ngày bắt đầu rồi.' })
      expect(mocks.patch).toHaveBeenCalledTimes(2)
    })

    it('hides for this visit on "Để sau", without saving anything', async () => {
      await toResult()
      click('Để sau')
      expect(screen.queryByText('Đi cùng Mầm 7 ngày?')).toBeNull()
      expect(mocks.patch).not.toHaveBeenCalled()
    })

    it('is not offered when a chặng is already open', async () => {
      mocks.chapters = [
        { startedOn: new Date().toLocaleDateString('sv-SE'), kind: 'STRESS' },
      ]
      await toResult()
      expect(screen.queryByText('Đi cùng Mầm 7 ngày?')).toBeNull()
    })

    it('is not offered on the help result', async () => {
      await toResult(9)
      expect(
        screen.getByRole('link', { name: 'Tôi cần hỗ trợ ngay' }),
      ).toBeInTheDocument()
      expect(screen.queryByText('Đi cùng Mầm 7 ngày?')).toBeNull()
    })
  })
})
