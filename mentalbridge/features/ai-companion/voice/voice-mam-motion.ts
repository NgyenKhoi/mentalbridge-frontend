import type {
  MamLoopingBehavior,
  MamOneShot,
} from '@/features/mam/mam-contract'

import type { Expression } from './media'

/** Above this loudness the Agent counts as audibly speaking. */
export const VOICED = 0.06
/** Silence shorter than this stays inside one phrase (a breath between words). */
export const PHRASE_GAP_MS = 450
/** The comforting hug at the start of a comfort reply lasts at most this long. */
export const HUG_MS = 2600

/** Loop pose while Mầm is audibly speaking phrase `phrase` (1-based) of a reply. */
export function phrasePose(
  phrase: number,
  expression: Expression,
  hugging: boolean,
): MamLoopingBehavior {
  if (expression === 'comfort') return hugging ? 'sit_hug' : 'gentle'
  // Alternate the talking face and the explaining hands so a long reply never loops one pose.
  return phrase % 2 === 0 ? 'explaining' : 'speaking'
}

/** A small gesture at the start of a phrase: a nod on every third phrase after the first. Comfort stays still. */
export function phraseGesture(
  phrase: number,
  expression: Expression,
): MamOneShot | null {
  if (expression === 'comfort' || phrase < 2) return null
  return phrase % 3 === 0 ? 'nod' : null
}

/** Fast attack, slow release: the body follows each syllable without trembling. */
export function smoothLevel(previous: number, raw: number) {
  return previous + (raw - previous) * (raw > previous ? 0.5 : 0.15)
}
