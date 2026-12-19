// Ported from mentalbridge/features/appointments/model/appointment-errors.ts; keep in sync.
import { ApiError } from '@/api/api-error'
import type { Appointment } from '@/appointments/appointment-contract'

/** Booking, reschedule and cancel error copy, shared by the appointments screen and Mầm assist. */
export function errorMessage(
  error: unknown,
  fallback = 'Không thể gửi yêu cầu. Vui lòng thử lại.',
) {
  if (!(error instanceof ApiError)) return fallback
  const messages: Record<string, string> = {
    PAID_PLAN_REQUIRED: 'Bạn cần gói Plus hoặc Premium để đặt lịch.',
    APPOINTMENT_CREDIT_UNAVAILABLE:
      'Không còn buổi tư vấn phù hợp cho khung giờ này.',
    APPOINTMENT_RESERVATION_LIMIT_REACHED:
      'Bạn đã đạt giới hạn lịch đang chờ, đã xác nhận hoặc đang diễn ra. Hãy hoàn tất, hủy hoặc đổi một lịch hiện có trước khi đặt thêm.',
    APPOINTMENT_SLOT_UNAVAILABLE:
      'Khung giờ vừa được người khác giữ. Hãy chọn khung giờ khác.',
    APPOINTMENT_SLOT_STALE: 'Khung giờ này không còn khả dụng.',
    APPOINTMENT_VIDEO_DISABLED:
      'Tư vấn video hiện chưa được bật. Hãy chọn chat trong ứng dụng.',
    APPOINTMENT_MODALITY_MISMATCH:
      'Hình thức tư vấn không khớp với khung giờ đã chọn.',
    APPOINTMENT_VERSION_MISMATCH:
      'Lịch hẹn vừa được cập nhật. Hãy tải lại trước khi tiếp tục.',
    APPOINTMENT_NOT_CANCELLATION_ELIGIBLE: 'Lịch hẹn này không còn có thể hủy.',
    APPOINTMENT_REPLACEMENT_NOT_ACTIVE: 'Lịch hẹn này không còn có thể đổi.',
    APPOINTMENT_CHANGE_WINDOW_CLOSED:
      'Không thể hủy hoặc đổi lịch sau khi buổi tư vấn đã bắt đầu.',
  }
  return messages[error.code] ?? fallback
}

/** Confirmed and less than 24 h away: the old session is not refunded on a change (ADR 0014). */
export function isLateConfirmed(appointment: Appointment, generatedAt: string) {
  return (
    appointment.status === 'CONFIRMED' &&
    generatedAt.length > 0 &&
    Date.parse(appointment.scheduledStartAt) - Date.parse(generatedAt) <
      24 * 60 * 60 * 1000
  )
}

export const LATE_RESCHEDULE_WARNING =
  'Lịch đã được xác nhận và còn dưới 24 giờ. Buổi tư vấn cũ sẽ không được hoàn lại, và lịch mới cần một buổi tư vấn đủ điều kiện khác.'

export const isChangeable = (appointment: Appointment | undefined) =>
  appointment?.status === 'REQUESTED' || appointment?.status === 'CONFIRMED'

/** The appointment's own wording of the format (web `appointmentModalityLabel`). */
export const appointmentModalityLabel = (
  modality: string | null | undefined,
) => (modality === 'IN_APP_VIDEO' ? 'Gọi video' : 'Chat trực tuyến')
