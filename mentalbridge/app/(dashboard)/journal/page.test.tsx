import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { JournalMood } from '@/lib/journal/journal-contract'
import JournalPage from './page'

// MB-897: what Mầm is told about a confirmed save.
const mam = vi.hoisted(() => ({ dispatch: vi.fn() }))
// Evaluation runs on its own debounce timer; journal tests count fetch calls.
vi.mock('@/lib/api/achievement-evaluation', () => ({
  requestAchievementEvaluation: vi.fn(),
  NOTIFICATIONS_RELOAD_EVENT: 'mb:notifications-reload',
}))

vi.mock('@/features/mam/mam-events', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/mam/mam-events')>()),
  dispatchMamEvent: mam.dispatch,
}))

const journalId = '40000000-0000-4000-8000-000000000001'
const clientEntryId = '50000000-0000-4000-8000-000000000001'
const commandKey = '60000000-0000-4000-8000-000000000001'
const timestamp = '2026-09-11T03:00:00.000Z'

function entry(
  text: string,
  revision = 1,
  tags: string[] = [],
  mood: JournalMood | null = 'GOOD',
) {
  return {
    id: journalId,
    ownerAccountId: '10000000-0000-4000-8000-000000000001',
    currentRevision: revision,
    occurredAt: timestamp,
    createdAt: timestamp,
    updatedAt: timestamp,
    deleted: false,
    tags,
    mood,
    encryption: {
      algorithm: 'AES-256-GCM',
      keyId: 'test-v1',
      encryptedAt: timestamp,
    },
    analysisState: revision === 1 ? 'not_requested' : 'stale',
    content: {
      text,
      byteLength: new TextEncoder().encode(text).byteLength,
    },
  }
}

function summary(value: ReturnType<typeof entry>) {
  return {
    ...value,
    content: {
      preview: value.content.text,
      byteLength: value.content.byteLength,
    },
  }
}

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type':
        status >= 400 ? 'application/problem+json' : 'application/json',
    },
  })
}

describe('Journal page', () => {
  beforeEach(() => {
    mam.dispatch.mockClear()
    vi.spyOn(crypto, 'randomUUID')
      .mockReturnValueOnce(clientEntryId)
      .mockReturnValue(commandKey)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('uses local calendar time and manages dialog focus and background access', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-04T15:46:30.000Z'))
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        json({ items: [], page: { limit: 20, hasMore: false } }),
      )
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(-420)
    const now = new Date()
    const expectedLocalTime = new Date(now.getTime() + 7 * 60 * 60 * 1_000)
      .toISOString()
      .slice(0, 16)
    const user = userEvent.setup()
    render(<JournalPage />)
    const open = await screen.findByRole('button', {
      name: 'Viết nhật ký mới',
    })

    await user.click(open)

    const modal = within(screen.getByRole('dialog'))
    expect(modal.getByLabelText('Thời điểm ghi')).toHaveValue(expectedLocalTime)
    await waitFor(() => expect(modal.getByLabelText('Nội dung')).toHaveFocus())
    const background = document.querySelector('.journal-page-content')
    expect(background).toHaveAttribute('aria-hidden', 'true')
    expect((background as HTMLElement).inert).toBe(true)

    await user.keyboard('{Escape}')
    await waitFor(() => expect(open).toHaveFocus())
    expect(background).not.toHaveAttribute('aria-hidden')
  })

  it('reuses the same command key after an ambiguous create outcome', async () => {
    const created = entry('bản nháp an toàn')
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        json({ items: [], page: { limit: 20, hasMore: false } }),
      )
      .mockResolvedValueOnce(
        json(
          {
            code: 'JOURNAL_MUTATION_OUTCOME_UNKNOWN',
            title: 'Unknown outcome',
          },
          503,
        ),
      )
      .mockResolvedValueOnce(json(created, 201))
      .mockResolvedValueOnce(
        json({
          items: [summary(created)],
          page: { limit: 20, hasMore: false },
        }),
      )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<JournalPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Viết nhật ký mới' }),
    )
    const modal = within(screen.getByRole('dialog'))
    await user.type(modal.getByLabelText('Nội dung'), 'bản nháp an toàn')
    await user.click(modal.getByRole('radio', { name: 'Tốt' }))
    await user.click(modal.getByRole('button', { name: 'Lưu nhật ký' }))
    expect(await modal.findByRole('alert')).toHaveTextContent(
      'Nội dung vẫn được giữ',
    )
    expect(modal.getByLabelText('Nội dung')).toHaveValue('bản nháp an toàn')
    expect(modal.getByRole('radio', { name: 'Tốt' })).toBeChecked()
    // The failed attempt told Mầm nothing; the confirmed one tells it once, with the picked mood and no text.
    expect(mam.dispatch).not.toHaveBeenCalled()
    await user.click(modal.getByRole('button', { name: 'Lưu nhật ký' }))
    await waitFor(() =>
      expect(mam.dispatch).toHaveBeenCalledExactlyOnceWith({
        type: 'journal-saved',
        mood: 'GOOD',
        journalId: expect.any(String),
      }),
    )

    const mutationCalls = fetchMock.mock.calls.filter(
      ([url, options]) => url === '/api/journals' && options?.method === 'POST',
    )
    expect(mutationCalls).toHaveLength(2)
    expect(
      (mutationCalls[0]?.[1]?.headers as Record<string, string>)[
        'Idempotency-Key'
      ],
    ).toBe(commandKey)
    expect(
      (mutationCalls[1]?.[1]?.headers as Record<string, string>)[
        'Idempotency-Key'
      ],
    ).toBe(commandKey)
    expect(JSON.parse(String(mutationCalls[0]?.[1]?.body))).toMatchObject({
      mood: 'GOOD',
      content: { text: 'bản nháp an toàn' },
    })
  })

  it('shows inline validation and protects a dirty in-memory draft', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        json({ items: [], page: { limit: 20, hasMore: false } }),
      )
    vi.stubGlobal('fetch', fetchMock)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const user = userEvent.setup()
    render(<JournalPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Viết nhật ký mới' }),
    )
    const modal = within(screen.getByRole('dialog'))
    await user.click(modal.getByRole('button', { name: 'Lưu nhật ký' }))
    expect(modal.getByText('Hãy chọn cảm xúc phù hợp nhất.')).toBeVisible()
    expect(
      modal.getByText('Hãy viết một vài dòng trước khi lưu.'),
    ).toBeVisible()
    await waitFor(() =>
      expect(modal.getByRole('radio', { name: 'Rất tốt' })).toHaveFocus(),
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await user.type(modal.getByLabelText('Nội dung'), 'đừng làm mất tôi')
    await user.click(modal.getByRole('radio', { name: 'Bình thường' }))
    const beforeUnload = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(beforeUnload)
    expect(beforeUnload.defaultPrevented).toBe(true)

    const internalLink = document.createElement('a')
    internalLink.href = '/profile'
    internalLink.textContent = 'Hồ sơ'
    document.body.append(internalLink)
    const navigation = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      button: 0,
    })
    internalLink.dispatchEvent(navigation)
    expect(navigation.defaultPrevented).toBe(true)
    internalLink.remove()

    await user.click(modal.getByRole('button', { name: 'Đóng' }))
    expect(confirm).toHaveBeenCalledWith(
      'Bạn có thay đổi chưa lưu. Rời đi và bỏ bản nháp?',
    )
    expect(screen.getByRole('dialog')).toBeVisible()
    expect(modal.getByLabelText('Nội dung')).toHaveValue('đừng làm mất tôi')

    confirm.mockReturnValue(true)
    await user.click(modal.getByRole('button', { name: 'Đóng' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
  })

  it('loads the authoritative revision after 412 and retains the editable draft', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-12T03:00:00.000Z'))
    const original = entry('nội dung ban đầu')
    const authoritative = entry('nội dung từ nơi khác', 2, ['remote'])
    const saved = entry('bản nháp của tôi', 3, ['mine'])
    const patchHeaders: string[] = []
    let detailReads = 0
    const fetchMock = vi.fn<typeof fetch>(async (url, options) => {
      if (url === '/api/journals' && !options?.method)
        return json({
          items: [summary(saved)],
          page: { limit: 20, hasMore: false },
        })
      if (url === `/api/journals/${journalId}` && !options?.method) {
        detailReads += 1
        return json(detailReads === 1 ? original : authoritative)
      }
      if (url === `/api/journals/${journalId}` && options?.method === 'PATCH') {
        patchHeaders.push(
          (options.headers as Record<string, string>)['If-Match-Revision'],
        )
        return patchHeaders.length === 1
          ? json({ code: 'PRECONDITION_FAILED', title: 'Conflict' }, 412)
          : json(saved)
      }
      return json({ items: [], page: { limit: 20, hasMore: false } })
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<JournalPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Xem chi tiết' }),
    )
    await user.click(await screen.findByRole('button', { name: 'Chỉnh sửa' }))
    const modal = within(screen.getByRole('dialog'))
    const draft = modal.getByLabelText('Nội dung')
    await user.clear(draft)
    await user.type(draft, 'bản nháp của tôi')
    await user.clear(modal.getByLabelText('Thẻ do bạn đặt'))
    await user.type(modal.getByLabelText('Thẻ do bạn đặt'), 'mine')
    await user.click(modal.getByRole('button', { name: 'Lưu nhật ký' }))

    expect(await modal.findByRole('alert')).toHaveTextContent(
      'Đã tải nội dung mới nhất',
    )
    expect(draft).toHaveValue('bản nháp của tôi')
    await user.click(modal.getByRole('button', { name: 'Lưu nhật ký' }))

    await waitFor(() =>
      expect(screen.getByRole('dialog')).toHaveTextContent('bản nháp của tôi'),
    )
    expect(screen.getByRole('dialog')).not.toHaveTextContent('Phiên bản 3')
    expect(patchHeaders).toEqual(['1', '2'])
  })

  it('keeps loaded entries when an older page fails', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-12T03:00:00.000Z'))
    const fetchMock = vi.fn<typeof fetch>(async (url) =>
      String(url).includes('cursor=')
        ? json({ code: 'UNAVAILABLE', title: 'Unavailable' }, 503)
        : json({
            items: [summary(entry('trang đầu còn đó'))],
            page: { limit: 20, hasMore: true, nextCursor: 'c2' },
          }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<JournalPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Xem thêm nhật ký cũ hơn' }),
    )
    expect(
      await screen.findByRole('button', { name: 'Thử tải lại' }),
    ).toBeInTheDocument()
    expect(screen.getByText('trang đầu còn đó')).toBeInTheDocument()
  })

  it('ignores a detail that arrives after the reader moved on to a new draft', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-12T03:00:00.000Z'))
    let arrive: (value: Response) => void = () => {}
    const fetchMock = vi.fn<typeof fetch>(async (url) =>
      url === `/api/journals/${journalId}`
        ? new Promise<Response>((resolve) => {
            arrive = resolve
          })
        : json({
            items: [summary(entry('bài cũ'))],
            page: { limit: 20, hasMore: false },
          }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<JournalPage />)

    await user.click(
      await screen.findByRole('button', { name: 'Xem chi tiết' }),
    )
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Viết nhật ký mới' }))
    const modal = within(screen.getByRole('dialog'))
    await user.type(modal.getByLabelText('Nội dung'), 'bản nháp mới')
    await act(async () => arrive(json(entry('bài cũ'))))

    expect(modal.getByLabelText('Nội dung')).toHaveValue('bản nháp mới')
  })

  it('counts the whole month, not only the first page', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-11T05:00:00.000Z'))
    const older = {
      ...summary(entry('hôm qua')),
      id: '40000000-0000-4000-8000-000000000002',
      occurredAt: '2026-09-10T03:00:00.000Z',
    }
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        json({
          items: [summary(entry('hôm nay'))],
          page: { limit: 20, hasMore: true, nextCursor: 'c2' },
        }),
      )
      .mockResolvedValue(
        json({ items: [older], page: { limit: 20, hasMore: false } }),
      )
    vi.stubGlobal('fetch', fetchMock)
    render(<JournalPage />)
    const stats = await screen.findByLabelText('Thống kê nhật ký')

    await waitFor(() => expect(stats).toHaveTextContent('2nhật ký tháng này'))
    expect(stats).toHaveTextContent('2 ngàyviết liên tiếp')
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/journals?cursor=c2',
      expect.anything(),
    )
  })

  it('shows no month totals while older entries cannot be read', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-11T05:00:00.000Z'))
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          json({
            items: [summary(entry('hôm nay'))],
            page: { limit: 20, hasMore: true, nextCursor: 'c2' },
          }),
        )
        .mockResolvedValue(json({ code: 'JOURNAL_UNAVAILABLE' }, 503)),
    )
    render(<JournalPage />)

    await screen.findByRole('alert')
    expect(screen.getByLabelText('Thống kê nhật ký')).toHaveTextContent(
      '…nhật ký tháng này',
    )
  })
})
