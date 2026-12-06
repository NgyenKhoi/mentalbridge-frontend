// Ported from mentalbridge/features/mam/assist/AssistBody.test.tsx; keep in sync.
import { fireEvent, render, screen } from '@testing-library/react-native'
import { AccessibilityInfo } from 'react-native'

import { openMamHref } from '../mam-href'
import type { MamAssistBody } from '../mam-assist'
import { AssistBody } from './AssistBody'

jest.mock('../mam-href', () => ({ openMamHref: jest.fn() }))

const later = { label: 'Để sau', tone: 'later' as const, onClick: jest.fn() }

const view = (
  body: MamAssistBody,
  over: { reduced?: boolean; takeFocus?: boolean } = {},
) =>
  render(
    <AssistBody
      body={body}
      reduced={over.reduced ?? true}
      takeFocus={over.takeFocus ?? false}
    />,
  )

afterEach(() => jest.clearAllMocks())

describe('AssistBody', () => {
  it('chips and a day scroller limited to the allowed days', async () => {
    const onPick = jest.fn()
    const today = jest.fn()
    await view({
      kind: 'choices',
      chips: [{ label: 'Hôm nay', tone: 'secondary', onClick: today }],
      date: {
        label: 'Chọn ngày',
        min: '2026-11-30',
        max: '2026-12-02',
        onPick,
      },
      buttons: [later],
    })
    await fireEvent.press(screen.getByRole('button', { name: 'Hôm nay' }))
    expect(today).toHaveBeenCalled()
    // 30/11, 01/12 and 02/12 only: nothing outside the window can be picked.
    expect(screen.queryByLabelText('Chọn ngày T2 30/11')).not.toBeNull()
    expect(screen.queryByLabelText('Chọn ngày T4 02/12')).not.toBeNull()
    expect(screen.queryByLabelText(/Chọn ngày .* 29\/11/)).toBeNull()
    expect(screen.queryByLabelText(/Chọn ngày .* 03\/12/)).toBeNull()
    await fireEvent.press(screen.getByLabelText('Chọn ngày T4 02/12'))
    expect(onPick).toHaveBeenCalledWith('2026-12-02')
  })

  it('lists at most three slot rows, each readable as specialist, time and format', async () => {
    const rows = ['a', 'b', 'c', 'd'].map((id) => ({
      id,
      title: `ThS. ${id}`,
      time: '14:00 thứ sáu 05/12',
      modality: 'IN_APP_VIDEO' as const,
      onPick: jest.fn(),
    }))
    await view({
      kind: 'slots',
      status: 'Có 3 khung giờ',
      rows,
      buttons: [later],
    })
    expect(
      screen.getAllByLabelText(/^ThS\. .*14:00 thứ sáu 05\/12, Video$/),
    ).toHaveLength(3)
    expect(screen.queryByLabelText(/^ThS\. d/)).toBeNull()
    await fireEvent.press(
      screen.getByRole('button', {
        name: 'ThS. a, 14:00 thứ sáu 05/12, Video',
      }),
    )
    expect(rows[0]?.onPick).toHaveBeenCalled()
    expect(screen.getByText('Có 3 khung giờ')).toBeTruthy()
  })

  it('shows the confirm card rows as one readable line each, and the error', async () => {
    await view({
      kind: 'confirm',
      rows: [
        { term: 'Chuyên gia', detail: 'ThS. An' },
        { term: 'Buổi trong gói', detail: 'Dùng 1 buổi · còn 3' },
      ],
      error: 'Chưa lưu được, thử lại nhé.',
      buttons: [
        { label: 'Đặt giúp mình', tone: 'primary', onClick: jest.fn() },
        later,
      ],
    })
    expect(screen.getByLabelText('Chuyên gia: ThS. An')).toBeTruthy()
    expect(
      screen.getByLabelText('Buổi trong gói: Dùng 1 buổi · còn 3'),
    ).toBeTruthy()
    expect(
      screen.getAllByText('Chưa lưu được, thử lại nhé.').length,
    ).toBeGreaterThan(0)
  })

  it('a busy or not yet allowed button stays focusable but does nothing', async () => {
    const onClick = jest.fn()
    await view({
      kind: 'confirm',
      rows: [],
      busy: true,
      buttons: [{ label: 'Gửi', tone: 'primary', disabled: true, onClick }],
    })
    const send = screen.getByRole('button', { name: 'Gửi' })
    expect(send.props.accessibilityState).toMatchObject({ disabled: true })
    await fireEvent.press(send)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('a plain link button opens its href and is not a write', async () => {
    const onClick = jest.fn()
    await view({
      kind: 'note',
      status: '',
      tone: 'plain',
      buttons: [
        {
          label: 'Xem gói Plus',
          tone: 'primary',
          href: '/subscription',
          onClick,
        },
        later,
      ],
    })
    await fireEvent.press(screen.getByRole('link', { name: 'Xem gói Plus' }))
    expect(openMamHref).toHaveBeenCalledWith('/subscription')
    expect(onClick).not.toHaveBeenCalled()
  })

  it('a suggested item shows its title and reason', async () => {
    await view({
      kind: 'note',
      status: 'Mầm chọn bài Thở',
      tone: 'plain',
      title: 'Thở · 5 phút',
      detail: 'Bài ngắn, hợp để thả lỏng.',
      buttons: [later],
    })
    expect(screen.getByText('Thở · 5 phút')).toBeTruthy()
    expect(screen.getByText('Bài ngắn, hợp để thả lỏng.')).toBeTruthy()
  })

  describe('stars', () => {
    const stars = (value: number, onChange = jest.fn(), busy = false) =>
      view({
        kind: 'stars',
        label: 'Chấm buổi với ThS. An',
        value,
        busy,
        onChange,
        buttons: [later],
      })

    it('is a radiogroup of five labelled stars with the chosen one checked', async () => {
      await stars(3)
      expect(
        screen.getByLabelText('Chấm buổi với ThS. An').props.accessibilityRole,
      ).toBe('radiogroup')
      expect(screen.getAllByRole('radio')).toHaveLength(5)
      expect(screen.getByLabelText('1 sao')).toBeTruthy()
      expect(
        screen.getByRole('radio', { name: '3 sao' }).props.accessibilityState,
      ).toMatchObject({ checked: true })
      expect(
        screen.getByRole('radio', { name: '4 sao' }).props.accessibilityState,
      ).toMatchObject({ checked: false })
    })

    it('a press chooses a star', async () => {
      const onChange = jest.fn()
      await stars(3, onChange)
      await fireEvent.press(screen.getByRole('radio', { name: '5 sao' }))
      expect(onChange).toHaveBeenLastCalledWith(5)
    })

    it('does not change while sending', async () => {
      const onChange = jest.fn()
      await stars(3, onChange, true)
      await fireEvent.press(screen.getByRole('radio', { name: '5 sao' }))
      expect(onChange).not.toHaveBeenCalled()
    })
  })

  it('loading: text only under reduced motion, a skeleton otherwise', async () => {
    const quiet = await view(
      { kind: 'loading', status: 'Mầm đang tìm lịch trống' },
      { reduced: true },
    )
    expect(screen.getByText('Mầm đang tìm lịch trống')).toBeTruthy()
    const skeleton = () =>
      screen.queryByTestId('assist-skeleton', { includeHiddenElements: true })
    expect(skeleton()).toBeNull()
    await quiet.unmount()
    await view(
      { kind: 'loading', status: 'Mầm đang tìm lịch trống' },
      { reduced: false },
    )
    expect(skeleton()).not.toBeNull()
  })

  it('after a step, the screen reader moves to the first control; not on the first step', async () => {
    const send = jest
      .spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      .mockImplementation(() => undefined)
    const body: MamAssistBody = {
      kind: 'note',
      status: '',
      tone: 'plain',
      buttons: [{ label: 'Mở bài này', tone: 'primary', href: '/r' }, later],
    }
    const first = await view(body)
    expect(send).not.toHaveBeenCalled()
    await first.unmount()
    await view(body, { takeFocus: true })
    expect(send).toHaveBeenCalledWith(expect.anything(), 'focus')
  })
})
