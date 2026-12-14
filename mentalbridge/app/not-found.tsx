import Link from 'next/link'

import styles from './not-found.module.css'

export default function NotFound() {
  return (
    <main className={styles.page}>
      <h1>Không tìm thấy trang này</h1>
      <p>Đường dẫn có thể đã đổi hoặc không còn tồn tại.</p>
      <Link href="/" className="btn btn-primary">
        Về trang chủ
      </Link>
    </main>
  )
}
