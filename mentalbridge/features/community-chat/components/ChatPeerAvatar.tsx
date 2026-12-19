import CommunityAvatar from '@/features/community/components/CommunityAvatar'
import type { ChatPeer } from '../api/community-chat-contract'
import styles from './CommunityChatWorkspace.module.css'

function initials(name: string) {
  return name
    .split(/\s+/u)
    .slice(-2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

// A member without a chosen avatar keeps the chat's initials mark.
export default function ChatPeerAvatar({
  peer,
}: Readonly<{ peer?: ChatPeer }>) {
  if (peer?.state === 'AVAILABLE' && (peer.avatarPreset || peer.avatarImage))
    return (
      <span
        className={`${styles.avatar} ${styles.avatarChosen}`}
        aria-hidden="true"
      >
        <CommunityAvatar
          displayName={peer.displayName}
          avatarPreset={peer.avatarPreset ?? null}
          avatarImage={peer.avatarImage}
        />
      </span>
    )
  return (
    <span className={styles.avatar} aria-hidden="true">
      {peer?.state === 'AVAILABLE' ? initials(peer.displayName) : '—'}
    </span>
  )
}
