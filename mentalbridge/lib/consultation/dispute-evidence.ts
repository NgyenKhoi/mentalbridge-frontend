// Mirrors the consultation contract for dispute evidence images; shared by the picker and the BFF.
export const DISPUTE_EVIDENCE_MAX_IMAGES = 3
export const DISPUTE_EVIDENCE_MAX_BYTES = 5 * 1024 * 1024
export const DISPUTE_EVIDENCE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export const DISPUTE_EVIDENCE_FILE_HINT =
  'Chọn ảnh JPEG, PNG hoặc WebP, tối đa 5 MB.'

export function disputeEvidenceFileProblem(
  file: Readonly<{ type: string; size: number }>,
) {
  return !(DISPUTE_EVIDENCE_TYPES as readonly string[]).includes(file.type) ||
    file.size < 1 ||
    file.size > DISPUTE_EVIDENCE_MAX_BYTES
    ? DISPUTE_EVIDENCE_FILE_HINT
    : null
}
