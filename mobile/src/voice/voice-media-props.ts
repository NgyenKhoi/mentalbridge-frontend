import type { Responses } from '@/parity/contracts'
export type VoiceMediaProps = {
  connection: Responses['connection']
  muted: boolean
  onStatus: (message: string) => void
  onError: () => void
}
