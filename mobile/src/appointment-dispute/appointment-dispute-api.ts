import type { AxiosInstance } from 'axios'
import { z } from 'zod'

import { ApiError } from '@/api/api-error'
import { commandKeySchema } from '@/appointments/appointment-contract'

import {
  appointmentDisputeSchema,
  openAppointmentDisputeSchema,
  appointmentDisputeEvidenceImageSchema,
  type AppointmentDisputeEvidenceImage,
  type AppointmentDispute,
  type OpenAppointmentDispute,
} from './appointment-dispute-contract'

export interface AppointmentDisputeApi {
  get(appointmentId: string): Promise<AppointmentDispute>
  open(
    appointmentId: string,
    body: OpenAppointmentDispute,
    key: string,
  ): Promise<AppointmentDispute>
  uploadEvidence?(
    appointmentId: string,
    file: { uri: string; name: string; type: string; size: number },
    key: string,
    onProgress?: (percent: number) => void,
  ): Promise<AppointmentDisputeEvidenceImage>
}

function mismatch(): never {
  throw new ApiError({
    code: 'APPOINTMENT_DISPUTE_CONTRACT_MISMATCH',
    status: 502,
    message: 'Appointment dispute response identity mismatch.',
  })
}

function path(appointmentId: string, role: 'USER' | 'SPECIALIST') {
  const id = z.uuid().parse(appointmentId)
  return {
    id,
    value: `/api/v1/${role === 'SPECIALIST' ? 'specialist/' : ''}appointments/${encodeURIComponent(id)}/dispute`,
  }
}

export function createAppointmentDisputeApi(
  client: AxiosInstance,
  role: 'USER' | 'SPECIALIST' = 'USER',
): AppointmentDisputeApi {
  return {
    async get(appointmentId) {
      const target = path(appointmentId, role)
      const value = appointmentDisputeSchema.parse(
        (await client.get(target.value)).data,
      )
      if (value.appointmentId !== target.id) mismatch()
      return value
    },
    async open(appointmentId, input, key) {
      const target = path(appointmentId, role)
      const body = openAppointmentDisputeSchema.parse(input)
      const value = appointmentDisputeSchema.parse(
        (
          await client.post(target.value, body, {
            headers: { 'Idempotency-Key': commandKeySchema.parse(key) },
          })
        ).data,
      )
      if (
        value.appointmentId !== target.id ||
        value.reasonCode !== body.reasonCode
      )
        mismatch()
      return value
    },
    async uploadEvidence(appointmentId, file, key, onProgress) {
      const target = path(appointmentId, 'USER')
      const body = new FormData()
      body.append('file', { uri: file.uri, name: file.name, type: file.type } as never)
      const value = appointmentDisputeEvidenceImageSchema.parse(
        (
          await client.post(
            `/api/v1/appointments/${encodeURIComponent(target.id)}/dispute/evidence-images`,
            body,
            {
              headers: { 'Idempotency-Key': commandKeySchema.parse(key) },
              timeout: 60_000,
              onUploadProgress: (event) => {
                if (event.total) onProgress?.(Math.round((event.loaded / event.total) * 100))
              },
            },
          )
        ).data,
      )
      return value
    },
  }
}
