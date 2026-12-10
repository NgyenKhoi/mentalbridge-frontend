import type { HelpfulActivityEntry } from './look-back-view-model'
import styles from './HelpfulList.module.css'

interface HelpfulListProps {
  activities: HelpfulActivityEntry[]
  insight?: string
}

export function HelpfulList({ activities, insight }: HelpfulListProps) {
  const visible = activities.slice(0, 3)

  return (
    <section aria-labelledby="helpful-heading" className={styles.card}>
      <h2 id="helpful-heading" className={styles.title}>
        Điều có vẻ giúp bạn
      </h2>

      {visible.length > 0 ? (
        <ul className={styles.list}>
          {visible.map((act, index) => (
            <li key={index} className={styles.item}>
              <div className={styles.itemBody}>
                <p className={styles.itemTitle}>{act.title}</p>
                {act.reflection && (
                  <p className={styles.reflection}>“{act.reflection}”</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.emptyText}>
          Chưa có ghi nhận hoạt động nổi bật trong phần này.
        </p>
      )}

      {insight && <p className={styles.insightBox}>{insight}</p>}

      <p className={styles.disclaimer}>
        Đây là điều đi cùng nhau trong dữ liệu của bạn, chưa chắc là nguyên
        nhân.
      </p>
    </section>
  )
}
