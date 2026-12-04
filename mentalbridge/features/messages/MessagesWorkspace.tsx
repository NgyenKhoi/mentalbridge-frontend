'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useSearchParams } from 'next/navigation'
import { AlertCircle, RefreshCw } from 'lucide-react'

import { appointmentBrowserClient } from '@/features/appointments/api/browser-client'
import { canOpenChat } from '@/features/appointments/model/appointment-view'
import ExpertConversation from './ExpertConversation'
import MessagesDirectory, {
  MessagesDirectorySkeleton,
} from './MessagesDirectory'
import { groupByExpert, resolveConversation } from './messages-model'
import type { Appointment } from '@/lib/consultation/consultation-validation'
import styles from './messages.module.css'

type Loaded = { items: Appointment[]; now: number }

/**
 * USER messages: `/messages` lists experts; `?specialist=` or a deep link
 * `?appointmentId=` opens one expert's conversation on a session.
 */
export default function MessagesWorkspace() {
  const params = useSearchParams()
  const specialist = params.get('specialist')
  const appointmentId = params.get('appointmentId')

  const [state, setState] = useState<
    { kind: 'loading' } | { kind: 'error' } | ({ kind: 'ready' } & Loaded)
  >({ kind: 'loading' })

  const load = useCallback(async () => {
    setState({ kind: 'loading' })
    try {
      const response = await appointmentBrowserClient.list()
      // Only conversations that can be opened are listed.
      setState({
        kind: 'ready',
        items: (response.items || []).filter(canOpenChat),
        now: Date.now(),
      })
    } catch {
      setState({ kind: 'error' })
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load()
  }, [load])

  const ready = state.kind === 'ready' ? state : null
  const groups = useMemo(
    () => (ready ? groupByExpert(ready.items, ready.now) : []),
    [ready],
  )
  const resolved = useMemo(
    () =>
      ready
        ? resolveConversation(groups, { specialist, appointmentId }, ready.now)
        : null,
    [ready, groups, specialist, appointmentId],
  )

  // The URL follows the selected session without a navigation (replace, not push).
  const syncUrl = useCallback((id: string, expertId: string) => {
    const url = new URL(window.location.href)
    url.searchParams.set('specialist', expertId)
    url.searchParams.set('appointmentId', id)
    window.history.replaceState(null, '', url)
  }, [])

  let view: ReactNode
  if (state.kind === 'loading') {
    view = <MessagesDirectorySkeleton />
  } else if (state.kind === 'error') {
    view = (
      <div className={styles.directory}>
        <header className={styles.directoryHeader}>
          <h1>Tin nhắn với chuyên gia</h1>
        </header>
        <div className={styles.emptyBlock} role="alert">
          <AlertCircle size={28} aria-hidden="true" />
          <strong>Chưa tải được tin nhắn</strong>
          <p>
            Kiểm tra kết nối rồi thử lại. Các cuộc trò chuyện của bạn vẫn được
            giữ nguyên.
          </p>
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={() => void load()}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Thử lại
          </button>
        </div>
      </div>
    )
  } else if (resolved) {
    view = (
      <ExpertConversation
        key={resolved.group.id}
        group={resolved.group}
        initialSelectedId={resolved.selected.id}
        urlAppointmentId={appointmentId}
        now={state.now}
        onSelect={(id) => syncUrl(id, resolved.group.id)}
      />
    )
  } else {
    view = <MessagesDirectory groups={groups} now={state.now} />
  }

  return (
    <div className={styles.workspace} data-messages-workspace="true">
      {view}
    </div>
  )
}
