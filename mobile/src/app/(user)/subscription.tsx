import Feature from '@/commerce/SubscriptionScreen'
import { OwnerFeatureRoute } from '@/parity/OwnerFeatureRoute'

export default function Route() {
  return <OwnerFeatureRoute role="USER" component={Feature} />
}
