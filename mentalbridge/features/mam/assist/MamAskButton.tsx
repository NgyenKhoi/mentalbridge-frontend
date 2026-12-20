'use client'

import { Sparkles } from 'lucide-react'

import styles from './MamAskButton.module.css'

/** "Nhờ Mầm giúp": the page header's way to bring Mầm's ask back (renders nothing while Mầm is hidden). */
export function MamAskButton({
  onAsk,
}: Readonly<{ onAsk: (() => void) | null }>) {
  if (!onAsk) return null
  return (
    <button type="button" className={styles.button} onClick={onAsk}>
      <Sparkles size={16} aria-hidden="true" />
      Nhờ Mầm giúp
    </button>
  )
}
