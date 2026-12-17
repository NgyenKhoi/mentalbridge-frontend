'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { ApiError } from '@/lib/api/api-error'
import type { AppointmentDisputeEvidenceImage } from '@/lib/consultation/consultation-validation'
import {
  DISPUTE_EVIDENCE_MAX_IMAGES,
  DISPUTE_EVIDENCE_TYPES,
  disputeEvidenceFileProblem,
} from '@/lib/consultation/dispute-evidence'
import { appointmentBrowserClient } from '../api/browser-client'
import styles from './DisputeEvidence.module.css'

type Queued = Readonly<{
  id: string
  key: string
  file: File
  preview: string
  status: 'READY' | 'UPLOADING' | 'ERROR'
  progress: number
  error: string
}>

function uploadError(error: unknown) {
  const code = error instanceof ApiError ? error.code : ''
  if (code === 'APPOINTMENT_DISPUTE_EVIDENCE_INVALID')
    return 'Ảnh không hợp lệ. Chọn ảnh JPEG, PNG hoặc WebP, tối đa 5 MB.'
  if (code === 'APPOINTMENT_DISPUTE_EVIDENCE_LIMIT_REACHED')
    return 'Yêu cầu này đã đủ 3 ảnh.'
  if (code === 'APPOINTMENT_DISPUTE_EVIDENCE_NOT_ACCEPTED')
    return 'Chỉ thêm được ảnh khi yêu cầu xem xét đang mở.'
  if (
    code === 'APPOINTMENT_DISPUTE_EVIDENCE_STORAGE_UNAVAILABLE' ||
    (error instanceof ApiError && error.status === 503)
  )
    return 'Nơi lưu ảnh tạm thời chưa dùng được. Hãy thử lại sau ít phút.'
  if (code === 'IDEMPOTENCY_KEY_REUSED')
    return 'Ảnh này đã được gửi với nội dung khác. Hãy xóa và chọn lại.'
  return 'Chưa tải được ảnh. Hãy thử lại.'
}

export function DisputeEvidenceGallery({
  images,
}: Readonly<{ images: readonly AppointmentDisputeEvidenceImage[] }>) {
  if (images.length === 0) return null
  return (
    <ul className={styles.gallery} aria-label="Ảnh minh chứng">
      {images.map((image, index) => (
        <li key={image.id}>
          {image.url ? (
            <a href={image.url} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- five-minute signed link from private storage */}
              <img
                src={image.url}
                alt={`Ảnh minh chứng ${index + 1}`}
                referrerPolicy="no-referrer"
              />
            </a>
          ) : (
            <div className={styles.missing}>Ảnh tạm thời chưa xem được</div>
          )}
        </li>
      ))}
    </ul>
  )
}

export function DisputeEvidenceUploader({
  appointmentId,
  uploaded,
  onUploaded,
}: Readonly<{
  appointmentId: string
  uploaded: readonly AppointmentDisputeEvidenceImage[]
  onUploaded: (image: AppointmentDisputeEvidenceImage) => void
}>) {
  const ids = useId()
  const [queue, setQueue] = useState<Queued[]>([])
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const previews = useRef(new Set<string>())
  const slots = DISPUTE_EVIDENCE_MAX_IMAGES - uploaded.length - queue.length

  useEffect(() => {
    const urls = previews.current
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  function patch(id: string, change: Partial<Queued>) {
    setQueue((items) =>
      items.map((item) => (item.id === id ? { ...item, ...change } : item)),
    )
  }

  function drop(id: string) {
    setQueue((items) => {
      const gone = items.find((item) => item.id === id)
      if (gone) {
        URL.revokeObjectURL(gone.preview)
        previews.current.delete(gone.preview)
      }
      return items.filter((item) => item.id !== id)
    })
  }

  function select(files: FileList | null) {
    const picked = Array.from(files ?? [])
    if (input.current) input.current.value = ''
    const problems: string[] = []
    const accepted: Queued[] = []
    for (const file of picked) {
      const problem = disputeEvidenceFileProblem(file)
      if (problem) problems.push(`${file.name}: ${problem}`)
      else if (accepted.length >= slots)
        problems.push(`${file.name}: Chỉ thêm được tối đa 3 ảnh.`)
      else {
        const preview = URL.createObjectURL(file)
        previews.current.add(preview)
        accepted.push({
          id: crypto.randomUUID(),
          key: crypto.randomUUID(),
          file,
          preview,
          status: 'READY',
          progress: 0,
          error: '',
        })
      }
    }
    setNotice(problems.join(' '))
    if (accepted.length) setQueue((items) => [...items, ...accepted])
  }

  async function upload() {
    setBusy(true)
    setNotice('')
    for (const item of queue.filter((entry) => entry.status !== 'UPLOADING')) {
      patch(item.id, { status: 'UPLOADING', progress: 0, error: '' })
      try {
        const image = await appointmentBrowserClient.uploadDisputeEvidence(
          appointmentId,
          item.file,
          item.key,
          (progress) => patch(item.id, { progress }),
        )
        onUploaded(image)
        drop(item.id)
      } catch (caught) {
        patch(item.id, { status: 'ERROR', error: uploadError(caught) })
      }
    }
    setBusy(false)
  }

  const pending = queue.length
  return (
    <div className={styles.uploader}>
      <div className={styles.head}>
        <strong id={`${ids}-title`}>Ảnh minh chứng (không bắt buộc)</strong>
        <small>
          Tối đa 3 ảnh JPEG, PNG hoặc WebP, mỗi ảnh dưới 5 MB. Chỉ quản trị viên
          xem được.
        </small>
      </div>
      <DisputeEvidenceGallery images={uploaded} />
      {queue.length > 0 && (
        <ul className={styles.queue} aria-label="Ảnh chờ tải lên">
          {queue.map((item) => (
            <li key={item.id} data-state={item.status}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview before upload */}
              <img src={item.preview} alt="" />
              <div className={styles.meta}>
                <span className={styles.name}>{item.file.name}</span>
                {item.status === 'UPLOADING' && (
                  <progress
                    max={100}
                    value={item.progress}
                    aria-label={`Đang tải ${item.file.name}`}
                  />
                )}
                {item.error && (
                  <span className={styles.error} role="alert">
                    {item.error}
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={item.status === 'UPLOADING'}
                aria-label={`Bỏ ảnh ${item.file.name}`}
                onClick={() => drop(item.id)}
              >
                Bỏ ảnh
              </button>
            </li>
          ))}
        </ul>
      )}
      {notice && (
        <p className={styles.error} role="alert">
          {notice}
        </p>
      )}
      <div className={styles.actions}>
        <input
          ref={input}
          id={`${ids}-file`}
          className={styles.file}
          type="file"
          accept={DISPUTE_EVIDENCE_TYPES.join(',')}
          multiple
          disabled={busy || slots < 1}
          aria-labelledby={`${ids}-title`}
          onChange={(event) => select(event.target.files)}
        />
        <button
          type="button"
          className={styles.pick}
          disabled={busy || slots < 1}
          onClick={() => input.current?.click()}
        >
          {slots < 1 ? 'Đã đủ 3 ảnh' : 'Chọn ảnh'}
        </button>
        {pending > 0 && (
          <button
            type="button"
            className={styles.send}
            disabled={busy}
            onClick={() => void upload()}
          >
            {busy ? 'Đang tải ảnh…' : `Tải lên ${pending} ảnh`}
          </button>
        )}
      </div>
    </div>
  )
}
