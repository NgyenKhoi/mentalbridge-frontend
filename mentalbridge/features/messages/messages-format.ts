import type { Appointment } from '@/lib/consultation/consultation-validation'

const zone = (a: Appointment) => a.timezone || 'Asia/Ho_Chi_Minh'

const timeFmt = (a: Appointment) =>
  new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: zone(a),
  })

export function sessionTimeRange(a: Appointment) {
  const fmt = timeFmt(a)
  return `${fmt.format(new Date(a.scheduledStartAt))} – ${fmt.format(new Date(a.scheduledEndAt))}`
}

export function sessionMinutes(a: Appointment) {
  const ms = Date.parse(a.scheduledEndAt) - Date.parse(a.scheduledStartAt)
  return Math.max(15, Math.round(ms / 60_000))
}

/** 04/12 */
export function sessionShortDate(a: Appointment) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    timeZone: zone(a),
  }).format(new Date(a.scheduledStartAt))
}

/** Thứ Năm, 04 tháng 12, 2026 */
export function sessionFullDate(a: Appointment) {
  const text = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: zone(a),
  }).format(new Date(a.scheduledStartAt))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function messageClock(a: Appointment, sentAt: string) {
  return timeFmt(a).format(new Date(sentAt))
}
