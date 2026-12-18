export const DISPUTE_EVIDENCE_MAX_IMAGES = 3
export const DISPUTE_EVIDENCE_MAX_BYTES = 5 * 1024 * 1024
export const DISPUTE_EVIDENCE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export function disputeEvidenceFileProblem(file: { type?: string | null; size?: number | null }) {
  return !DISPUTE_EVIDENCE_TYPES.includes(file.type as never) ||
    !file.size || file.size < 1 || file.size > DISPUTE_EVIDENCE_MAX_BYTES
    ? 'Ảnh phải là JPEG, PNG hoặc WebP và không quá 5 MB.'
    : null
}
