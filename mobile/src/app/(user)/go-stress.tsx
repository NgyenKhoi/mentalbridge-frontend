import StressChapterScreen from '@/stress/StressChapterScreen'
import { OwnerFeatureRoute } from '@/parity/OwnerFeatureRoute'

export default function Route() {
  return <OwnerFeatureRoute role="USER" component={StressChapterScreen} />
}
