import { fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { MamGuideBubble } from '../MamGuideBubble'
import { AssistBody } from './AssistBody'
import type { MamAssistBody } from './mam-assist'

const later = { label: 'Để sau', tone: 'later' as const, onClick: vi.fn() }

function view(
  body: MamAssistBody,
  over: { reduced?: boolean; takeFocus?: boolean } = {},
) {
  return render(
    <AssistBody
      body={body}
      reduced={over.reduced ?? true}
      takeFocus={over.takeFocus ?? false}
    />,
  )
}

describe('AssistBody', () => {
  it('chips and a native date input limited to the allowed days', () => {
    const onPick = vi.fn()
    const today = vi.fn()
    view({
      kind: 'choices',
      chips: [{ label: 'Hôm nay', tone: 'secondary', onClick: today }],
      date: {
        label: 'Chọn ngày',
        min: '2026-11-30',
        max: '2026-12-30',
        onPick,
      },
      buttons: [later],
    })
    fireEvent.click(screen.getByRole('button', { name: 'Hôm nay' }))
    expect(today).toHaveBeenCalled()
    const date = screen.getByLabelText('Chọn ngày')
    expect(date).toHaveAttribute('type', 'date')
    expect(date).toHaveAttribute('min', '2026-11-30')
    expect(date).toHaveAttribute('max', '2026-12-30')
    fireEvent.change(date, { target: { value: '2026-12-02' } })
    expect(onPick).toHaveBeenCalledWith('2026-12-02')
  })

  it('lists at most three slot rows, each readable as specialist, time and format', () => {
    const rows = ['a', 'b', 'c', 'd'].map((id) => ({
      id,
      title: `ThS. ${id}`,
      time: '14:00 thứ sáu 05/12',
      modality: 'IN_APP_VIDEO' as const,
      onPick: vi.fn(),
    }))
    view({ kind: 'slots', status: 'Có 3 khung giờ', rows, buttons: [later] })
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    const row = screen.getByRole('button', {
      name: /ThS\. a.*14:00 thứ sáu 05\/12.*Video/,
    })
    fireEvent.click(row)
    expect(rows[0].onPick).toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent('Có 3 khung giờ')
  })

  it('shows the confirm card as a description list, and reads a warning or error out', () => {
    view({
      kind: 'confirm',
      rows: [
        { term: 'Chuyên gia', detail: 'ThS. An' },
        { term: 'Buổi trong gói', detail: 'Dùng 1 buổi · còn 3' },
      ],
      error: 'Chưa lưu được, thử lại nhé.',
      buttons: [
        { label: 'Đặt giúp mình', tone: 'primary', onClick: vi.fn() },
        later,
      ],
    })
    expect(screen.getByText('Chuyên gia').tagName).toBe('DT')
    expect(screen.getByText('ThS. An').tagName).toBe('DD')
    expect(screen.getByRole('status')).toHaveTextContent(
      'Chưa lưu được, thử lại nhé.',
    )
  })

  it('a busy or not yet allowed button stays focusable but does nothing', () => {
    const onClick = vi.fn()
    view({
      kind: 'confirm',
      rows: [],
      busy: true,
      buttons: [{ label: 'Gửi', tone: 'primary', disabled: true, onClick }],
    })
    const send = screen.getByRole('button', { name: 'Gửi' })
    expect(send).toHaveAttribute('aria-disabled', 'true')
    expect(send).not.toBeDisabled()
    fireEvent.click(send)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('a plain link button navigates and is not a write', () => {
    view({
      kind: 'note',
      status: '',
      tone: 'plain',
      buttons: [
        { label: 'Xem gói Plus', tone: 'primary', href: '/subscription' },
        later,
      ],
    })
    expect(screen.getByRole('link', { name: 'Xem gói Plus' })).toHaveAttribute(
      'href',
      '/subscription',
    )
  })

  describe('stars', () => {
    const stars = (value: number, onChange = vi.fn(), busy = false) =>
      view({
        kind: 'stars',
        label: 'Chấm buổi với ThS. An',
        value,
        busy,
        onChange,
        buttons: [later],
      })

    it('is a radiogroup of five with one Tab stop', () => {
      stars(0)
      const group = screen.getByRole('radiogroup', {
        name: 'Chấm buổi với ThS. An',
      })
      const radios = screen.getAllByRole('radio')
      expect(group).toBeInTheDocument()
      expect(radios).toHaveLength(5)
      expect(radios.filter((radio) => radio.tabIndex === 0)).toHaveLength(1)
      expect(radios[0]).toHaveAccessibleName('1 sao')
    })

    it('arrow keys and clicks choose a star, within 1 to 5', () => {
      const onChange = vi.fn()
      stars(3, onChange)
      const group = screen.getByRole('radiogroup')
      fireEvent.keyDown(group, { key: 'ArrowRight' })
      expect(onChange).toHaveBeenLastCalledWith(4)
      fireEvent.keyDown(group, { key: 'ArrowLeft' })
      expect(onChange).toHaveBeenLastCalledWith(2)
      fireEvent.click(screen.getByRole('radio', { name: '5 sao' }))
      expect(onChange).toHaveBeenLastCalledWith(5)
      expect(screen.getByRole('radio', { name: '3 sao' })).toBeChecked()
    })

    it('does not change while sending', () => {
      const onChange = vi.fn()
      stars(3, onChange, true)
      fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowRight' })
      fireEvent.click(screen.getByRole('radio', { name: '5 sao' }))
      expect(onChange).not.toHaveBeenCalled()
    })
  })

  it('loading: text only under reduced motion, a skeleton otherwise, announced and focused after a step', () => {
    const { container, unmount } = view(
      { kind: 'loading', status: 'Mầm đang tìm lịch trống' },
      { reduced: true },
    )
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent(
      'Mầm đang tìm lịch trống',
    )
    unmount()
    const motion = view(
      { kind: 'loading', status: 'Mầm đang tìm lịch trống' },
      { reduced: false, takeFocus: true },
    )
    expect(
      motion.container.querySelector('[aria-hidden="true"]'),
    ).not.toBeNull()
    expect(screen.getByRole('status')).toHaveFocus()
  })

  it('after a step, focus moves to the first control; it never leaves a page the user went to', () => {
    const { unmount } = view(
      {
        kind: 'note',
        status: '',
        tone: 'plain',
        buttons: [{ label: 'Mở bài này', tone: 'primary', href: '/r' }, later],
      },
      { takeFocus: true },
    )
    expect(screen.getByRole('link', { name: 'Mở bài này' })).toHaveFocus()
    unmount()
    const outside = document.createElement('input')
    document.body.append(outside)
    outside.focus()
    view(
      {
        kind: 'note',
        status: '',
        tone: 'plain',
        buttons: [{ label: 'Mở bài này', tone: 'primary', href: '/r' }, later],
      },
      { takeFocus: true },
    )
    expect(outside).toHaveFocus()
    outside.remove()
  })
})

describe('MamGuideBubble with an assist spec', () => {
  it('shows the question and the body, and Escape is "Để sau"', () => {
    const onClose = vi.fn()
    render(
      <MamGuideBubble
        spec={{
          kind: 'assist',
          text: 'Tìm lịch trống giúp bạn nhé?',
          body: {
            kind: 'choices',
            chips: [{ label: 'Hôm nay', tone: 'secondary' }],
            buttons: [later],
          },
        }}
        step={0}
        context={false}
        reduced
        bubbleRef={createRef<HTMLDivElement>()}
        dockRef={createRef<HTMLElement>()}
        progress={{ at: 0, total: 1 }}
        onNext={vi.fn()}
        onAct={vi.fn()}
        onConsented={vi.fn()}
        onClose={onClose}
      />,
    )
    expect(screen.getByText('Tìm lịch trống giúp bạn nhé?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hôm nay' })).toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('group'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
