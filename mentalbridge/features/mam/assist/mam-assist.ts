'use client'

// Mầm assist v1 (owner decision 2026-11-30, docs/ADR_MAM_RIVE_V2_CONTRACT.md "Mầm assist"): a page proposes one practical
// step in the Mầm bubble and writes only after the user presses its confirm button. No AI, no text of the user's own.
// A page hook publishes the bubble it wants through this store; the dock host shows it with the guide's ask bubble.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { browserServiceCredits } from '@/features/service-credits/api/browser-client'
import {
  planAccessFrom,
  type PlanAccessStatus,
} from '@/features/support-plan-access/plan-access'
import type { ServiceCreditAccount } from '@/lib/consultation/consultation-validation'
import { useMamAccountId } from '../MamDockSlot'
import { mamDailyKey, readMamDaily, writeMamDaily } from '../mam-daily'
import type { MamGuideMotion } from '../mam-guide'
import { useMamPreferences } from '../mam-preferences'
import { useMamAway, useMamSuppressed } from '../use-mam-suppressed'
import { localToday } from '../companion-copy'

export type AssistButton = Readonly<{
  label: string
  tone: 'primary' | 'secondary' | 'later'
  onClick?: () => void
  /** A plain link (navigation only, never a write). */
  href?: string
  disabled?: boolean
}>

export type AssistSlotRow = Readonly<{
  id: string
  title: string
  time: string
  modality: 'IN_APP_CHAT' | 'IN_APP_VIDEO'
  onPick: () => void
}>

/** What sits under the bubble's question: small, typed, never free-form. */
export type MamAssistBody =
  | Readonly<{
      kind: 'choices'
      chips: readonly AssistButton[]
      date?: Readonly<{
        label: string
        min: string
        max: string
        onPick: (value: string) => void
      }>
      buttons: readonly AssistButton[]
    }>
  | Readonly<{ kind: 'loading'; status: string }>
  | Readonly<{
      kind: 'slots'
      /** Read out when the list arrives. */
      status: string
      /** At most three. */
      rows: readonly AssistSlotRow[]
      buttons: readonly AssistButton[]
    }>
  | Readonly<{
      kind: 'confirm'
      rows: readonly Readonly<{ term: string; detail: string }>[]
      warning?: string
      error?: string
      busy?: boolean
      buttons: readonly AssistButton[]
    }>
  | Readonly<{
      kind: 'stars'
      label: string
      value: number
      busy?: boolean
      error?: string
      onChange: (value: number) => void
      buttons: readonly AssistButton[]
    }>
  | Readonly<{
      kind: 'note'
      /** Read out when it appears. */
      status: string
      tone: 'ok' | 'error' | 'plain'
      /** A suggested item: its name and one short reason. */
      title?: string
      detail?: string
      buttons: readonly AssistButton[]
    }>

export type MamAssistSpec = Readonly<{
  /** Identity of the offer (one per page); a new key replays the opening motion. */
  key: string
  text: string
  body: MamAssistBody
  motion?: MamGuideMotion
  /** The close button and "Để sau": silences this offer for the local day. */
  onLater: () => void
}>

export type PublishedAssist = Readonly<{ spec: MamAssistSpec; step: number }>

let current: PublishedAssist | null = null
let owner: symbol | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())

function publish(token: symbol, spec: MamAssistSpec | null) {
  if (spec === null) {
    if (owner !== token) return
    owner = null
    current = null
  } else {
    // The body swaps with a fade when its kind changes, so the host needs a step to key on.
    const step =
      current && owner === token
        ? current.step + (current.spec.body.kind === spec.body.kind ? 0 : 1)
        : 0
    owner = token
    current = { spec, step }
  }
  emit()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The dock host reads the one published offer. */
export const useMamAssist = (): PublishedAssist | null =>
  useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  )

/** A page shows `spec` in the Mầm bubble while it is mounted and not null. */
export function usePublishMamAssist(spec: MamAssistSpec | null) {
  const token = useRef(Symbol('mam-assist'))
  useEffect(() => {
    publish(token.current, spec)
  }, [spec])
  useEffect(() => {
    const own = token.current
    return () => publish(own, null)
  }, [])
}

/** Tests only. */
export const resetMamAssistForTests = () => {
  current = null
  owner = null
  emit()
}

const laterKey = (page: string, accountId: string) =>
  mamDailyKey(`assist-later-${page}`, accountId)

export const assistSilencedToday = (page: string, accountId: string) =>
  readMamDaily(laterKey(page, accountId)) === localToday()

// Bumped when a silence is written or cleared, so every gate re-reads the day's key.
let silenceVersion = 0
const silenceChanged = () => {
  silenceVersion += 1
  emit()
}

export const silenceAssistToday = (page: string, accountId: string) => {
  writeMamDaily(laterKey(page, accountId), localToday())
  silenceChanged()
}

const reopenedPages = new Map<string, number>()

/**
 * The user asked Mầm for help on this page: today's "Để sau" no longer holds (an empty value is not today) and the
 * page's flows start over (`useAssistGate(page).reopened` changes).
 */
export const reopenAssist = (page: string, accountId: string) => {
  writeMamDaily(laterKey(page, accountId), '')
  reopenedPages.set(page, (reopenedPages.get(page) ?? 0) + 1)
  silenceChanged()
}

/**
 * Whether Mầm may offer anything now: a signed-in dock, not hidden, no modal, hidden tab, dirty form or safety
 * surface (the same gates as the moments), and not silenced by "Để sau" today. `later` writes that silence;
 * `reopen` lifts it (the page's "Nhờ Mầm giúp" button); `canAsk` is true while that button may show.
 */
export function useAssistGate(page: string) {
  const accountId = useMamAccountId()
  const { hidden } = useMamPreferences()
  const suppressed = useMamSuppressed()
  const away = useMamAway()
  useSyncExternalStore(
    subscribe,
    () => silenceVersion,
    () => 0,
  )
  const quiet = accountId !== null && assistSilencedToday(page, accountId)
  const open = accountId !== null && !hidden && !suppressed && !away && !quiet
  const later = () => {
    if (accountId) silenceAssistToday(page, accountId)
  }
  const reopen = () => {
    if (accountId) reopenAssist(page, accountId)
  }
  return {
    accountId,
    open,
    later,
    reopen,
    reopened: reopenedPages.get(page) ?? 0,
    canAsk: accountId !== null && !hidden,
  }
}

export type AssistPlan = Readonly<{
  status: PlanAccessStatus
  account: ServiceCreditAccount | null
}>

/** Plus check from Consultation's own facts (`planAccessFrom`); read once, only while Mầm may offer. */
export function useAssistPlan(enabled: boolean): AssistPlan {
  const [plan, setPlan] = useState<AssistPlan>({
    status: 'loading',
    account: null,
  })
  useEffect(() => {
    if (!enabled) return
    let live = true
    browserServiceCredits
      .get()
      .then((account) => {
        if (live) setPlan({ status: planAccessFrom(account), account })
      })
      .catch(() => {
        // An outage is never FREE: no offer, no teaser.
        if (live) setPlan({ status: 'unavailable', account: null })
      })
    return () => {
      live = false
    }
  }, [enabled])
  return plan
}
