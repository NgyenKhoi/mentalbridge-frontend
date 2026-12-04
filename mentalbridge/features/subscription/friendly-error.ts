import { SubscriptionBrowserError } from './api/browser-client'

export function friendlyError(error: unknown) {
  if (error instanceof SubscriptionBrowserError) {
    if (error.code === 'PAYMENT_CHECKOUT_DISABLED')
      return 'Thanh toán chưa được mở. Thông tin gói vẫn có thể xem bình thường.'
    if (
      error.code === 'SUBSCRIPTION_PAYMENT_PENDING' ||
      error.code === 'SUBSCRIPTION_UPGRADE_PENDING'
    )
      return 'Bạn đang có một giao dịch chờ xử lý. Vui lòng hoàn tất giao dịch hiện tại trước.'
    if (error.code === 'SUBSCRIPTION_DOWNGRADE_NOT_SUPPORTED')
      return 'Gói hiện tại không hỗ trợ thay đổi theo hướng này.'
    if (error.code === 'SUBSCRIPTION_PRICING_POLICY_MISMATCH')
      return 'Gói hiện tại không thể chuyển sang gói thử nghiệm. Quyền lợi cũ vẫn được giữ nguyên.'
    if (error.code === 'UNAUTHENTICATED')
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    return 'Chưa thể xác nhận giao dịch. Hãy kiểm tra lại trạng thái trước khi thử tiếp.'
  }
  return 'Không thể tải thông tin gói lúc này. Vui lòng thử lại.'
}
