import {
  parseProfileInput,
  type SpecialistProfileInput,
} from '@/lib/consultation/consultation-validation'

// Vietnam-only product: language and timezone are not user-editable.
export const VN_PROFILE_DEFAULTS = {
  languages: ['vi'],
  timezone: 'Asia/Ho_Chi_Minh',
} as const

export function profileFormValue(
  value: SpecialistProfileInput,
): SpecialistProfileInput {
  return {
    displayName: value.displayName,
    bio: value.bio,
    supportAreas: [...value.supportAreas],
    languages: [...VN_PROFILE_DEFAULTS.languages],
    yearsOfExperience: value.yearsOfExperience,
    timezone: VN_PROFILE_DEFAULTS.timezone,
  }
}

export const profileFieldErrors: Record<keyof SpecialistProfileInput, string> =
  {
    displayName: 'Nhập tên hiển thị (tối đa 120 ký tự).',
    bio: 'Viết giới thiệu từ 1 đến 2.000 ký tự.',
    supportAreas: 'Chọn ít nhất một lĩnh vực hỗ trợ.',
    languages: 'Thông tin hồ sơ chưa hợp lệ.',
    yearsOfExperience: 'Nhập số năm từ 0 đến 80.',
    timezone: 'Thông tin hồ sơ chưa hợp lệ.',
  }

export function validateProfileForm(value: SpecialistProfileInput) {
  return parseProfileInput(profileFormValue(value))
}

export function focusProfileError(
  panel: HTMLElement | null,
  field: keyof SpecialistProfileInput,
) {
  const target =
    panel?.querySelector<HTMLElement>(`#profile-${field} input`) ??
    panel?.querySelector<HTMLElement>(`#profile-${field}`)
  target?.focus()
}
