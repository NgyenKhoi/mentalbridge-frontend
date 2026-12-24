import type { Metadata } from 'next'

import { RetakeComparisonPage } from '@/features/look-back/RetakeComparisonPage'

export const metadata: Metadata = {
  title: 'Kết quả làm lại — MentalBridge',
}

export default function RetakeComparisonRoute() {
  return <RetakeComparisonPage />
}
