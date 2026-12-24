// Shared by the assist tests: reads the offer a page hook published, and presses its buttons like a user.
import { act, renderHook, waitFor } from '@testing-library/react'
import { expect } from 'vitest'

import { ApiError } from '@/lib/api/api-error'
import { resetMamDailyMemory } from '../mam-daily'
import {
  resetMamAssistForTests,
  useMamAssist,
  type AssistButton,
  type MamAssistSpec,
} from './mam-assist'

export const api = (code: string, status = 409) =>
  new ApiError({ message: code, code, status })

/** Mounts `useOffer` and the dock host's reader of the published offer. */
export function mountOffer<T = void>(useOffer: () => T) {
  // The page and the dock host are separate components, as in the app.
  const page = renderHook(useOffer)
  const host = renderHook(() => useMamAssist())
  return {
    rerender: page.rerender,
    /** What the page hook returned on its last render (the "Nhờ Mầm giúp" handlers). */
    hook: () => page.result.current,
    unmount: () => {
      page.unmount()
      host.unmount()
    },
    spec: () => host.result.current?.spec ?? null,
    step: () => host.result.current?.step ?? 0,
  }
}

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

export function resetAssist() {
  localStorage.clear()
  resetMamDailyMemory()
  resetMamAssistForTests()
}

export const PLUS = {
  entitlementState: 'ACTIVE',
  supportPlanEnabled: true,
  source: 'PAID',
  packageCode: 'PLUS',
  balance: { available: 3 },
  reservationCapacity: { active: 1, maximum: 3, remaining: 2 },
} as never

export const FREE = {
  entitlementState: 'DEFAULT_FREE',
  supportPlanEnabled: false,
  source: 'DEFAULT_FREE',
  packageCode: 'FREE',
  balance: { available: 0 },
  reservationCapacity: { active: 0, maximum: 1, remaining: 1 },
} as never
