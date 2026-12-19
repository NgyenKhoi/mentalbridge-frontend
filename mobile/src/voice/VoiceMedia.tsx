import { useEffect } from 'react'
import type { VoiceMediaProps } from './voice-media-props'
export default function VoiceMedia({ onError }: VoiceMediaProps) {
  useEffect(() => onError(), [onError])
  return null
}
