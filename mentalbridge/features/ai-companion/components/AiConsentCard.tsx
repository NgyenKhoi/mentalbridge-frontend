'use client'

import { useEffect, useId, useRef } from 'react'

import AiConsentLink from '@/features/mam/AiConsentLink'

import styles from './AiConsentCard.module.css'

/**
 * Shown in place of the error when a send stopped for missing AI consent (L1). Both AI levels are switched
 * in one place, the /profile section; this card says why the send stopped and links there and back.
 */
export default function AiConsentCard() {
  const titleId = useId()
  const card = useRef<HTMLElement | null>(null)
  // The send stopped here: keyboard and screen-reader users land on the reason and the way on.
  useEffect(() => {
    card.current?.focus({ preventScroll: false })
  }, [])

  return (
    <section
      ref={card}
      tabIndex={-1}
      className={styles.card}
      aria-labelledby={titleId}
    >
      <h3 id={titleId} className={styles.title}>
        Bật “AI trò chuyện” để Mầm trả lời
      </h3>
      <p className={styles.lead}>
        Mầm cần quyền này trước khi trả lời bằng AI. Bật trong Hồ sơ, rồi bấm
        “Quay lại chỗ đang làm” để gửi tiếp.
      </p>
      <AiConsentLink className={styles.primary}>
        Bật “AI trò chuyện” trong Hồ sơ
      </AiConsentLink>
    </section>
  )
}
