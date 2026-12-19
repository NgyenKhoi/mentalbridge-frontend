import { VN_TIMEZONE } from '@/parity/feature-ui'

// Mobile is Vietnam-only (ADR 0054): every local day Mầm counts is a Vietnam day, like the check-in's own.
export const mamTimezone = () => VN_TIMEZONE

export function localDateInTimeZone(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

export const mamToday = (now = new Date()) =>
  localDateInTimeZone(now, mamTimezone())
