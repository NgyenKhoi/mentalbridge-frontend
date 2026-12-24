import Feature from '@/specialist/CredentialsScreen'
import { OwnerFeatureRoute } from '@/parity/OwnerFeatureRoute'

export default function Route() {
  return <OwnerFeatureRoute role="SPECIALIST" component={Feature} />
}
