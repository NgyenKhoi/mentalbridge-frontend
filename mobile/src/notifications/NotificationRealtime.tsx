import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { randomUUID } from 'expo-crypto'
import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { z } from 'zod'

import { createApiClient } from '@/api/api-client'
import { credentialSchema } from '@/chat/chat-contract'
import { createChatSocketFactory, type ChatSocket } from '@/chat/chat-socket'
import { useRuntimeConfig } from '@/config/runtime-config-context'
import { secureCredentialStore } from '@/security/credential-store'

import { AchievementDialog } from './AchievementDialog'
import { createNotificationApi } from './notification-api'
import type { InboxNotification } from './notification-contract'

// Pointer only (contracts/websocket/realtime/notification-server-event-v1): the REST list stays the source of truth.
const eventSchema = z.object({
  payload: z.object({ notificationId: z.uuid() }),
})
const RETRY_BASE_MS = 2_000
const RETRY_MAX_MS = 60_000

/**
 * Signed-in USER shell: one /realtime socket for `notification.created`, no polling.
 * Each pointer (and every return to the foreground or reconnect) invalidates the notification queries; a new unread
 * ACHIEVEMENT_EARNED also opens the achievement dialog, once per notification id.
 */
export function NotificationRealtime({
  subject,
}: Readonly<{ subject: string }>) {
  const config = useRuntimeConfig()
  const queryClient = useQueryClient()
  const [binding] = useState(() => {
    const client = createApiClient({
      config,
      getBearerToken: () => secureCredentialStore.getAccessToken(),
    })
    return {
      client,
      api: createNotificationApi(client),
      factory: createChatSocketFactory(config.apiBaseUrl),
    }
  })
  const seen = useRef(new Set<string>())
  const [queue, setQueue] = useState<readonly InboxNotification[]>([])
  useEffect(() => {
    let stopped = false
    let socket: ChatSocket | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let attempt = 0
    // Raised by every close(), so an open whose credential arrives after a newer open or a background is dropped.
    let generation = 0
    const refresh = () =>
      void queryClient.invalidateQueries({ queryKey: ['notifications'] })
    const close = () => {
      generation += 1
      clearTimeout(timer)
      socket?.removeAllListeners()
      socket?.disconnect()
      socket = undefined
    }
    const retry = () => {
      close()
      if (stopped || AppState.currentState === 'background') return
      attempt += 1
      timer = setTimeout(
        () => void open(),
        Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** attempt),
      )
    }
    const created = async (value: unknown) => {
      const pointer = eventSchema.safeParse(value)
      if (!pointer.success) return
      refresh()
      const id = pointer.data.payload.notificationId
      try {
        const item = (await binding.api.list()).items.find(
          (candidate) => candidate.id === id,
        )
        if (
          !stopped &&
          item?.kind === 'ACHIEVEMENT_EARNED' &&
          !item.read &&
          !seen.current.has(id)
        ) {
          seen.current.add(id)
          setQueue((current) => [...current, item])
        }
      } catch {
        // The inbox still refreshes; only the dialog is skipped.
      }
    }
    const open = async () => {
      close()
      if (stopped || AppState.currentState === 'background') return
      const current = generation
      try {
        const credential = credentialSchema.parse(
          (await binding.client.post('/api/v1/socket-credentials')).data,
        )
        if (stopped || current !== generation) return
        const next = binding.factory(credential.accessToken, randomUUID())
        socket = next
        next.on('notification.created', (value) => void created(value))
        next.on('connect', () => {
          // Pointers are not replayed: whatever arrived while disconnected comes from the list.
          if (attempt > 0) refresh()
          attempt = 0
        })
        next.on('connect_error', retry)
        next.on('disconnect', retry)
        next.connect()
      } catch {
        retry()
      }
    }
    void open()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refresh()
        attempt = 0
        void open()
      } else if (state === 'background') close()
    })
    return () => {
      stopped = true
      subscription.remove()
      close()
    }
  }, [binding, queryClient, subject])
  const current = queue[0]
  if (!current) return null
  const next = () => setQueue((items) => items.slice(1))
  return (
    <AchievementDialog
      title={current.title}
      body={current.body}
      onLater={next}
      onOpen={() => {
        next()
        void binding.api
          .markRead(current.id)
          .catch(() => undefined)
          .finally(
            () =>
              void queryClient.invalidateQueries({
                queryKey: ['notifications'],
              }),
          )
        router.push('/(user)/rewards')
      }}
    />
  )
}
