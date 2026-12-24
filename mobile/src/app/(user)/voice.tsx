import Feature from '@/voice/VoiceCallScreen'
import { OwnerFeatureRoute } from '@/parity/OwnerFeatureRoute'

export default function Route() {
  return <OwnerFeatureRoute role="USER" component={Feature} />
}
