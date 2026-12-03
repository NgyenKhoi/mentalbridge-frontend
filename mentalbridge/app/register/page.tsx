import Link from 'next/link'

import GoogleSignInButton from '@/features/auth/components/GoogleSignInButton'
import RegistrationForm from '@/features/auth/components/RegistrationForm'

import '../login/auth.css'

export default function RegisterPage() {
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
                aria-hidden="true"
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
              <h1>Bắt đầu hành trình</h1>
              <p>
                Tạo tài khoản để tiếp tục hành trình chăm sóc sức khỏe tinh thần
                với vai trò phù hợp của bạn.
              </p>
            </div>

            <RegistrationForm />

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
                Thử bài đánh giá ẩn danh trước
              </Link>
              <p className="anonymous-note">
                Làm bài đánh giá sức khỏe tâm thần không cần tạo tài khoản.
              </p>
            </div>

            <div className="auth-switch">
              <p>
                Đã có tài khoản?
                <Link href="/login" className="switch-link">
                  Đăng nhập ngay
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
                <span className="breathe-label">Thở ra...</span>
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
                  <path d="M4 5.5C4 4.7 4.7 4 5.5 4H16l4 4v10.5c0 .8-.7 1.5-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-13Z" />
                  <path d="M8 10h8M8 14h5" />
                </svg>
                <div>
                  <div className="fc-title">Quyền riêng tư rõ ràng</div>
                  <div className="fc-value">
                    Identity chỉ giữ dữ liệu tài khoản
                  </div>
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
                  <path d="M3 17l5-5 4 4 8-9M20 7h-6M20 7v6" />
                </svg>
                <div>
                  <div className="fc-title">Xác minh an toàn</div>
                  <div className="fc-value">Liên kết email dùng một lần</div>
                </div>
              </div>
            </div>

            <div className="auth-quote">
              <blockquote>
                &ldquo;Hành trình ngàn dặm bắt đầu từ một bước chân.&rdquo;
              </blockquote>
              <cite>— MentalBridge</cite>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
