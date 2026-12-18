// How many days of the 14-day window each answer value stands for. The ranges are the ones the
// Product Owner approved for GAD-7 (backend docs/policies/gad7-screening-policy.md, Story 1102);
// PHQ-9 uses the same 14-day frame (owner UI fix v2, 2026-12-18). Display only: Care scores the value.
const DAYS = ['0 ngày', '1–7 ngày', '8–10 ngày', '11–14 ngày'] as const

/** Splits a label like "Vài ngày (1-7 ngày)" so the day range shows once, in its own place. */
export function answerDays(label: string, value: number) {
  return {
    text: label.replace(/\s*\([^()]*ngày[^()]*\)\s*$/, ''),
    days: DAYS[value] ?? null,
  }
}
