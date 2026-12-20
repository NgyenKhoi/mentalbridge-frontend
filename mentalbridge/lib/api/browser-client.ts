import axios from 'axios'

import { requestAchievementEvaluation } from './achievement-evaluation'
import { toApiError } from './api-error'

export const browserApiClient = axios.create({
  baseURL: '/api',
  timeout: 10_000,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
  },
})

// Writes that can earn an achievement: plan occurrences, resource progress,
// emotion check-ins. Journals and Mầm messages use fetch and call the helper
// from their own success path.
const ACHIEVEMENT_WRITE =
  /^\/(care\/(v2\/)?support-plan-occurrences\/|resources\/progress\/|emotion-check-ins)/

browserApiClient.interceptors.response.use(
  (response) => {
    const { method, url } = response.config
    if (
      method &&
      ['post', 'put', 'patch'].includes(method.toLowerCase()) &&
      url &&
      ACHIEVEMENT_WRITE.test(url)
    )
      requestAchievementEvaluation()
    return response
  },
  (error: unknown) => Promise.reject(toApiError(error)),
)
