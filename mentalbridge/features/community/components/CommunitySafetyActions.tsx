'use client'

import { useEffect, useId, useRef, useState } from 'react'
import LightSelect from '@/components/LightSelect'
import {
  blockCommunityProfile,
  hideCommunityContent,
  reportCommunityContent,
  unblockCommunityProfile,
  type ReportReason,
  type ReportTargetType,
} from '@/features/community/api/browser-community'

const REASONS: ReadonlyArray<{ value: ReportReason; label: string }> = [
  { value: 'HARASSMENT', label: 'Quấy rối hoặc công kích' },
  { value: 'PRIVACY_OR_DOXXING', label: 'Tiết lộ thông tin riêng tư' },
  { value: 'MEDICAL_MISINFORMATION', label: 'Thông tin y tế sai lệch' },
  {
    value: 'SELF_HARM_OR_CRISIS_CONCERN',
    label: 'Lo ngại tự làm hại hoặc khủng hoảng',
  },
  { value: 'SPAM', label: 'Nội dung rác' },
  {
    value: 'SEXUAL_OR_VIOLENT_CONTENT',
    label: 'Nội dung tình dục hoặc bạo lực',
  },
  { value: 'OTHER', label: 'Lý do khác' },
]

export default function CommunitySafetyActions({
  targetType,
  targetId,
  communityProfileId,
  onHidden,
}: Readonly<{
  targetType: ReportTargetType
  targetId: string
  communityProfileId: string | null
  onHidden?: () => void
}>) {
  const reasonId = useId()
  const [open, setOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [reason, setReason] = useState<ReportReason>('HARASSMENT')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [blocked, setBlocked] = useState(false)
  const command = useRef<{ signature: string; key: string } | null>(null)
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const form = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    form.current?.scrollIntoView?.({ block: 'nearest' })
    form.current?.querySelector('button')?.focus({ preventScroll: true })
  }, [open])

  useEffect(() => {
    if (!menuOpen) return
    // Bring the whole menu out from under a scroll edge.
    menu.current?.lastElementChild?.scrollIntoView?.({ block: 'nearest' })
    const dismiss = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [menuOpen])

  async function submitReport() {
    const normalized = details.trim()
    if ([...normalized].length > 1000) {
      setMessage('Mô tả không được vượt quá 1.000 ký tự.')
      return
    }
    const signature = JSON.stringify({
      targetType,
      targetId,
      reason,
      details: normalized || null,
    })
    if (command.current?.signature !== signature)
      command.current = { signature, key: crypto.randomUUID() }
    setBusy(true)
    setMessage('')
    try {
      await reportCommunityContent(
        { targetType, targetId, reason, details: normalized || null },
        command.current.key,
      )
      command.current = null
      setOpen(false)
      // The trigger is disabled until this request settles.
      requestAnimationFrame(() => trigger.current?.focus())
      setDetails('')
      setMessage('Báo cáo đã được gửi để đội ngũ kiểm duyệt xem xét.')
    } catch {
      setMessage('Chưa thể gửi báo cáo. Nội dung được giữ lại để bạn thử lại.')
    } finally {
      setBusy(false)
    }
  }

  async function hide() {
    setBusy(true)
    setMessage('')
    try {
      await hideCommunityContent(targetType, targetId)
      onHidden?.()
    } catch {
      setMessage('Chưa thể ẩn nội dung này. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }

  async function block() {
    if (!communityProfileId) return
    setBusy(true)
    setMessage('')
    try {
      if (blocked) {
        await unblockCommunityProfile(communityProfileId)
        setBlocked(false)
        setMessage('Đã bỏ chặn thành viên.')
      } else {
        await blockCommunityProfile(communityProfileId)
        setBlocked(true)
        setMessage(
          'Đã chặn thành viên. Nội dung của hai bên sẽ không còn hiển thị sau khi rời trang.',
        )
      }
      setMenuOpen(false)
    } catch {
      setMessage('Chưa thể chặn thành viên này. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="community-safety-actions">
      <div
        ref={menu}
        className="community-safety-menu-wrap"
        onBlur={(event) => {
          if (
            event.relatedTarget &&
            !event.currentTarget.contains(event.relatedTarget)
          )
            setMenuOpen(false)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !menuOpen) return
          // Escape closes the menu, not the dialog around it.
          event.preventDefault()
          event.stopPropagation()
          setMenuOpen(false)
          trigger.current?.focus()
        }}
      >
        <button
          ref={trigger}
          className="community-safety-trigger"
          type="button"
          disabled={busy}
          aria-expanded={menuOpen}
          aria-label="Tùy chọn an toàn"
          onClick={() => setMenuOpen((value) => !value)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="5" cy="12" r="1.4" />
            <circle cx="12" cy="12" r="1.4" />
            <circle cx="19" cy="12" r="1.4" />
          </svg>
        </button>
        {menuOpen && (
          <div className="community-safety-menu">
            <button type="button" disabled={busy} onClick={() => void hide()}>
              Ẩn nội dung này
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setOpen((value) => !value)
                setMenuOpen(false)
              }}
              aria-expanded={open}
            >
              Báo cáo
            </button>
            {communityProfileId && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void block()}
              >
                {blocked ? 'Bỏ chặn thành viên' : 'Chặn thành viên'}
              </button>
            )}
          </div>
        )}
      </div>
      {open && (
        <div ref={form} className="community-report-form">
          <div className="community-report-reason">
            <label htmlFor={reasonId} id={`${reasonId}-label`}>
              Lý do
            </label>
            <LightSelect
              id={reasonId}
              labelledBy={`${reasonId}-label`}
              value={reason}
              disabled={busy}
              onChange={(value) => {
                setReason(value as ReportReason)
                command.current = null
              }}
              options={[...REASONS]}
            />
          </div>
          <label>
            Thông tin thêm (không bắt buộc)
            <textarea
              rows={3}
              maxLength={1000}
              value={details}
              onChange={(event) => {
                setDetails(event.target.value)
                command.current = null
              }}
            />
          </label>
          {reason === 'SELF_HARM_OR_CRISIS_CONCERN' && (
            <p>
              Đội ngũ sẽ ưu tiên xem xét nội dung. Nếu bạn hoặc ai đó cần hỗ trợ
              ngay, hãy mở mục “Cần hỗ trợ ngay”; báo cáo này không tự động liên
              hệ bên thứ ba.
            </p>
          )}
          <div className="community-report-actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setOpen(false)
                trigger.current?.focus()
              }}
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void submitReport()}
            >
              {busy ? 'Đang gửi…' : 'Gửi báo cáo'}
            </button>
          </div>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  )
}
