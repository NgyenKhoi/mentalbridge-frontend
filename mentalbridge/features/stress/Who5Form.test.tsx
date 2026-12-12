import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Who5Form } from './Who5Form'

const setup = (
  onSubmit = vi.fn().mockResolvedValue(true),
  onLater?: () => void,
) => {
  render(
    <Who5Form
      title="Câu cuối của chặng"
      onSubmit={onSubmit}
      onLater={onLater}
    />,
  )
  return onSubmit
}
const ALL = [
  'Mọi lúc',
  'Hầu hết thời gian',
  'Hơn nửa thời gian',
  'Ít hơn nửa thời gian',
  'Thỉnh thoảng',
  'Không lúc nào',
]

describe('Who5Form', () => {
  it('shows one question at a time with real progress and six options in order', () => {
    setup()
    expect(
      screen.getByRole('heading', { name: 'Câu cuối của chặng' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('5 câu, chừng nửa phút. Nghĩ về 7 ngày vừa qua.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Câu 1/5')).toBeInTheDocument()
    const group = screen.getByRole('group', {
      name: 'Tôi thấy vui vẻ, tinh thần phấn chấn.',
    })
    expect(
      screen
        .getAllByRole('radio')
        .map((radio) => radio.closest('label')?.textContent),
    ).toEqual(ALL)
    expect(group).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tiếp' })).toBeDisabled()
  })

  it('advances a beat after a click, goes back keeping the answer, and submits the five in order', async () => {
    const onSubmit = setup()
    const user = userEvent.setup()
    await user.click(screen.getByLabelText('Hầu hết thời gian'))
    expect(await screen.findByText('Câu 2/5')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Quay lại' }))
    expect(screen.getByText('Câu 1/5')).toBeInTheDocument()
    expect(screen.getByLabelText('Hầu hết thời gian')).toBeChecked()
    await user.click(screen.getByLabelText('Hầu hết thời gian'))
    for (const [at, label] of ALL.slice(0, 4).entries()) {
      await screen.findByText(`Câu ${at + 2}/5`)
      await user.click(screen.getByLabelText(label))
    }
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith([4, 5, 4, 3, 2]))
  })

  it('does not skip on a keyboard choice: it selects and "Tiếp" moves on', async () => {
    setup()
    fireEvent.click(screen.getByLabelText('Thỉnh thoảng'), { detail: 0 })
    await new Promise((resolve) => setTimeout(resolve, 260))
    expect(screen.getByText('Câu 1/5')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp' }))
    expect(await screen.findByText('Câu 2/5')).toBeInTheDocument()
  })

  it('keeps the answers and retries when saving fails', async () => {
    const onSubmit = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValue(true)
    setup(onSubmit)
    const user = userEvent.setup()
    for (const [at, label] of ALL.slice(0, 5).entries()) {
      await screen.findByText(`Câu ${at + 1}/5`)
      await user.click(screen.getByLabelText(label))
    }
    expect(
      await screen.findByText('Chưa lưu được, thử lại nhé.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Thỉnh thoảng')).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(onSubmit).toHaveBeenCalledTimes(2)
    expect(onSubmit).toHaveBeenLastCalledWith([5, 4, 3, 2, 1])
  })

  it('offers "Để sau" on the first question only when asked to', async () => {
    const later = vi.fn()
    setup(undefined, later)
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Để sau' }))
    expect(later).toHaveBeenCalled()
  })

  it('has no "Để sau" without a handler', () => {
    setup()
    expect(screen.queryByRole('button', { name: 'Để sau' })).toBeNull()
  })
})
