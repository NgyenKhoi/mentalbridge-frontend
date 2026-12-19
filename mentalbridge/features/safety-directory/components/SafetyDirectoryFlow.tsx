'use client'

import {
  Check,
  Copy,
  Map as MapIcon,
  MapPin,
  Phone,
  Search,
} from 'lucide-react'
import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'

import { CRISIS_SUPPORT_CONTENT } from '@/components/crisis-support/crisis-support-content'
import type {
  SafetyDirectoryEntry,
  SafetyDirectoryResponse,
  SafetyDirectoryTrigger,
} from '@/features/assessment/api/care-contract'
import { browserApiClient } from '@/lib/api/browser-client'

import type { MapPlace } from './SafetyDirectoryMap'
import './safety-directory-flow.css'

// maplibre is large and only loads after the user asks for the map (ADR 0056).
const SafetyDirectoryMap = dynamic(() => import('./SafetyDirectoryMap'), {
  ssr: false,
  loading: () => (
    <div className="sd-map" data-status="loading">
      {/* Not live: the map announces its own loading once it mounts. */}
      <p className="sd-map-note">Đang tải bản đồ…</p>
    </div>
  ),
})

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

type NearLocation = { latitude: number; longitude: number }
type LookupRequest =
  | { provinceCode: string; label: string }
  | { manualLocation: string; label: string }
  | { nearLocation: NearLocation; label: string }

// Same options as the spec: coarse fix, a cached one up to 10 minutes old is fine.
const GEOLOCATION_OPTIONS = {
  enableHighAccuracy: false,
  timeout: 8000,
  maximumAge: 600_000,
} as const
// The browser's own timeout only starts after permission is granted, so an ignored
// prompt would hide the area picker for good. This timer hands the choice back.
const PROMPT_GIVE_UP_MS = 12_000

// Beyond this, "gần bạn" would mislead: say so and show only the few closest places.
const NEAR_KM = 100
const FAR_COUNT = 3

// ~1 km: all the lookup needs, and less than the device knows.
const roundCoordinate = (value: number) => Math.round(value * 100) / 100

function distanceLine(entry: SafetyDirectoryEntry) {
  const km = entry.distanceKm
  if (typeof km !== 'number') return null
  const text =
    km < 10
      ? km.toLocaleString('vi-VN', {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        })
      : Math.round(km).toLocaleString('vi-VN')
  return `cách khoảng ${text} km`
}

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

function CallRow({
  id,
  phone,
  label,
  copyState,
  onCopy,
}: {
  id: string
  phone: string
  label: string
  copyState: CopyState
  onCopy: (id: string, phone: string) => void
}) {
  const copied = copyState?.id === id && copyState.status === 'copied'
  return (
    <>
      <div className="sd-callrow">
        <a
          className="sd-call"
          href={`tel:${compact(phone)}`}
          aria-label={`Gọi ${label}, ${phone}`}
        >
          <Phone aria-hidden="true" size={18} />
          {phone}
        </a>
        <button
          type="button"
          className="sd-copy"
          aria-label={`Sao chép số ${label}`}
          onClick={() => onCopy(id, phone)}
        >
          {copied ? (
            <Check aria-hidden="true" size={18} />
          ) : (
            <Copy aria-hidden="true" size={18} />
          )}
        </button>
        <span className="sr-only" role="status">
          {copied ? 'Đã sao chép số điện thoại' : ''}
        </span>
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
  mapKey = null,
}: {
  trigger: SafetyDirectoryTrigger
  /** Goong tile key from runtime config; without it the page shows the list only. */
  mapKey?: string | null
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
  // The page starts by asking the device where it is; pending hides the picker meanwhile.
  const [position, setPosition] = useState<'pending' | 'ok' | 'failed'>(
    'pending',
  )
  const [pickArea, setPickArea] = useState(false)
  // The map loads only after this tap: Goong then sees the area on screen.
  const [mapOpen, setMapOpen] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const requestSeq = useRef(0)
  const copyTimer = useRef<number | undefined>(undefined)
  const areaTitle = useRef<HTMLHeadingElement>(null)
  const stopLocating = useRef<() => void>(() => undefined)

  useEffect(() => () => window.clearTimeout(copyTimer.current), [])

  useEffect(() => {
    if (!navigator.geolocation) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser capability is known only here
      setPosition('failed')
      return
    }
    let settled = false
    const giveUp = window.setTimeout(() => {
      settled = true
      setPosition('failed')
    }, PROMPT_GIVE_UP_MS)
    // Choosing an area while the prompt is open wins over a late position.
    stopLocating.current = () => {
      settled = true
      window.clearTimeout(giveUp)
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (settled) return
        settled = true
        window.clearTimeout(giveUp)
        setPosition('ok')
        void run({
          nearLocation: {
            latitude: roundCoordinate(coords.latitude),
            longitude: roundCoordinate(coords.longitude),
          },
          label: 'bạn',
        })
      },
      () => {
        if (settled) return
        settled = true
        window.clearTimeout(giveUp)
        setPosition('failed')
      },
      GEOLOCATION_OPTIONS,
    )
    return () => {
      settled = true
      window.clearTimeout(giveUp)
    }
    // Mount only: the position is asked once per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The button that opened the picker is gone, so focus goes to the picker's heading.
  useEffect(() => {
    if (pickArea) areaTitle.current?.focus()
  }, [pickArea])

  async function run(request: LookupRequest) {
    const seq = ++requestSeq.current
    setLastRequest(request)
    setLoading(true)
    setError(false)
    setResult(null)
    setTypeFilter('ALL')
    setActiveId(null)
    try {
      const body =
        'provinceCode' in request
          ? { trigger, provinceCode: request.provinceCode }
          : 'manualLocation' in request
            ? { trigger, manualLocation: request.manualLocation }
            : { trigger, nearLocation: request.nearLocation }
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

  function choosePicker() {
    if (position === 'pending') {
      stopLocating.current()
      setPosition('ok')
    }
    setPickArea(true)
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
  const listed = entries.filter((e) => !isNationwide(e))
  const close = listed.filter((e) => (e.distanceKm ?? 0) <= NEAR_KM)
  const onlyFar = listed.length > 0 && close.length === 0
  const areaEntries = onlyFar ? listed.slice(0, FAR_COUNT) : close
  const shown =
    typeFilter === 'ALL'
      ? areaEntries
      : areaEntries.filter((e) => e.type === typeFilter)
  const unavailable = error || result?.state === 'UNAVAILABLE'
  const hasChoice = Boolean(provinceCode || manualLocation.trim())
  const nearRequest = lastRequest !== null && 'nearLocation' in lastRequest
  const searchingNear = position === 'pending' || (loading && nearRequest)
  const showPicker =
    !searchingNear &&
    (pickArea || !(nearRequest && result?.state === 'RESULTS'))
  const locateText = searchingNear
    ? 'Đang tìm nơi hỗ trợ gần bạn…'
    : position === 'failed'
      ? 'Không lấy được vị trí. Chọn khu vực bên dưới.'
      : ''
  const userPoint =
    lastRequest !== null && 'nearLocation' in lastRequest
      ? lastRequest.nearLocation
      : null
  const places: MapPlace[] = shown.flatMap((entry) =>
    entry.location
      ? [
          {
            id: entry.directoryEntryId,
            name: entry.name,
            latitude: entry.location.latitude,
            longitude: entry.location.longitude,
            detail: distanceLine(entry),
            phone: entry.phone,
          },
        ]
      : [],
  )
  const canMap = Boolean(mapKey) && places.length > 0
  const hasBothTypes =
    areaEntries.some((e) => e.type === 'FACILITY') &&
    areaEntries.some((e) => e.type === 'HOTLINE')

  return (
    <main className="safety-directory-page">
      <header className="safety-directory-hero sd-rise">
        <h1>Tìm nơi hỗ trợ theo khu vực</h1>
        <p>
          Xem cơ sở và đường dây đã được rà soát gần bạn, hoặc trong khu vực bạn
          chọn.
        </p>
        {trigger === 'POSITIVE_ITEM_9' && (
          <p className="safety-directory-trigger" role="status">
            Mục an toàn PHQ-9 đã mở luồng hỗ trợ này. Kết quả đó không xác định
            ý định, kế hoạch hay mức độ khẩn cấp.
          </p>
        )}
      </header>

      <section
        className="sd-hotlines sd-rise"
        style={{ '--i': 1 } as React.CSSProperties}
        aria-labelledby="sd-hotlines-title"
      >
        <h2 id="sd-hotlines-title">Đường dây toàn quốc</h2>
        <ul>
          {nationwide.map((hotline) => (
            <li key={hotline.id}>
              <div className="sd-hotline-name">
                <h3>{hotline.name}</h3>
                {hotline.note && (
                  <span className="sd-note">{hotline.note}</span>
                )}
              </div>
              <CallRow
                id={hotline.id}
                phone={hotline.phone}
                label={hotline.name}
                copyState={copyState}
                onCopy={(id, phone) => void copyPhone(id, phone)}
              />
            </li>
          ))}
        </ul>
      </section>

      <div className="sd-locate-wrap">
        <p className="sd-locate" role="status">
          {searchingNear && <span className="sd-spinner" aria-hidden="true" />}
          {locateText}
        </p>
        {searchingNear && (
          <p className="sd-privacy">
            Vị trí chỉ dùng một lần để tìm nơi gần bạn và không được lưu lại.
          </p>
        )}
        {position === 'pending' && (
          <button type="button" className="sd-link" onClick={choosePicker}>
            Chọn khu vực
          </button>
        )}
      </div>

      {showPicker && (
        <form
          className="sd-search sd-rise"
          style={{ '--i': 2 } as React.CSSProperties}
          onSubmit={lookup}
          noValidate
        >
          <h2 id="sd-area-title" ref={areaTitle} tabIndex={-1}>
            Khu vực của bạn
          </h2>
          <div
            role="group"
            aria-labelledby="sd-area-title"
            className="sd-chips"
          >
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
          <div className="sd-search-row">
            <label className="sd-input">
              <Search aria-hidden="true" size={18} />
              <input
                aria-label="Hoặc nhập khu vực"
                value={manualLocation}
                onChange={(event) => {
                  setManualLocation(event.target.value)
                  setNeedArea(false)
                  if (event.target.value) setProvinceCode('')
                }}
                maxLength={120}
                placeholder="Ví dụ: Đà Nẵng"
                aria-describedby={hasChoice ? undefined : 'sd-need-area'}
              />
            </label>
            <button
              className="btn btn-primary sd-submit"
              type="submit"
              aria-disabled={!hasChoice || undefined}
              data-idle={!hasChoice || undefined}
              aria-describedby={hasChoice ? undefined : 'sd-need-area'}
            >
              {loading ? 'Đang tra cứu…' : 'Tra cứu'}
            </button>
          </div>
          {!hasChoice && (
            <p
              id="sd-need-area"
              className="sd-need-area"
              role={needArea ? 'alert' : undefined}
              data-attention={needArea || undefined}
            >
              Hãy chọn một tỉnh/thành phố hoặc nhập khu vực để tra cứu.
            </p>
          )}
        </form>
      )}

      <section className="sd-results" aria-live="polite" aria-busy={loading}>
        {loading && (
          <>
            <p className="sr-only" role="status">
              Đang tra cứu…
            </p>
            <div className="sd-grid" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="sd-skeleton">
                  <span style={{ width: '60%' }} />
                  <span style={{ width: '35%' }} />
                  <span style={{ width: '80%' }} />
                  <span style={{ width: '45%', height: 44 }} />
                </div>
              ))}
            </div>
          </>
        )}
        {!loading && unavailable && (
          <div className="safety-directory-state sd-rise" role="alert">
            <h2>Chưa tra cứu được lúc này</h2>
            <p>
              Danh sách chưa tải được. Bạn có thể thử lại, hoặc gọi 112 (khẩn
              cấp) và 115 (cấp cứu y tế) ở trên.
            </p>
            {lastRequest && (
              <button
                type="button"
                className="sd-btn"
                onClick={() => void run(lastRequest)}
              >
                Thử lại
              </button>
            )}
          </div>
        )}
        {!loading && result?.state === 'INVALID_AREA' && (
          <div className="safety-directory-state sd-rise">
            <h2>Chưa xác định được khu vực</h2>
            <p>
              MentalBridge chưa nhận ra khu vực bạn nhập. Hãy chọn tỉnh/thành
              phố trong danh sách hoặc nhập lại tên tỉnh/thành phố.
            </p>
          </div>
        )}
        {!loading && result?.state === 'EMPTY' && (
          <div className="safety-directory-state sd-rise">
            <h2>
              {nearRequest
                ? 'Chưa có cơ sở đã rà soát gần bạn'
                : 'Chưa có cơ sở đã rà soát ở khu vực này'}
            </h2>
            <p>
              {nearRequest
                ? 'Hãy chọn khu vực bên trên để tìm tiếp.'
                : `Chúng tôi chưa có nơi đã rà soát tại ${areaLabel}.`}{' '}
              Bạn vẫn có thể gọi <a href="tel:112">112</a> (khẩn cấp) hoặc{' '}
              <a href="tel:115">115</a> (cấp cứu y tế) bất cứ lúc nào.
            </p>
          </div>
        )}
        {!loading && result?.state === 'RESULTS' && (
          <>
            <div className="sd-results-head sd-rise">
              <div>
                <h2 className="sd-results-title">
                  {nearRequest
                    ? onlyFar
                      ? `Chưa có nơi đã rà soát trong ${NEAR_KM} km quanh bạn`
                      : 'Nơi hỗ trợ gần bạn'
                    : `Nơi hỗ trợ tại ${areaLabel}`}
                </h2>
                <p className="sd-count">
                  {onlyFar
                    ? `${shown.length} nơi có khoảng cách ngắn nhất`
                    : `${shown.length} kết quả · ${result.areaWording}`}
                </p>
              </div>
              {hasBothTypes && (
                <div
                  className="sd-segment"
                  role="group"
                  aria-label="Lọc theo loại"
                >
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
              )}
              {nearRequest && !pickArea && (
                <button
                  type="button"
                  className="sd-link"
                  onClick={choosePicker}
                >
                  Chọn khu vực khác
                </button>
              )}
            </div>
            {canMap && (
              <div className="sd-map-bar sd-rise">
                <button
                  type="button"
                  className="sd-map-toggle"
                  aria-expanded={mapOpen}
                  aria-controls={mapOpen ? 'sd-map-panel' : undefined}
                  onClick={() => setMapOpen((open) => !open)}
                >
                  <MapIcon aria-hidden="true" size={18} />
                  {mapOpen ? 'Ẩn bản đồ' : 'Xem trên bản đồ'}
                </button>
                <span className="sd-map-privacy">
                  Bản đồ do Goong cung cấp. Khi mở, Goong thấy khu vực bản đồ
                  đang hiển thị.
                </span>
              </div>
            )}
            <div
              className="sd-results-body"
              data-map={(canMap && mapOpen) || undefined}
            >
              {canMap && mapOpen && mapKey && (
                <div id="sd-map-panel" className="sd-map-wrap">
                  <SafetyDirectoryMap
                    tileKey={mapKey}
                    places={places}
                    user={userPoint}
                    activeId={activeId}
                    onActivate={setActiveId}
                  />
                </div>
              )}
              {shown.length === 0 ? (
                <div className="safety-directory-state sd-rise">
                  <p>
                    {areaEntries.length === 0
                      ? 'Khu vực này chưa có cơ sở hoặc đường dây riêng đã rà soát. Bạn có thể gọi các đường dây toàn quốc ở đầu trang.'
                      : 'Không có kết quả thuộc loại này trong khu vực.'}
                  </p>
                  {areaEntries.length > 0 && (
                    <button
                      type="button"
                      className="sd-btn"
                      onClick={() => setTypeFilter('ALL')}
                    >
                      Xem tất cả loại
                    </button>
                  )}
                </div>
              ) : (
                <ul className="sd-grid">
                  {shown.map((entry, index) => {
                    const source = httpUrl(entry.sourceReference)
                    const date = reviewedDate(entry)
                    return (
                      <li
                        key={entry.directoryEntryId}
                        className="sd-entry sd-rise"
                        style={{ '--i': index } as React.CSSProperties}
                        data-active={
                          (mapOpen && activeId === entry.directoryEntryId) ||
                          undefined
                        }
                        onMouseEnter={
                          mapOpen && entry.location
                            ? () => setActiveId(entry.directoryEntryId)
                            : undefined
                        }
                        onFocus={
                          mapOpen && entry.location
                            ? () => setActiveId(entry.directoryEntryId)
                            : undefined
                        }
                      >
                        <h3>{entry.name}</h3>
                        <p className="sd-meta">
                          {[areaLine(entry), distanceLine(entry)]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        {entry.address && (
                          <p className="sd-address">
                            <MapPin aria-hidden="true" size={16} />
                            <span>{entry.address}</span>
                          </p>
                        )}
                        <CallRow
                          id={entry.directoryEntryId}
                          phone={entry.phone}
                          label={entry.name}
                          copyState={copyState}
                          onCopy={(id, phone) => void copyPhone(id, phone)}
                        />
                        <p className="sd-source">
                          {date && <span>Đã rà soát {date} · </span>}
                          {source ? (
                            <a href={source} target="_blank" rel="noreferrer">
                              {entry.sourceName}
                            </a>
                          ) : (
                            <span>{entry.sourceName}</span>
                          )}
                        </p>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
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
