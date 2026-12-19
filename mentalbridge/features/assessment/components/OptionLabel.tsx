import { answerDays } from '../answer-days'

import './option-label.css'

/** A PHQ-9 / GAD-7 answer with its day range on the right, e.g. "Vài ngày · 1–7 ngày". */
export function OptionLabel({
  label,
  value,
}: Readonly<{ label: string; value: number }>) {
  const { text, days } = answerDays(label, value)
  return (
    <>
      <span>{text}</span>
      {days && <small className="option-days">{days}</small>}
    </>
  )
}
