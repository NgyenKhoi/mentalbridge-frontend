// Mobile has no BFF: this pins the backend paths and bodies the assist hooks use that no other client covers.
import type { AxiosInstance } from 'axios'

import { createAssistApi } from './assist-api'

const appointmentId = '11111111-1111-4111-8111-111111111111'
const evaluationId = '22222222-2222-4222-8222-222222222222'

const fake = () => {
  const client = { get: jest.fn(), put: jest.fn() }
  return {
    client,
    api: createAssistApi(client as unknown as AxiosInstance, 'acct-1'),
  }
}

describe('createAssistApi', () => {
  it('reads and saves a rating on the appointment rating path, sending only the stars', async () => {
    const { client, api } = fake()
    const saved = { appointmentId, rating: 4, version: 2 }
    client.get.mockResolvedValue({ data: saved })
    client.put.mockResolvedValue({ data: saved })
    await expect(api.rating(appointmentId)).resolves.toMatchObject({
      rating: 4,
    })
    expect(client.get).toHaveBeenCalledWith(
      `/api/v1/appointments/${appointmentId}/rating`,
    )
    await api.saveRating(appointmentId, 4)
    expect(client.put).toHaveBeenCalledWith(
      `/api/v1/appointments/${appointmentId}/rating`,
      { rating: 4 },
    )
  })

  it('refuses a rating outside 1 to 5 and an id that is not a uuid before any request', async () => {
    const { client, api } = fake()
    await expect(api.saveRating(appointmentId, 6)).rejects.toThrow()
    await expect(api.saveRating(appointmentId, 0)).rejects.toThrow()
    await expect(api.rating('not-a-uuid')).rejects.toThrow()
    expect(client.put).not.toHaveBeenCalled()
    expect(client.get).not.toHaveBeenCalled()
  })

  it('passes a failed rating read (404 until rated) through to the hook', async () => {
    const { client, api } = fake()
    const missing = Object.assign(new Error('missing'), { status: 404 })
    client.get.mockRejectedValue(missing)
    await expect(api.rating(appointmentId)).rejects.toBe(missing)
  })

  it('takes the newest support evaluation id, or none', async () => {
    const { client, api } = fake()
    client.get.mockResolvedValueOnce({
      data: { items: [{ supportEvaluationId: evaluationId }] },
    })
    await expect(api.latestEvaluationId()).resolves.toBe(evaluationId)
    expect(client.get).toHaveBeenCalledWith('/api/v1/support-evaluations', {
      params: { limit: 10 },
    })
    client.get.mockResolvedValueOnce({ data: { items: [] } })
    await expect(api.latestEvaluationId()).resolves.toBeUndefined()
  })
})
