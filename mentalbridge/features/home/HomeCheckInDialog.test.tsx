import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/api-error'
import { EmotionCheckInDialog, HomeCheckInDialog } from './HomeCheckInDialog'

const getEmotionCheckIn = vi.hoisted(() => vi.fn())

vi.mock('@/features/emotion-check-in/api/browser-emotion-check-in', () => ({
  getEmotionCheckIn,
}))
vi.mock('@/features/emotion-check-in/DailyEmotionCheckIn', () => ({
  DailyEmotionCheckIn: ({ onPersisted }: { onPersisted: () => void }) => (
    <button type="button" onClick={onPersisted}>
      Lưu ghi nhận
    </button>
  ),
}))

const notFound = () =>
  new ApiError({ status: 404, code: 'NOT_FOUND', message: 'none' })

describe('HomeCheckInDialog', () => {
  it('reports a saved check-in once when manually closed before the auto-close', async () => {
    const onClosedAfterSave = vi.fn()
    render(
      <EmotionCheckInDialog
        open
        onOpenChange={vi.fn()}
        onClosedAfterSave={onClosedAfterSave}
      />,
    )
    await screen.findByRole('dialog', { name: 'Check-in hôm nay' })
    act(() => screen.getByRole('button', { name: 'Lưu ghi nhận' }).click())
    expect(onClosedAfterSave).not.toHaveBeenCalled()
    act(() => screen.getByRole('button', { name: 'Đóng' }).click())
    expect(onClosedAfterSave).toHaveBeenCalledTimes(1)
    act(() => screen.getByRole('button', { name: 'Đóng' }).click())
    expect(onClosedAfterSave).toHaveBeenCalledTimes(1)
  })

  beforeEach(() => {
    localStorage.clear()
    getEmotionCheckIn.mockReset()
  })

  it('opens once a day while today has no check-in, and closes with "Để sau"', async () => {
    getEmotionCheckIn.mockRejectedValue(notFound())
    const user = userEvent.setup()
    const { unmount } = render(
      <HomeCheckInDialog accountId="acc-1" onPersisted={vi.fn()} />,
    )

    const dialog = await screen.findByRole('dialog', {
      name: 'Check-in hôm nay',
    })
    expect(dialog).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Để sau' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
    unmount()

    render(<HomeCheckInDialog accountId="acc-1" onPersisted={vi.fn()} />)
    await act(async () => {})
    expect(getEmotionCheckIn).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('stays closed when today is already checked in or the read fails', async () => {
    getEmotionCheckIn.mockResolvedValueOnce({ emotion: 'GOOD' })
    render(<HomeCheckInDialog accountId="acc-2" onPersisted={vi.fn()} />)
    await act(async () => {})
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // The closed dialog keeps no second check-in card in the page.
    expect(screen.queryByText('Lưu ghi nhận')).not.toBeInTheDocument()

    getEmotionCheckIn.mockRejectedValueOnce(new Error('offline'))
    render(<HomeCheckInDialog accountId="acc-3" onPersisted={vi.fn()} />)
    await act(async () => {})
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('reports the save and steps away shortly after', async () => {
    getEmotionCheckIn.mockRejectedValue(notFound())
    const onPersisted = vi.fn()
    render(<HomeCheckInDialog accountId="acc-4" onPersisted={onPersisted} />)
    const save = await screen.findByRole('button', { name: 'Lưu ghi nhận' })
    act(() => save.click())
    expect(onPersisted).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('dialog')).toBeVisible()
    await waitFor(
      () => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      { timeout: 4000 },
    )
  })

  it('MB-1680 stays open when the user goes on editing after the save', async () => {
    vi.useFakeTimers()
    const onOpenChange = vi.fn()
    render(<EmotionCheckInDialog open onOpenChange={onOpenChange} />)
    await act(async () => {})
    act(() => screen.getByRole('button', { name: 'Lưu ghi nhận' }).click())
    // Stands in for "Chỉnh sửa ghi nhận": the mocked card has one button.
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Lưu ghi nhận' }))
    act(() => vi.advanceTimersByTime(5000))
    expect(onOpenChange).not.toHaveBeenCalled()
    vi.useRealTimers()
  })
})
