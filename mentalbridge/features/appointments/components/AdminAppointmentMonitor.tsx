'use client'

import { useId, useState } from 'react'
import AdminAppointmentDisputes from './AdminAppointmentDisputes'
import AdminMessageReports from './AdminMessageReports'
import styles from './AdminAppointmentMonitor.module.css'

function Count({ value }: Readonly<{ value: number | null }>) {
  return value === null ? null : (
    <span className={styles.count} aria-label={`${value} đang chờ xử lý`}>
      {value}
    </span>
  )
}

export default function AdminAppointmentMonitor() {
  const disputesId = useId()
  const reportsId = useId()
  const [disputes, setDisputes] = useState<number | null>(null)
  const [reports, setReports] = useState<number | null>(null)

  return (
    <section className={styles.workspace}>
      <header className={styles.header}>
        <h1 className={styles.title}>Xử lý báo cáo lịch hẹn</h1>
        <p className={styles.description}>
          Báo lỗi buổi tư vấn và báo cáo tin nhắn trong cuộc trò chuyện tư vấn.
        </p>
      </header>

      <section className={styles.card} aria-labelledby={disputesId}>
        <h2 id={disputesId} className={styles.sectionTitle}>
          Báo lỗi buổi tư vấn
          <Count value={disputes} />
        </h2>
        <AdminAppointmentDisputes onOpenCount={setDisputes} />
      </section>

      <section className={styles.card} aria-labelledby={reportsId}>
        <h2 id={reportsId} className={styles.sectionTitle}>
          Báo cáo tin nhắn
          <Count value={reports} />
        </h2>
        <AdminMessageReports onOpenCount={setReports} />
      </section>
    </section>
  )
}
