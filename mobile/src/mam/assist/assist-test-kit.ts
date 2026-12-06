// Ported from mentalbridge/features/mam/assist/assist-test-kit.tsx; keep in sync.
// Shared by the assist tests: reads the offer a page hook published, and presses its buttons like a user.
import { act, renderHook, waitFor } from '@testing-library/react-native'

import { ApiError } from '@/api/api-error'
import type { CreditAccount } from '@/appointments/appointment-contract'

import { mamDailyKey } from '../core/mam-daily'
import { setMamAccountId } from '../mam-account'
import {
  resetMamAssistForTests,
  useMamAssist,
  type AssistButton,
  type MamAssistSpec,
} from '../mam-assist'
import { resetMamPreferences } from '../mam-preferences'
import { readMamStore, resetMamStore } from '../mam-store'
import type { AssistApi } from './assist-api'

export const ACCOUNT = 'acct-1'

export const apiError = (code: string, status = 409) =>
  new ApiError({ message: code, code, status })

/** The assist API every hook test stands in for (`jest.mock('./assist-api')` hands out `assistApi.current`). */
export const makeApi = () =>
  ({
    credits: jest.fn(),
    appointments: jest.fn(),
    request: jest.fn(),
    rating: jest.fn(),
    saveRating: jest.fn(),
    specialists: jest.fn(),
    specialist: jest.fn(),
    latestEvaluationId: jest.fn(),
    resources: jest.fn(),
    emotion: jest.fn(),
    currentPlan: jest.fn(),
    occurrences: jest.fn(),
  }) satisfies Record<keyof AssistApi, jest.Mock>
export const assistApi = { current: makeApi() }
export type MockApi = ReturnType<typeof makeApi>

/** Mounts `useOffer` and the dock host's reader of the published offer. */
export async function mountOffer(useOffer: () => void) {
  // The page and the dock host are separate components, as in the app.
  const page = await renderHook(useOffer)
  const host = await renderHook(() => useMamAssist())
  return {
    rerender: page.rerender,
    unmount: async () => {
      await page.unmount()
      await host.unmount()
    },
    spec: () => host.result.current?.spec ?? null,
    step: () => host.result.current?.step ?? 0,
  }
}
export type Offer = Awaited<ReturnType<typeof mountOffer>>

export const buttonsOf = (spec: MamAssistSpec | null): AssistButton[] => {
  const body = spec?.body
  return body && 'buttons' in body ? [...body.buttons] : []
}

export const pressButton = async (
  spec: MamAssistSpec | null,
  label: string,
) => {
  const button = buttonsOf(spec).find((item) => item.label === label)
  if (!button?.onClick) throw new Error(`no "${label}" button`)
  await act(async () => button.onClick?.())
}

export const pressChip = async (spec: MamAssistSpec | null, label: string) => {
  const body = spec?.body
  const chip =
    body?.kind === 'choices' && body.chips.find((c) => c.label === label)
  if (!chip || !chip.onClick) throw new Error(`no "${label}" chip`)
  await act(async () => chip.onClick?.())
}

export const waitForKind = (
  spec: () => MamAssistSpec | null,
  kind: MamAssistSpec['body']['kind'],
) => waitFor(() => expect(spec()?.body.kind).toBe(kind))

/** A fresh install with the user `acct-1` signed in and a new API double. */
export function resetAssist() {
  resetMamStore()
  resetMamPreferences()
  resetMamAssistForTests()
  assistApi.current = makeApi()
  setMamAccountId(ACCOUNT)
}

/** What "Để sau" stored for `page` today (null when nothing). */
export const silenceOf = (page: string) =>
  readMamStore(mamDailyKey(`assist-later-${page}`, ACCOUNT))

export const PLUS = {
  entitlementState: 'ACTIVE',
  supportPlanEnabled: true,
  source: 'PAID',
  packageCode: 'PLUS',
  balance: { available: 3 },
  reservationCapacity: { active: 1, maximum: 3, remaining: 2 },
} as unknown as CreditAccount

export const FREE = {
  entitlementState: 'DEFAULT_FREE',
  supportPlanEnabled: false,
  source: 'DEFAULT_FREE',
  packageCode: 'FREE',
  balance: { available: 0 },
  reservationCapacity: { active: 0, maximum: 1, remaining: 1 },
} as unknown as CreditAccount
