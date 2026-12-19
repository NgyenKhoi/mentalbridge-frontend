// Ported from mentalbridge/features/mam/assist/mam-assist.ts; keep in sync.
// Mầm assist v1 (owner decision 2026-11-30, docs/ADR_MAM_RIVE_V2_CONTRACT.md "Mầm assist"): a page proposes one practical
// step in the Mầm bubble and writes only after the user presses its confirm button. No AI, no text of the user's own.
// A page hook publishes the bubble it wants through this store; the dock host shows it with the guide's ask bubble.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import type { CreditAccount } from '@/appointments/appointment-contract'

import type { AssistApi } from './assist/assist-api'
import { planAccessFrom, type PlanAccessStatus } from './assist/plan-access'
import { localToday } from './core/companion-copy'
import { mamDailyKey, readMamDaily, writeMamDaily } from './core/mam-daily'
import type { MamGuideMotion } from './core/mam-guide'
import {
  isMamFeatureHiding,
  isMamFeatureSuppressed,
  subscribeMamFeatureSuppression,
} from './core/mam-suppression'
import { useMamAccountId } from './mam-account'
import { useMamPreferences } from './mam-preferences'
import { isScreenFocused, useScreenNavigation } from './use-screen-focused'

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
    // A page that renders again with the same offer changes nothing for the host.
    if (owner === token && current?.spec === spec) return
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

/**
 * A page shows `spec` in the Mầm bubble while it is mounted, focused and not null. Focus is followed by listeners, not
 * state: a tab switch does not re-render the page, it only publishes or withdraws the latest offer.
 */
export function usePublishMamAssist(spec: MamAssistSpec | null) {
  const token = useRef(Symbol('mam-assist'))
  const navigation = useScreenNavigation()
  const latest = useRef(spec)
  useEffect(() => {
    latest.current = spec
    publish(token.current, isScreenFocused(navigation) ? spec : null)
  }, [spec, navigation])
  useEffect(() => {
    const own = token.current
    const sync = () =>
      publish(own, isScreenFocused(navigation) ? latest.current : null)
    const stops = navigation
      ? [
          navigation.addListener('focus', sync),
          navigation.addListener('blur', sync),
        ]
      : []
    return () => {
      stops.forEach((stop) => stop())
      publish(own, null)
    }
  }, [navigation])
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

export const silenceAssistToday = (page: string, accountId: string) =>
  writeMamDaily(laterKey(page, accountId), localToday())

/**
 * Whether Mầm may offer anything now: a signed-in dock, not hidden, no keyboard-dirty form or safety surface (the
 * same feature zones as the moments), and not silenced by "Để sau" today. The focused screen is not part of it:
 * `usePublishMamAssist` withdraws the offer of a screen that is not in front. `later` writes that silence.
 */
export function useAssistGate(page: string) {
  const accountId = useMamAccountId()
  const { hidden } = useMamPreferences()
  const suppressed = useSyncExternalStore(
    subscribeMamFeatureSuppression,
    isMamFeatureSuppressed,
    () => false,
  )
  const away = useSyncExternalStore(
    subscribeMamFeatureSuppression,
    isMamFeatureHiding,
    () => false,
  )
  const [silenced, setSilenced] = useState<string | null>(null)
  const quiet =
    accountId !== null &&
    (silenced === accountId || assistSilencedToday(page, accountId))
  const open = accountId !== null && !hidden && !suppressed && !away && !quiet
  const later = () => {
    if (!accountId) return
    silenceAssistToday(page, accountId)
    setSilenced(accountId)
  }
  return { accountId, open, later }
}

export type AssistPlan = Readonly<{
  status: PlanAccessStatus
  account: CreditAccount | null
}>

/**
 * Plus check from Consultation's own facts (`planAccessFrom` over `GET /api/v1/service-credits`); read once, only
 * while Mầm may offer.
 */
export function useAssistPlan(
  enabled: boolean,
  api: AssistApi | null,
): AssistPlan {
  const [plan, setPlan] = useState<AssistPlan>({
    status: 'loading',
    account: null,
  })
  useEffect(() => {
    if (!enabled || !api) return
    let live = true
    api
      .credits()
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
  }, [enabled, api])
  return plan
}
