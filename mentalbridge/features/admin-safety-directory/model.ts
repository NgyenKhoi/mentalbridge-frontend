import type {
  SafetyDirectoryAdminEntry,
  SafetyDirectoryEntryInput,
} from '@/lib/content/safety-directory-admin'

export const PROVINCES = [
  ['01', 'Hà Nội'], // taste-skill-ignore: province code, not numbering
  ['48', 'Đà Nẵng'],
  ['79', 'TP. Hồ Chí Minh'],
] as const

// A reviewed entry shows to users for this long (policy: 90-day window).
const VALID_DAYS = 90

export type DisplayState = 'PENDING' | 'CURRENT' | 'EXPIRED' | 'OFF'

export const STATE_LABEL: Record<DisplayState, string> = {
  PENDING: 'Chờ duyệt',
  CURRENT: 'Đang hiển thị',
  EXPIRED: 'Hết hạn',
  OFF: 'Đã tắt',
}

// INACTIVE with no review yet is still waiting for its first review, not "turned off".
export function displayState(entry: SafetyDirectoryAdminEntry): DisplayState {
  if (entry.reviewState === 'CURRENT') return 'CURRENT'
  if (entry.reviewState === 'STALE') return 'EXPIRED'
  if (entry.reviewState === 'INACTIVE' && entry.reviewedAt) return 'OFF'
  return 'PENDING'
}

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
})

export const formatDate = (value: string) => dateFormat.format(new Date(value))

export function validUntil(entry: SafetyDirectoryAdminEntry) {
  if (displayState(entry) !== 'CURRENT' || !entry.verifiedAt) return null
  return formatDate(
    new Date(
      Date.parse(entry.verifiedAt) + VALID_DAYS * 86_400_000,
    ).toISOString(),
  )
}

export function coverageLine(entry: SafetyDirectoryAdminEntry) {
  const names = entry.coverage.map((item) =>
    item.level === 'NATIONWIDE'
      ? 'Toàn quốc'
      : [item.districtName, item.provinceName].filter(Boolean).join(', '),
  )
  return [...new Set(names)].join(' · ')
}

const plain = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()

export function matchesSearch(entry: SafetyDirectoryAdminEntry, query: string) {
  const needle = plain(query.trim())
  return (
    !needle || plain(`${entry.name} ${entry.address ?? ''}`).includes(needle)
  )
}

export function mapUrl({
  latitude,
  longitude,
}: {
  latitude: number
  longitude: number
}) {
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`
}

export type FormValues = {
  name: string
  type: 'FACILITY' | 'HOTLINE'
  phone: string
  address: string
  coverageLevel: 'NATIONWIDE' | 'PROVINCE'
  provinceCode: string
  latitude: string
  longitude: string
  sourceName: string
  sourceReference: string
  sourceRetrievedDate: string
}

export type FormErrors = Partial<Record<keyof FormValues, string>>

type Coverage = SafetyDirectoryEntryInput['coverage']

export const todayInVietnam = () =>
  new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })

export function emptyForm(): FormValues {
  return {
    name: '',
    type: 'FACILITY',
    phone: '',
    address: '',
    coverageLevel: 'PROVINCE',
    provinceCode: '',
    latitude: '',
    longitude: '',
    sourceName: '',
    sourceReference: '',
    sourceRetrievedDate: todayInVietnam(),
  }
}

// The form only edits one nationwide or one supported province; any other coverage
// (several areas, districts) is kept as it is instead of being silently rewritten.
export function formFromEntry(entry: SafetyDirectoryAdminEntry): {
  values: FormValues
  lockedCoverage: Coverage | null
} {
  const [only] = entry.coverage
  const simple =
    entry.coverage.length === 1 &&
    (only.level === 'NATIONWIDE' ||
      (only.level === 'PROVINCE' &&
        PROVINCES.some(([code]) => code === only.provinceCode)))
  return {
    lockedCoverage: simple ? null : [...entry.coverage],
    values: {
      name: entry.name,
      type: entry.type,
      phone: entry.phone,
      address: entry.address ?? '',
      coverageLevel: only?.level === 'NATIONWIDE' ? 'NATIONWIDE' : 'PROVINCE',
      provinceCode: only?.provinceCode ?? '',
      latitude: entry.location ? String(entry.location.latitude) : '',
      longitude: entry.location ? String(entry.location.longitude) : '',
      sourceName: entry.sourceName,
      sourceReference: entry.sourceReference,
      sourceRetrievedDate: new Date(entry.sourceRetrievedAt).toLocaleDateString(
        'sv-SE',
        { timeZone: 'Asia/Ho_Chi_Minh' },
      ),
    },
  }
}

// A number, or the error text.
function coordinate(raw: string, min: number, max: number, label: string) {
  const text = raw.trim().replace(',', '.')
  const value = Number(text)
  if (text === '' || !Number.isFinite(value)) return `${label} phải là số.`
  if (value < min || value > max)
    return `${label} nằm trong khoảng ${min} đến ${max}.`
  return value
}

function validUrl(value: string) {
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol)
  } catch {
    return false
  }
}

export function validateForm(
  values: FormValues,
  lockedCoverage: Coverage | null,
):
  | { errors: FormErrors; input: null }
  | { errors: null; input: SafetyDirectoryEntryInput } {
  const errors: FormErrors = {}
  const name = values.name.trim()
  const phone = values.phone.trim()
  const address = values.address.trim()
  const sourceName = values.sourceName.trim()
  const sourceReference = values.sourceReference.trim()

  if (!name) errors.name = 'Nhập tên cơ sở.'
  else if (name.length > 200) errors.name = 'Tên tối đa 200 ký tự.'
  if (!phone) errors.phone = 'Nhập số điện thoại.'
  else if (phone.length > 64) errors.phone = 'Số điện thoại tối đa 64 ký tự.'
  if (values.type === 'FACILITY' && !address)
    errors.address = 'Cơ sở cần có địa chỉ.'
  else if (address.length > 500) errors.address = 'Địa chỉ tối đa 500 ký tự.'
  if (
    !lockedCoverage &&
    values.coverageLevel === 'PROVINCE' &&
    !values.provinceCode
  )
    errors.provinceCode = 'Chọn tỉnh/thành phố.'
  if (!sourceName) errors.sourceName = 'Nhập tên nguồn.'
  if (!sourceReference) errors.sourceReference = 'Nhập đường dẫn nguồn.'
  else if (!validUrl(sourceReference) || sourceReference.length > 2000)
    errors.sourceReference =
      'Đường dẫn phải bắt đầu bằng http:// hoặc https://.'
  if (!values.sourceRetrievedDate)
    errors.sourceRetrievedDate = 'Chọn ngày lấy nguồn.'
  else if (values.sourceRetrievedDate > todayInVietnam())
    errors.sourceRetrievedDate = 'Ngày lấy nguồn không thể ở tương lai.'

  const hasLat = values.latitude.trim() !== ''
  const hasLng = values.longitude.trim() !== ''
  let location: SafetyDirectoryEntryInput['location'] = null
  if (hasLat !== hasLng) {
    errors[hasLat ? 'longitude' : 'latitude'] =
      'Nhập đủ vĩ độ và kinh độ, hoặc để trống cả hai.'
  } else if (hasLat) {
    const lat = coordinate(values.latitude, -90, 90, 'Vĩ độ')
    const lng = coordinate(values.longitude, -180, 180, 'Kinh độ')
    if (typeof lat === 'string') errors.latitude = lat
    if (typeof lng === 'string') errors.longitude = lng
    if (typeof lat === 'number' && typeof lng === 'number')
      location = { latitude: lat, longitude: lng }
  }
  if (Object.keys(errors).length > 0) return { errors, input: null }

  const coverage: Coverage =
    lockedCoverage ??
    (values.coverageLevel === 'NATIONWIDE'
      ? [
          {
            level: 'NATIONWIDE',
            provinceCode: null,
            provinceName: null,
            districtCode: null,
            districtName: null,
          },
        ]
      : [
          {
            level: 'PROVINCE',
            provinceCode: values.provinceCode,
            provinceName:
              PROVINCES.find(([code]) => code === values.provinceCode)?.[1] ??
              '',
            districtCode: null,
            districtName: null,
          },
        ])
  return {
    errors: null,
    input: {
      name,
      type: values.type,
      phone,
      address: address || null,
      coverage,
      location,
      sourceName,
      sourceReference,
      sourceRetrievedAt: `${values.sourceRetrievedDate}T00:00:00+07:00`,
    },
  }
}
