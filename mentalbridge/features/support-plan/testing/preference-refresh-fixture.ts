import type {
  SupportPlanPreferenceRefreshAction,
  SupportPlanPreferenceRefreshReview,
} from '../api/support-plan-contract'
import { emotionActionId } from './native-support-plan-fixture'

const focusId = '50000000-0000-4000-8000-000000000641'

export function refreshAction(
  title: string,
  actionType: SupportPlanPreferenceRefreshAction['actionType'] = 'RESOURCE',
  actionId: string | null = null,
): SupportPlanPreferenceRefreshAction {
  return { actionId, actionType, title, focusId }
}

/** One activity added and one ended from tomorrow; the check-in is kept. */
export function preferenceRefreshReviewFixture(
  changes: Partial<SupportPlanPreferenceRefreshReview> = {},
): SupportPlanPreferenceRefreshReview {
  return {
    outcome: 'CHANGES_AVAILABLE',
    effectiveFrom: '2026-12-06',
    timeZone: 'Asia/Ho_Chi_Minh',
    endedActions: [
      refreshAction(
        'Đọc ngắn về giấc ngủ',
        'RESOURCE',
        'a0000000-0000-4000-8000-000000000641',
      ),
    ],
    addedActions: [refreshAction('Bài thở có hướng dẫn')],
    rescheduledActions: [],
    keptActions: [
      refreshAction('Ghi nhận cảm xúc', 'EMOTION_CHECK_IN', emotionActionId),
    ],
    ...changes,
  }
}
