import Link from 'next/link'

import GoogleSignInButton from '@/features/auth/components/GoogleSignInButton'
import LoginForm from '@/features/auth/components/LoginForm'

import './auth.css'

const GOOGLE_NOTICES: Readonly<Record<string, string>> = {
  failed: 'Chưa đăng nhập được bằng Google. Bạn hãy thử lại.',
  unverified:
    'Google chưa xác minh email này. Hãy đăng nhập bằng email và mật khẩu, hoặc chọn tài khoản Google khác.',
  blocked:
    'Tài khoản gắn với email này hiện không đăng nhập được. Hãy liên hệ đội hỗ trợ MentalBridge.',
  unavailable:
    'Đăng nhập bằng Google đang tạm gián đoạn. Hãy đăng nhập bằng email và mật khẩu.',
  'role-mismatch':
    'Email này đã có tài khoản với vai trò khác. Hãy đăng nhập vào tài khoản hiện có hoặc dùng email khác để đăng ký với vai trò đã chọn.',
}

export default async function LoginPage(props: PageProps<'/login'>) {
  const { credential, logout, google } = await props.searchParams
  const googleNotice =
    typeof google === 'string' ? GOOGLE_NOTICES[google] : undefined
  const notice =
    credential === 'reset'
      ? 'Mật khẩu đã được đặt lại. Hãy đăng nhập bằng mật khẩu mới.'
      : credential === 'changed'
        ? 'Mật khẩu đã được thay đổi và các phiên cũ đã được đăng xuất.'
        : undefined
  return (
    <div className="auth-layout">
      <div className="auth-container">
        <div className="auth-form-side">
          <div className="auth-form-container">
            <Link href="/" className="auth-logo">
              <svg
                className="mark"
                viewBox="0 0 40 40"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M4 26C10 14 30 14 36 26"
                  stroke="#1E4A43"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <circle cx="8" cy="27" r="3" fill="#E1A651" />
                <circle cx="32" cy="27" r="3" fill="#3D7A6E" />
              </svg>
              <span>MentalBridge</span>
            </Link>

            <div className="auth-header">
              <h1>Chào mừng trở lại</h1>
              <p>
                Đăng nhập để tiếp tục hành trình chăm sóc sức khỏe tinh thần của
                bạn.
              </p>
            </div>

            <LoginForm
              notice={notice}
              warning={
                logout === 'unconfirmed'
                  ? 'Đã đăng xuất trên thiết bị này. Chưa xác nhận được trạng thái đăng xuất trên các thiết bị khác; vui lòng thử lại sau khi đăng nhập.'
                  : googleNotice
              }
            />

            <div className="anonymous-cta">
              <div className="divider">
                <span>hoặc</span>
              </div>
              <GoogleSignInButton />
              <Link
                href="/assessment/anonymous"
                className="btn btn-outline anonymous-btn"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M9 11l2 2 4-4M20 7v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7l4-4h8l4 4Z" />
                </svg>
                Tiếp tục ẩn danh với bài đánh giá
              </Link>
              <p className="anonymous-note">
                Làm bài đánh giá sức khỏe tinh thần không cần đăng ký.
              </p>
            </div>

            <div className="auth-switch">
              <p>
                Chưa có tài khoản?
                <Link href="/register" className="switch-link">
                  Đăng ký ngay
                </Link>
              </p>
            </div>
          </div>
        </div>

        <div className="auth-visual-side">
          <div className="auth-visual-container">
            <div className="auth-breathe-stage">
              <div className="orbit orbit-1" aria-hidden="true">
                <span className="orbit-dot amber-dot" />
              </div>
              <div className="orbit orbit-2" aria-hidden="true">
                <span className="orbit-dot teal-dot" />
              </div>
              <div className="breathe-ring r1" />
              <div className="breathe-ring r2" />
              <div className="breathe-blob">
                <span className="breathe-label">Hít vào...</span>
              </div>
            </div>

            <div className="auth-float-card fc-1">
              <div className="float-inner">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M9 11l2 2 4-4M20 7v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7l4-4h8l4 4Z" />
                </svg>
                <div>
                  <div className="fc-title">An toàn và bảo mật</div>
                  <div className="fc-value">Phiên đăng nhập riêng tư</div>
                </div>
              </div>
            </div>

            <div className="auth-float-card fc-2">
              <div className="float-inner">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M20 21c0-4-3.6-6-8-6s-8 2-8 6M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
                </svg>
                <div>
                  <div className="fc-title">Không gian phù hợp</div>
                  <div className="fc-value">Theo quyền tài khoản</div>
                </div>
              </div>
            </div>

            <div className="auth-quote">
              <blockquote>
                “Bước đầu tiên không cần phải lớn, chỉ cần bạn dám bắt đầu.”
              </blockquote>
              <cite>— MentalBridge</cite>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
