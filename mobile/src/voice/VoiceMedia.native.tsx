import '@/video/register'
import { AudioSession } from '@livekit/react-native'
import {
  Room,
  RoomEvent,
  ParticipantKind,
  Track,
  type RemoteParticipant,
  type Participant,
} from 'livekit-client'
import { useEffect, useRef } from 'react'
import type { VoiceMediaProps } from './voice-media-props'

let audio: Promise<void> = Promise.resolve()
const audioOperation = (operation: () => Promise<void>) =>
  (audio = audio.catch(() => undefined).then(operation))
export default function VoiceMedia({
  connection,
  muted,
  onStatus,
  onError,
}: VoiceMediaProps) {
  const roomRef = useRef<Room | null>(null),
    admittedRef = useRef(false),
    mutedRef = useRef(muted),
    handlers = useRef({ onStatus, onError })
  useEffect(() => {
    mutedRef.current = muted
    handlers.current = { onStatus, onError }
  }, [muted, onStatus, onError])
  useEffect(() => {
    let active = true
    admittedRef.current = false
    const room = new Room({ singlePeerConnection: false })
    roomRef.current = room
    const admitted = (p: Participant) =>
      room.name === connection.roomName &&
      p.identity === connection.agentIdentity &&
      p.kind === ParticipantKind.AGENT
    const subscribe = (p: RemoteParticipant) => {
      for (const publication of p.trackPublications.values())
        publication.setSubscribed(
          admitted(p) && publication.kind === Track.Kind.Audio,
        )
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    const hint = (participant: Participant) => {
      if (!active || !admitted(participant)) return
      clearTimeout(timer)
      const value = participant.attributes['lk.agent.state']
      const copy: Record<string, string> = {
        initializing: 'Mầm đang chuẩn bị…',
        idle: 'Đã kết nối với Mầm',
        listening: 'Mầm đang lắng nghe',
        thinking: 'Mầm đang suy nghĩ',
        speaking: 'Mầm đang trò chuyện',
      }
      handlers.current.onStatus(copy[value ?? ''] ?? 'Đã kết nối với Mầm')
      timer = setTimeout(() => {
        if (active)
          handlers.current.onStatus(
            'Đã kết nối. Chưa cập nhật trạng thái của Mầm.',
          )
      }, 30000)
    }
    room.on(RoomEvent.ParticipantConnected, (p) => {
      subscribe(p)
      hint(p)
    })
    room.on(RoomEvent.TrackPublished, (_publication, p) => subscribe(p))
    room.on(RoomEvent.ParticipantAttributesChanged, (changed, p) => {
      if ('lk.agent.state' in changed) hint(p)
    })
    room.on(RoomEvent.Reconnecting, () =>
      handlers.current.onStatus('Đang kết nối lại…'),
    )
    room.on(RoomEvent.Reconnected, () => {
      for (const p of room.remoteParticipants.values()) {
        subscribe(p)
        hint(p)
      }
    })
    room.on(RoomEvent.Disconnected, () => {
      if (active) handlers.current.onError()
    })
    void (async () => {
      try {
        await audioOperation(AudioSession.startAudioSession)
        if (!active) return
        await room.connect(connection.serverUrl, connection.participantToken, {
          autoSubscribe: false,
        })
        if (!active) {
          await room.disconnect()
          return
        }
        if (room.name !== connection.roomName)
          throw new Error('WRONG_VOICE_ROOM')
        admittedRef.current = true
        for (const p of room.remoteParticipants.values()) {
          subscribe(p)
          hint(p)
        }
        await room.localParticipant.setMicrophoneEnabled(!mutedRef.current)
        if (active)
          handlers.current.onStatus(
            'Đã kết nối. Bạn có thể bắt đầu trò chuyện.',
          )
      } catch {
        admittedRef.current = false
        void room.localParticipant
          .setMicrophoneEnabled(false)
          .catch(() => undefined)
        void room.disconnect().catch(() => undefined)
        if (active) handlers.current.onError()
      }
    })()
    return () => {
      active = false
      admittedRef.current = false
      clearTimeout(timer)
      room.removeAllListeners()
      // Queue the whole teardown before another room can start its audio.
      void audioOperation(async () => {
        await room.localParticipant
          .setMicrophoneEnabled(false)
          .catch(() => undefined)
        try {
          await room.disconnect()
        } finally {
          await AudioSession.stopAudioSession()
        }
      }).catch(() => undefined)
      roomRef.current = null
    }
  }, [connection])
  useEffect(() => {
    const room = roomRef.current
    if (
      admittedRef.current &&
      room?.state === 'connected' &&
      room.name === connection.roomName
    )
      void room.localParticipant
        .setMicrophoneEnabled(!muted)
        .catch(() => handlers.current.onError())
  }, [muted, connection.roomName])
  return null
}
