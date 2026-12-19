import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/api-error'
import {
  DisputeEvidenceGallery,
  DisputeEvidenceUploader,
} from './DisputeEvidence'

const client = vi.hoisted(() => ({ uploadDisputeEvidence: vi.fn() }))
vi.mock('../api/browser-client', () => ({ appointmentBrowserClient: client }))

const appointmentId = '10a7e5d8-7960-42fb-9706-e642f849b78f'
const stored = (n: number, url: string | null = `https://files.test/${n}`) => ({
  id: `50a7e5d8-7960-42fb-9706-e642f849b78${n}`,
  mediaType: 'image/png' as const,
  fileBytes: 4,
  createdAt: '2099-09-27T04:01:00Z',
  url,
  urlExpiresAt: null,
})
const file = (name: string, type = 'image/png', size = 4) =>
  new File([new Uint8Array(size)], name, { type })

function pick(files: File[]) {
  fireEvent.change(document.querySelector('input[type="file"]')!, {
    target: { files },
  })
}

function setup(uploaded = [] as ReturnType<typeof stored>[]) {
  const onUploaded = vi.fn()
  render(
    <DisputeEvidenceUploader
      appointmentId={appointmentId}
      uploaded={uploaded}
      onUploaded={onUploaded}
    />,
  )
  return onUploaded
}

describe('DisputeEvidenceUploader', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    URL.createObjectURL = vi.fn(() => 'blob:preview')
    URL.revokeObjectURL = vi.fn()
  })

  it('rejects unsupported type and size on the client, keeping valid files', () => {
    setup()
    pick([
      file('a.gif', 'image/gif'),
      file('big.png', 'image/png', 5 * 1024 * 1024 + 1),
      file('ok.webp', 'image/webp'),
    ])
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('a.gif')
    expect(alert).toHaveTextContent('big.png')
    expect(screen.getByText('ok.webp')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tải lên 1 ảnh' })).toBeVisible()
  })

  it('stages at most three images including those already stored', () => {
    setup([stored(1)])
    pick([file('a.png'), file('b.png'), file('c.png')])
    expect(screen.getByText('a.png')).toBeInTheDocument()
    expect(screen.getByText('b.png')).toBeInTheDocument()
    expect(screen.queryByText('c.png')).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('tối đa 3 ảnh')
    expect(screen.getByRole('button', { name: 'Đã đủ 3 ảnh' })).toBeDisabled()
  })

  it('removes a staged image before upload without calling the server', async () => {
    const user = userEvent.setup()
    setup()
    pick([file('a.png')])
    await user.click(screen.getByRole('button', { name: 'Bỏ ảnh a.png' }))
    expect(screen.queryByText('a.png')).not.toBeInTheDocument()
    expect(client.uploadDisputeEvidence).not.toHaveBeenCalled()
  })

  it('uploads one by one, reports the stored image and clears the queue', async () => {
    const user = userEvent.setup()
    const onUploaded = setup()
    client.uploadDisputeEvidence
      .mockResolvedValueOnce(stored(1))
      .mockResolvedValueOnce(stored(2))
    pick([file('a.png'), file('b.png')])
    await user.click(screen.getByRole('button', { name: 'Tải lên 2 ảnh' }))
    await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(2))
    expect(client.uploadDisputeEvidence.mock.calls[0][1].name).toBe('a.png')
    expect(client.uploadDisputeEvidence.mock.calls[1][1].name).toBe('b.png')
    expect(screen.queryByText('a.png')).not.toBeInTheDocument()
  })

  it('shows the server reason per file and retries with the same key', async () => {
    const user = userEvent.setup()
    const onUploaded = setup()
    client.uploadDisputeEvidence
      .mockRejectedValueOnce(
        new ApiError({
          message: 'storage',
          code: 'APPOINTMENT_DISPUTE_EVIDENCE_STORAGE_UNAVAILABLE',
          status: 503,
        }),
      )
      .mockResolvedValueOnce(stored(1))
    pick([file('a.png')])
    await user.click(screen.getByRole('button', { name: 'Tải lên 1 ảnh' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nơi lưu ảnh tạm thời chưa dùng được',
    )
    await user.click(screen.getByRole('button', { name: 'Tải lên 1 ảnh' }))
    await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1))
    expect(client.uploadDisputeEvidence.mock.calls[1][2]).toBe(
      client.uploadDisputeEvidence.mock.calls[0][2],
    )
  })

  it.each([
    ['APPOINTMENT_DISPUTE_EVIDENCE_INVALID', 'Ảnh không hợp lệ'],
    ['APPOINTMENT_DISPUTE_EVIDENCE_LIMIT_REACHED', 'đã đủ 3 ảnh'],
    ['APPOINTMENT_DISPUTE_EVIDENCE_NOT_ACCEPTED', 'đang mở'],
  ])('explains %s in Vietnamese', async (code, text) => {
    const user = userEvent.setup()
    setup()
    client.uploadDisputeEvidence.mockRejectedValueOnce(
      new ApiError({ message: code, code, status: 409 }),
    )
    pick([file('a.png')])
    await user.click(screen.getByRole('button', { name: 'Tải lên 1 ảnh' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(text)
  })
})

describe('DisputeEvidenceGallery', () => {
  it('shows signed images and a placeholder when the link is missing', () => {
    render(<DisputeEvidenceGallery images={[stored(1), stored(2, null)]} />)
    expect(
      screen.getByRole('img', { name: 'Ảnh minh chứng 1' }),
    ).toHaveAttribute('src', 'https://files.test/1')
    expect(screen.getByText('Ảnh tạm thời chưa xem được')).toBeVisible()
  })
})
