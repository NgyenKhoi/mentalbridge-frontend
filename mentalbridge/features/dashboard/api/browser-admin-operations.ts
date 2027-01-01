import type { ProductJourneyMetrics } from '@/features/auth/api/identity-contract'
import type { AdminOperationsDashboardResponse } from '@/features/dashboard/types/admin-operations'

export async function getAdminOperationsDashboard() {
  const response = await fetch('/api/admin/operations/dashboard', {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  })
  if (!response.ok) {
    throw new Error(`Yêu cầu thất bại với mã trạng thái ${response.status}`)
  }
  return (await response.json()) as AdminOperationsDashboardResponse
}

export async function getProductJourneyMetrics(window: Record<string, string>) {
  const query = new URLSearchParams(window)
  const response = await fetch(
    `/api/admin/product-journey-metrics?${query.toString()}`,
    { cache: 'no-store' },
  )
  if (!response.ok) throw new Error('Unable to load product journey metrics')
  return (await response.json()) as ProductJourneyMetrics
}
