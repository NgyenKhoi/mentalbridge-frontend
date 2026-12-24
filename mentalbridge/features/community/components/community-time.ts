const UNITS: ReadonlyArray<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['week', 604_800],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
]

export function timeAgo(value: string) {
  const seconds = Math.round((Date.parse(value) - Date.now()) / 1000)
  if (Math.abs(seconds) < 60) return 'Vừa xong'
  const [unit, size] = UNITS.find(([, size]) => Math.abs(seconds) >= size)!
  return new Intl.RelativeTimeFormat('vi', { numeric: 'auto' }).format(
    Math.trunc(seconds / size),
    unit,
  )
}
