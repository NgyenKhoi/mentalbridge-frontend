import { browserApiClient } from '@/lib/api/browser-client'
import type { SafetyDirectoryAdminEntry } from './content-validation'

export type { SafetyDirectoryAdminEntry }

export type SafetyDirectoryEntryInput = {
  name: string
  type: 'FACILITY' | 'HOTLINE'
  phone: string
  address: string | null
  coverage: {
    level: 'NATIONWIDE' | 'PROVINCE' | 'DISTRICT'
    provinceCode: string | null
    provinceName: string | null
    districtCode: string | null
    districtName: string | null
  }[]
  location: { latitude: number; longitude: number } | null
  sourceName: string
  sourceReference: string
  sourceRetrievedAt: string
}

const base = '/admin/safety-directory/entries'

export const safetyDirectoryAdminApi = {
  async list() {
    const response =
      await browserApiClient.get<SafetyDirectoryAdminEntry[]>(base)
    return response.data
  },
  async create(input: SafetyDirectoryEntryInput, idempotencyKey: string) {
    const response = await browserApiClient.post<SafetyDirectoryAdminEntry>(
      base,
      input,
      { headers: { 'Idempotency-Key': idempotencyKey } },
    )
    return response.data
  },
  async update(id: string, version: number, input: SafetyDirectoryEntryInput) {
    const response = await browserApiClient.patch<SafetyDirectoryAdminEntry>(
      `${base}/${id}`,
      input,
      { params: { version } },
    )
    return response.data
  },
  async review(id: string, version: number) {
    const response = await browserApiClient.post<SafetyDirectoryAdminEntry>(
      `${base}/${id}/review`,
      {},
      { params: { version } },
    )
    return response.data
  },
  async deactivate(id: string, version: number) {
    const response = await browserApiClient.post<SafetyDirectoryAdminEntry>(
      `${base}/${id}/deactivate`,
      {},
      { params: { version } },
    )
    return response.data
  },
}
