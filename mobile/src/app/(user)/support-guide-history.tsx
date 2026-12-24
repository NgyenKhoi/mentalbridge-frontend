import Feature from '@/look-back/SupportGuideHistoryScreen'
import { OwnerFeatureRoute } from '@/parity/OwnerFeatureRoute'

export default function Route() {
  return <OwnerFeatureRoute role="USER" component={Feature} />
}
