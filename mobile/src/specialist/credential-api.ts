import type { AxiosInstance } from 'axios'
import { z } from 'zod'
import { decode, type Responses } from '@/parity/contracts'
import {
  specialistProfileRequestSchema,
  type SpecialistProfileRequest,
} from './specialist-contract'
export type CredentialFile = {
  uri: string
  name: string
  mimeType: string
  size: number
}
export const credentialInput = z.object({
  title: z.string().trim().min(1).max(160),
  issuer: z.string().trim().min(1).max(160),
  issueYear: z.number().int().min(1900).max(2100),
  credentialType: z.enum(['DEGREE', 'LICENSE', 'CERTIFICATE']),
})
export function validateCredentialFile(file: CredentialFile) {
  if (
    !['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimeType) ||
    !Number.isSafeInteger(file.size) ||
    file.size < 1 ||
    file.size > 10485760 ||
    !file.uri.startsWith('file://') ||
    !file.name ||
    file.name.length > 180
  )
    throw new Error('INVALID_CREDENTIAL_FILE')
  return file
}
export function createCredentialApi(client: AxiosInstance, subject: string) {
  function owned(value: unknown) {
    const result = decode('credential', value)
    if (result.specialistAccountId !== subject)
      throw new Error('CREDENTIAL_OWNER_MISMATCH')
    return result
  }
  function amendment(value: unknown, id?: string) {
    const result = decode('amendment', value)
    if (result.specialistAccountId !== subject || (id && result.id !== id))
      throw new Error('AMENDMENT_OWNER_MISMATCH')
    return result
  }
  const path = (id: string) =>
    `/api/v1/specialist-profile/amendments/${z.uuid().parse(id)}`
  const match = (version: number) => ({
    headers: {
      'If-Match': `"${z.number().int().nonnegative().parse(version)}"`,
    },
  })
  return {
    async list() {
      const value: unknown = (
        await client.get('/api/v1/specialist-profile/documents')
      ).data
      if (!Array.isArray(value)) throw new Error('INVALID_CREDENTIAL_LIST')
      return value.map(owned)
    },
    async upload(input: z.infer<typeof credentialInput>, file: CredentialFile) {
      const body = new FormData(),
        fields = credentialInput.parse(input),
        asset = validateCredentialFile(file)
      Object.entries(fields).forEach(([key, value]) =>
        body.append(key, String(value)),
      )
      body.append('file', {
        uri: asset.uri,
        name: asset.name,
        type: asset.mimeType,
      } as unknown as Blob)
      return owned(
        (
          await client.post('/api/v1/specialist-profile/documents', body, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 30000,
          })
        ).data,
      )
    },
    async badge(item: Responses['credential'], visible: boolean) {
      const result = owned(
        (
          await client.put(
            `/api/v1/specialist-profile/documents/${z.uuid().parse(item.id)}/badge`,
            { badgeVisible: visible },
            match(item.version),
          )
        ).data,
      )
      if (result.id !== item.id) throw new Error('CREDENTIAL_MISMATCH')
      return result
    },
    async file(id: string) {
      const link = decode(
        'credentialLink',
        (
          await client.get(
            `/api/v1/specialist-profile/documents/${z.uuid().parse(id)}/file`,
          )
        ).data,
      )
      const url = new URL(link.url)
      if (url.protocol !== 'https:' || url.username || url.password)
        throw new Error('INVALID_FILE_URL')
      return link.url
    },
    async current() {
      const detail = decode(
        'amendmentDetail',
        (await client.get('/api/v1/specialist-profile/amendments/current'))
          .data,
      )
      if (
        detail.approvedProfile.accountId !== subject ||
        (detail.amendment && detail.amendment.specialistAccountId !== subject)
      )
        throw new Error('AMENDMENT_OWNER_MISMATCH')
      return detail
    },
    async start(version: number) {
      return amendment(
        (
          await client.post(
            '/api/v1/specialist-profile/amendments',
            undefined,
            match(version),
          )
        ).data,
      )
    },
    async save(item: Responses['amendment'], body: SpecialistProfileRequest) {
      const request = specialistProfileRequestSchema.parse({
        ...body,
        languages: ['vi'],
        timezone: 'Asia/Ho_Chi_Minh',
      })
      return amendment(
        (await client.put(path(item.id), request, match(item.version))).data,
        item.id,
      )
    },
    async command(
      item: Responses['amendment'],
      command: 'submit' | 'resubmit' | 'cancel',
    ) {
      return amendment(
        (
          await client.post(
            path(item.id) + '/' + command,
            undefined,
            match(item.version),
          )
        ).data,
        item.id,
      )
    },
  }
}
export type CredentialApi = ReturnType<typeof createCredentialApi>
