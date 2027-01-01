import type { components } from '@/contracts/content.generated'

export type PublicResourceDetail = components['schemas']['PublicResourceDetail']
export type PublicResourceSummary = components['schemas']['ResourceSummary']

type ResourceCatalogue = Readonly<{
  items: PublicResourceSummary[]
  hasMore: boolean
  unavailable?: boolean
  message?: string
}>

export class ResourceBrowserError extends Error {
  constructor(readonly status: number) {
    super('Resource request failed')
    this.name = 'ResourceBrowserError'
  }
}

export async function getResourceCatalogue(
  signal?: AbortSignal,
  locale?: 'vi-VN' | 'en-US',
  filter: { category?: PublicResourceSummary['category']; limit?: number } = {},
): Promise<ResourceCatalogue> {
  const query = new URLSearchParams({ limit: String(filter.limit ?? 100) })
  if (locale) query.set('locale', locale)
  if (filter.category) query.set('category', filter.category)
  const response = await fetch(`/api/resources?${query.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal,
  })
  if (!response.ok) throw new ResourceBrowserError(response.status)
  return (await response.json()) as ResourceCatalogue
}

export async function getResourceDetail(
  resourceId: string,
  contentVersion?: string,
  signal?: AbortSignal,
): Promise<PublicResourceDetail> {
  const query = new URLSearchParams()
  if (contentVersion !== undefined) query.set('contentVersion', contentVersion)
  const suffix = query.size > 0 ? `?${query.toString()}` : ''
  const response = await fetch(
    `/api/resources/${encodeURIComponent(resourceId)}${suffix}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    },
  )
  if (!response.ok) throw new ResourceBrowserError(response.status)
  return (await response.json()) as PublicResourceDetail
}
