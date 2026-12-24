// Ported from mentalbridge/features/mam/assist/assist-motion.ts; keep in sync.
// Mầm assist animation (owner map 2026-11-30, .artifacts/mam-animation-map.md): existing looks only.
import type { MamGuideMotion } from '../core/mam-guide'

/** Asking: explaining and a point. */
export const ASK_MOTION: MamGuideMotion = { loop: 'explaining', shot: 'point' }
/** Loading. */
export const THINK_MOTION: MamGuideMotion = { loop: 'thinking' }
/** Success. */
export const OK_MOTION: MamGuideMotion = { loop: 'happy', shot: 'thumbs_up' }
/** Error. */
export const ERROR_MOTION: MamGuideMotion = { loop: 'gentle' }
/** Rating sent. */
export const SENT_MOTION: MamGuideMotion = { loop: 'gentle', shot: 'nod' }
