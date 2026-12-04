'use client'

import { Check, Copy, MapPin, Phone, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { CRISIS_SUPPORT_CONTENT } from '@/components/crisis-support/crisis-support-content'
import LightSelect from '@/components/LightSelect'
import type {
  SafetyDirectoryEntry,
  SafetyDirectoryResponse,
  SafetyDirectoryTrigger,
} from '@/features/assessment/api/care-contract'
import { browserApiClient } from '@/lib/api/browser-client'

import './safety-directory-flow.css'

const provinces = [
  ['01', 'Hà Nội'], // taste-skill-ignore: province code, not numbering
  ['48', 'Đà Nẵng'],
  ['79', 'TP. Hồ Chí Minh'],
] as const

const typeOptions = [
  ['ALL', 'Tất cả loại'],
  ['FACILITY', 'Cơ sở'],
  ['HOTLINE', 'Đường dây'],
] as const
type TypeFilter = (typeof typeOptions)[number][0]

type LookupRequest =
  | { provinceCode: string; label: string }
  | { manualLocation: string; label: string }

type Hotline = { id: string; name: string; phone: string; note: string | null }

const fixedHotlines: Hotline[] = CRISIS_SUPPORT_CONTENT.contacts.map((c) => ({
  id: c.id,
  name: c.name,
  phone: c.displayPhone,
  note: c.availability,
}))

const digits = (phone: string) => phone.replace(/\D/g, '')
const compact = (phone: string) => phone.replace(/\s+/g, '')

function isNationwide(entry: SafetyDirectoryEntry) {
  return entry.coverage.some((c) => c.level === 'NATIONWIDE')
}

function areaLine(entry: SafetyDirectoryEntry) {
  const parts = entry.coverage.flatMap((c) =>
    [c.provinceName, c.districtName].filter(
      (v): v is string => typeof v === 'string' && v.length > 0,
    ),
  )
  return [entry.type === 'FACILITY' ? 'Cơ sở' : 'Đường dây', ...parts].join(
    ' · ',
  )
}

function reviewedDate(entry: SafetyDirectoryEntry) {
  const date = new Date(entry.reviewedAt || entry.verifiedAt)
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
}

function httpUrl(reference: string) {
  try {
    const url = new URL(reference)
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.href
      : null
  } catch {
    return null
  }
}

type CopyState = { id: string; status: 'copied' | 'failed' } | null

function PhoneActions({
  id,
  phone,
  copyLabel,
  callLabel,
  primary,
  copyState,
  onCopy,
}: {
  id: string
  phone: string
  copyLabel: string
  callLabel: string
  primary?: boolean
  copyState: CopyState
  onCopy: (id: string, phone: string) => void
}) {
  const copied = copyState?.id === id && copyState.status === 'copied'
  return (
    <>
      <div className="sd-actions">
        <button
          type="button"
          className="sd-btn"
          onClick={() => onCopy(id, phone)}
        >
          {copied ? (
            <Check aria-hidden="true" size={16} />
          ) : (
            <Copy aria-hidden="true" size={16} />
          )}
          <span>{copied ? 'Đã sao chép' : copyLabel}</span>
        </button>
        <span className="sr-only" role="status">
          {copied ? 'Đã sao chép số điện thoại' : ''}
        </span>
        <a
          className={`sd-btn ${primary ? 'sd-btn-solid' : 'sd-btn-tonal'}`}
          href={`tel:${compact(phone)}`}
        >
          <Phone aria-hidden="true" size={16} />
          <span>{callLabel}</span>
        </a>
      </div>
      {copyState?.id === id && copyState.status === 'failed' && (
        <p className="sd-copy-failed" role="alert">
          Không thể sao chép. Hãy chọn số ở trên.
        </p>
      )}
    </>
  )
}

export default function SafetyDirectoryFlow({
  trigger,
}: {
  trigger: SafetyDirectoryTrigger
}) {
  const [provinceCode, setProvinceCode] = useState('')
  const [manualLocation, setManualLocation] = useState('')
  const [needArea, setNeedArea] = useState(false)
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL')
  const [result, setResult] = useState<SafetyDirectoryResponse | null>(null)
  const [areaLabel, setAreaLabel] = useState('')
  const [lastRequest, setLastRequest] = useState<LookupRequest | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [copyState, setCopyState] = useState<CopyState>(null)
  const requestSeq = useRef(0)
  const copyTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(copyTimer.current), [])

  async function run(request: LookupRequest) {
    const seq = ++requestSeq.current
    setLastRequest(request)
    setLoading(true)
    setError(false)
    setResult(null)
    setTypeFilter('ALL')
    try {
      const body =
        'provinceCode' in request
          ? { trigger, provinceCode: request.provinceCode }
          : { trigger, manualLocation: request.manualLocation }
      const response = await browserApiClient.post<SafetyDirectoryResponse>(
        '/care/safety-directory',
        body,
      )
      if (seq !== requestSeq.current) return
      setAreaLabel(request.label)
      setResult(response.data)
    } catch {
      if (seq === requestSeq.current) setError(true)
    } finally {
      if (seq === requestSeq.current) setLoading(false)
    }
  }

  function lookup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return
    const typed = manualLocation.trim()
    if (typed) return void run({ manualLocation: typed, label: typed })
    if (provinceCode) {
      const name = provinces.find(([code]) => code === provinceCode)?.[1]
      return void run({ provinceCode, label: name ?? provinceCode })
    }
    setNeedArea(true)
  }

  function chooseProvince(code: string) {
    setProvinceCode(code)
    setManualLocation('')
    setNeedArea(false)
  }

  async function copyPhone(id: string, phone: string) {
    window.clearTimeout(copyTimer.current)
    try {
      await navigator.clipboard.writeText(compact(phone))
      setCopyState({ id, status: 'copied' })
    } catch {
      setCopyState({ id, status: 'failed' })
    }
    copyTimer.current = window.setTimeout(() => setCopyState(null), 1800)
  }

  const entries = result?.entries ?? []
  const fixedDigits = new Set(fixedHotlines.map((h) => digits(h.phone)))
  const nationwide: Hotline[] = [
    ...fixedHotlines,
    ...entries
      .filter((e) => isNationwide(e) && !fixedDigits.has(digits(e.phone)))
      .map((e) => ({
        id: e.directoryEntryId,
        name: e.name,
        phone: e.phone,
        note: null,
      })),
  ]
  const areaEntries = entries.filter((e) => !isNationwide(e))
  const shown =
    typeFilter === 'ALL'
      ? areaEntries
      : areaEntries.filter((e) => e.type === typeFilter)
  const unavailable = error || result?.state === 'UNAVAILABLE'

  return (
    <main className="safety-directory-page">
      <header className="safety-directory-hero">
        <h1>Cơ sở &amp; đường dây hỗ trợ an toàn</h1>
        <p>
          Chọn khu vực thủ công để xem các cơ sở và đường dây đã được rà soát.
          MentalBridge không xác định vị trí nền, không tự động gọi và không
          liên hệ bên thứ ba.
        </p>
        {trigger === 'POSITIVE_ITEM_9' && (
          <p className="safety-directory-trigger" role="status">
            Mục an toàn PHQ-9 đã mở luồng hỗ trợ này. Kết quả đó không xác định
            ý định, kế hoạch hay mức độ khẩn cấp.
          </p>
        )}
      </header>

      <section className="sd-hotlines" aria-labelledby="sd-hotlines-title">
        <h2 id="sd-hotlines-title">Đường dây toàn quốc</h2>
        <ul>
          {nationwide.map((hotline) => (
            <li key={hotline.id}>
              <h3>{hotline.name}</h3>
              <div className="sd-number">{hotline.phone}</div>
              {hotline.note && <div className="sd-note">{hotline.note}</div>}
              <PhoneActions
                id={hotline.id}
                phone={hotline.phone}
                copyLabel="Sao chép"
                callLabel="Gọi trực tiếp"
                primary
                copyState={copyState}
                onCopy={(id, phone) => void copyPhone(id, phone)}
              />
            </li>
          ))}
        </ul>
      </section>

      <form className="sd-search" onSubmit={lookup} noValidate>
        <div className="sd-search-row">
          <div className="sd-field">
            <span id="sd-province-label">Tỉnh/thành phố</span>
            <LightSelect
              id="sd-province"
              labelledBy="sd-province-label"
              value={provinceCode}
              placeholder="Chọn tỉnh/thành phố"
              options={provinces.map(([value, label]) => ({ value, label }))}
              onChange={chooseProvince}
            />
          </div>
          <label className="sd-field">
            <span>Hoặc nhập khu vực</span>
            <span className="sd-input">
              <Search aria-hidden="true" size={16} />
              <input
                value={manualLocation}
                onChange={(event) => {
                  setManualLocation(event.target.value)
                  setNeedArea(false)
                  if (event.target.value) setProvinceCode('')
                }}
                maxLength={120}
                placeholder="Ví dụ: Quận Ba Đình, Hà Nội"
                aria-describedby={needArea ? 'sd-need-area' : undefined}
              />
            </span>
          </label>
          <button className="btn btn-primary sd-submit" type="submit">
            {loading ? 'Đang tra cứu…' : 'Tra cứu'}
          </button>
        </div>
        {needArea && (
          <p id="sd-need-area" className="sd-need-area" role="alert">
            Hãy chọn một tỉnh/thành phố hoặc nhập khu vực để tra cứu.
          </p>
        )}
        <div className="sd-filters">
          <div role="group" aria-label="Chọn nhanh tỉnh/thành phố">
            {provinces.map(([code, name]) => (
              <button
                key={code}
                type="button"
                className="sd-chip"
                aria-pressed={provinceCode === code}
                onClick={() => chooseProvince(code)}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="sd-segment" role="group" aria-label="Lọc theo loại">
            {typeOptions.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={typeFilter === value}
                onClick={() => setTypeFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </form>

      <section className="sd-results" aria-live="polite" aria-busy={loading}>
        {loading && (
          <>
            <p className="sd-status" role="status">
              Đang tra cứu…
            </p>
            <div className="sd-grid" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="sd-skeleton" />
              ))}
            </div>
          </>
        )}
        {!loading && !result && !error && (
          <p className="sd-status">
            Chọn một khu vực rồi bấm Tra cứu để xem kết quả.
          </p>
        )}
        {!loading && unavailable && (
          <div className="safety-directory-state" role="alert">
            <h2>Tra cứu tạm thời chưa khả dụng</h2>
            <p>
              Không thể tải danh sách hỗ trợ lúc này. Bạn có thể thử lại hoặc
              chủ động tìm hỗ trợ trực tiếp tại khu vực của mình.
            </p>
            {lastRequest && (
              <button
                type="button"
                className="sd-btn sd-btn-solid"
                onClick={() => void run(lastRequest)}
              >
                Thử lại
              </button>
            )}
          </div>
        )}
        {!loading && result?.state === 'INVALID_AREA' && (
          <div className="safety-directory-state">
            <h2>Chưa xác định được khu vực</h2>
            <p>
              MentalBridge chưa nhận ra khu vực bạn nhập. Hãy chọn tỉnh/thành
              phố trong danh sách hoặc nhập lại tên tỉnh/thành, quận/huyện.
            </p>
          </div>
        )}
        {!loading && result?.state === 'EMPTY' && (
          <div className="safety-directory-state">
            <h2>Chưa có cơ sở đã rà soát tại {areaLabel}</h2>
            <p>
              Bạn có thể gọi các đường dây toàn quốc ở đầu trang trong khi chúng
              tôi bổ sung thêm.
            </p>
          </div>
        )}
        {!loading && result?.state === 'RESULTS' && (
          <>
            <h2 className="sd-results-title">{result.areaWording}</h2>
            <p className="sd-count">
              {shown.length} kết quả · {areaLabel}
            </p>
            {shown.length === 0 ? (
              <div className="safety-directory-state">
                <p>
                  {areaEntries.length === 0
                    ? 'Khu vực này chưa có cơ sở hoặc đường dây riêng đã rà soát. Bạn có thể gọi các đường dây toàn quốc ở đầu trang.'
                    : 'Không có kết quả thuộc loại này trong khu vực.'}
                </p>
                {areaEntries.length > 0 && (
                  <button
                    type="button"
                    className="sd-btn sd-btn-tonal"
                    onClick={() => setTypeFilter('ALL')}
                  >
                    Xem tất cả loại
                  </button>
                )}
              </div>
            ) : (
              <ul className="sd-grid">
                {shown.map((entry) => {
                  const source = httpUrl(entry.sourceReference)
                  const date = reviewedDate(entry)
                  return (
                    <li key={entry.directoryEntryId} className="sd-entry">
                      <div className="sd-meta">{areaLine(entry)}</div>
                      <h3>{entry.name}</h3>
                      {entry.address && (
                        <div className="sd-address">
                          <MapPin aria-hidden="true" size={16} />
                          <span>{entry.address}</span>
                        </div>
                      )}
                      <div className="sd-source">
                        {source ? (
                          <a href={source} target="_blank" rel="noreferrer">
                            {entry.sourceName}
                          </a>
                        ) : (
                          <span>{entry.sourceName}</span>
                        )}
                        {date && <span> · Đã rà soát {date}</span>}
                      </div>
                      <div className="sd-number sd-number-sm">
                        {entry.phone}
                      </div>
                      <PhoneActions
                        id={entry.directoryEntryId}
                        phone={entry.phone}
                        copyLabel="Sao chép số"
                        callLabel="Gọi số này"
                        copyState={copyState}
                        onCopy={(id, phone) => void copyPhone(id, phone)}
                      />
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
        {!loading && result && (
          <p className="safety-directory-limit">
            {result.safetyGuidance} {result.limitation}
          </p>
        )}
      </section>
    </main>
  )
}
