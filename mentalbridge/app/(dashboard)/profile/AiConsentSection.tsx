'use client'

import Link from 'next/link'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

import {
  AI_CONSENT_ANCHOR,
  AI_L1,
  AI_L2,
  decideAiLevel,
  readAiConsent,
  type AiConsent,
} from '@/features/mam/MamGuideConsent'
import {
  getAiDisclosure,
  type AiDisclosurePath,
} from '@/features/consent/api/browser-consent'
import {
  parseAiContextProcessingDisclosure,
  parseAiProcessingDisclosure,
} from '@/lib/care/care-validation'

type Notices = Readonly<{ l1: string; l2: string }>
type Level = 'l1' | 'l2'

async function readNotice(
  path: AiDisclosurePath,
  parse: (value: unknown) => { content: string } | null,
) {
  try {
    const response = await getAiDisclosure(path)
    return response.ok ? (parse(await response.json())?.content ?? '') : ''
  } catch {
    return ''
  }
}

/** Only a same-site path may be the way back; anything else shows no return link. */
function safeReturnTo(value: string | null) {
  return value?.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\')
    ? value
    : null
}

/**
 * The one place the two AI levels (ADR 0050) are switched on and off. Pages that need a level link here
 * (`/profile?returnTo=…#ai-consent`) instead of asking in place, and the user goes back with one click.
 */
export default function AiConsentSection() {
  const sectionRef = useRef<HTMLElement | null>(null)
  const l2ReasonId = useId()
  const [consent, setConsent] = useState<AiConsent | null>(null)
  const [notices, setNotices] = useState<Notices>({ l1: '', l2: '' })
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState<Level | null>(null)
  const [saveError, setSaveError] = useState('')
  const [returnTo, setReturnTo] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoadFailed(false)
    try {
      const [current, l1, l2] = await Promise.all([
        readAiConsent(),
        readNotice(
          '/api/care/ai-processing-disclosure',
          parseAiProcessingDisclosure,
        ),
        readNotice(
          '/api/care/ai-context-processing-disclosure',
          parseAiContextProcessingDisclosure,
        ),
      ])
      setConsent(current)
      setNotices({ l1, l2 })
    } catch {
      setLoadFailed(true)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
      if (window.location.hash !== `#${AI_CONSENT_ANCHOR}`) return
      // The page renders after its own loading state, so the browser's hash jump found nothing: do it here.
      setReturnTo(
        safeReturnTo(
          new URLSearchParams(window.location.search).get('returnTo'),
        ),
      )
      // focus() alone scrolls minimally and left the switches below the fold on phones.
      sectionRef.current?.focus({ preventScroll: true })
      sectionRef.current?.scrollIntoView?.({ block: 'start' })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const decide = async (level: Level, granted: boolean) => {
    if (saving) return
    setSaving(level)
    setSaveError('')
    try {
      await decideAiLevel(
        level === 'l1' ? AI_L1 : AI_L2,
        granted,
        crypto.randomUUID(),
      )
      setConsent((current) => current && { ...current, [level]: granted })
    } catch {
      setSaveError('Chưa lưu được lựa chọn. Bạn thử lại nhé.')
    } finally {
      setSaving(null)
    }
  }

  const l1 = consent?.l1 === true
  const l2 = consent?.l2 === true
  // Switching a level on needs its current notice; switching off never waits for anything.
  const l1Reason = !l1 && !notices.l1 ? 'Chưa tải được thông tin xử lý AI.' : ''
  const l2Reason =
    !l2 && !l1
      ? 'Bật “AI trò chuyện” trước, rồi mới bật được mục này.'
      : !l2 && !notices.l2
        ? 'Chưa tải được thông tin AI dùng bối cảnh.'
        : ''

  return (
    <section
      id={AI_CONSENT_ANCHOR}
      ref={sectionRef}
      tabIndex={-1}
      className="settings-privacy-runtime settings-ai-consent"
      aria-labelledby="ai-consent-title"
    >
      <p className="settings-group-label">Quyền dùng AI</p>
      <div>
        <div className="settings-ai-consent-head">
          <h2 id="ai-consent-title">Mầm được dùng AI đến đâu</h2>
          {returnTo && (
            <Link href={returnTo} className="btn-outline">
              Quay lại chỗ đang làm
            </Link>
          )}
        </div>
        {loadFailed ? (
          <div className="settings-runtime-state" role="alert">
            <strong>Chưa tải được quyền AI của bạn.</strong>
            <p>Chưa có lựa chọn nào bị thay đổi.</p>
            <button
              type="button"
              className="btn-outline"
              onClick={() => void load()}
            >
              Thử lại
            </button>
          </div>
        ) : !consent ? (
          <p role="status">Đang tải quyền AI…</p>
        ) : (
          <>
            <ConsentRow
              title="AI trò chuyện"
              status={
                l1
                  ? 'Đang bật — Mầm trả lời bằng AI những gì bạn gửi trong cuộc trò chuyện.'
                  : 'Đang tắt — Mầm chưa trả lời bằng AI. Tắt mục này cũng tạm dừng “AI dùng bối cảnh”.'
              }
              notice={notices.l1}
              noticeLabel="Đọc thông tin xử lý AI"
              on={l1}
              saving={saving === 'l1'}
              reason={l1Reason}
              reasonId={`${l2ReasonId}-l1`}
              onToggle={() => void decide('l1', !l1)}
            />
            <ConsentRow
              title="AI dùng bối cảnh"
              status={
                l2 && !l1
                  ? 'Tạm dừng — bật lại “AI trò chuyện” để dùng tiếp.'
                  : l2
                    ? 'Đang bật — Mầm đọc được những nguồn bạn chọn cho từng cuộc trò chuyện, như nhật ký hay kế hoạch.'
                    : 'Đang tắt — Mầm không đọc nhật ký, kế hoạch hay kết quả sàng lọc của bạn.'
              }
              notice={notices.l2}
              noticeLabel="Đọc thông tin AI dùng bối cảnh"
              on={l2}
              saving={saving === 'l2'}
              reason={l2Reason}
              reasonId={`${l2ReasonId}-l2`}
              onToggle={() => void decide('l2', !l2)}
            />
            <p className="settings-inline-note" role="status">
              {saving
                ? 'Đang ghi nhận lựa chọn của bạn…'
                : 'Bạn đổi ý lúc nào cũng được. Tắt không xóa những gì đã lưu.'}
            </p>
            {saveError && (
              <p className="settings-inline-note" role="alert">
                {saveError}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function ConsentRow({
  title,
  status,
  notice,
  noticeLabel,
  on,
  saving,
  reason,
  reasonId,
  onToggle,
}: Readonly<{
  title: string
  status: string
  notice: string
  noticeLabel: string
  on: boolean
  saving: boolean
  reason: string
  reasonId: string
  onToggle: () => void
}>) {
  return (
    <>
      <div className="settings-consent-control">
        <div>
          <strong>{title}</strong>
          <span>{status}</span>
          {reason && (
            <span id={reasonId} className="settings-ai-consent-reason">
              {reason}
            </span>
          )}
        </div>
        <button
          className="settings-privacy-switch"
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={title}
          aria-describedby={reason ? reasonId : undefined}
          aria-busy={saving || undefined}
          // Kept focusable so keyboard and screen-reader users reach the reason it points to.
          aria-disabled={reason !== '' || undefined}
          onClick={() => {
            if (reason === '') onToggle()
          }}
        >
          <span aria-hidden="true" />
        </button>
      </div>
      {notice && (
        <details className="settings-consent-details">
          <summary>{noticeLabel}</summary>
          <div>
            <p>{notice}</p>
          </div>
        </details>
      )}
    </>
  )
}
