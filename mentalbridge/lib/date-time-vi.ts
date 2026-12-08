/** "11:44, 4/12/2026": hours and minutes only (no seconds on user screens), then the date. */
export function formatDateTimeVi(value: string | number | Date) {
  const date = new Date(value)
  const time = date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${time}, ${date.toLocaleDateString('vi-VN')}`
}
