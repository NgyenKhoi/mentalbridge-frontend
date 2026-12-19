// Ported from mentalbridge/features/mam/use-mam-summon.ts; keep in sync.
// The summon on mobile: a held card (MamCard) opens its bubble already asking, a drop of Mầm on a card opens its
// starters, and "Hỏi Mầm về trang này" in the dock menu asks about the page. Web's right-click, keyboard and
// outside-press paths have no mobile counterpart; the bubble's own buttons, the Android back button, the card leaving
// and the host's route/keyboard rules close it.
import { useCallback, useEffect, useRef, useState } from 'react'

import type { MamLoopingBehavior } from './core/mam-contract'
import { runMamRequest } from './core/mam-requests'
import {
  mamFallbackText,
  mamReviewedAnswer,
  type MamAnswer,
  type MamIntent,
  type MamTarget,
  type MamTargetKind,
} from './core/mam-targets'
import { mamSummonBus, type MamSummonRequest } from './mam-summon-request'
import {
  findMamTargetRef,
  getMamPageTarget,
  getMamResolver,
  isMamTargetMounted,
  mamDropTargetAt,
  revealMamTarget,
  subscribeMamTargets,
  type CardRef,
} from './use-mam-target'

export type MamSummon = Readonly<{
  pathname: string
  target: MamTarget
  /** The registered card; null for the page target. */
  card: CardRef | null
  phase: 'menu' | 'pending' | 'answer'
  intent?: MamIntent
  answer?: MamAnswer
  failed?: boolean
  /**
   * A page answer whose card is on the screen (MB-819): Mầm climbs there and the bubble sits beside it. The stored
   * summon stays the page's, so the answer is unchanged.
   */
  lead?: CardRef | undefined
}>

export function useMamSummon({
  pathname,
  enabled,
  canPoint = false,
  onBlocked,
}: Readonly<{
  pathname: string
  enabled: boolean
  /** True while Mầm can climb and point (ready, free to travel); read when an answer arrives. */
  canPoint?: boolean
  /** Set while Mầm cannot help (dizzy): a summon is reported here and opens nothing. */
  onBlocked?: (() => void) | undefined
}>) {
  const [summon, setSummon] = useState<MamSummon | null>(null)
  const blocked = useRef(onBlocked)
  const pointable = useRef(canPoint)
  useEffect(() => {
    blocked.current = onBlocked
    pointable.current = canPoint
  })
  const request = useRef<AbortController | null>(null)
  const latest = useRef(summon)
  useEffect(() => {
    latest.current = summon
  })

  const cancelRequest = () => {
    request.current?.abort()
    request.current = null
  }

  const close = useCallback(() => {
    cancelRequest()
    latest.current = null
    setSummon(null)
  }, [])

  // A new route or a hidden Mầm discards the bubble and any request.
  const [closedFor, setClosedFor] = useState({ pathname, enabled })
  if (closedFor.pathname !== pathname || closedFor.enabled !== enabled) {
    setClosedFor({ pathname, enabled })
    if (summon) setSummon(null)
  } else if (!canPoint && summon?.lead) {
    // Travel eligibility fell: keep the answer at the dock for good.
    setSummon({ ...summon, lead: undefined })
  }
  useEffect(cancelRequest, [pathname, enabled])
  useEffect(() => cancelRequest, [])

  const open = useCallback(
    (target: MamTarget, card: CardRef | null): boolean => {
      if (blocked.current) {
        blocked.current()
        return false
      }
      // One bubble at a time; summoning the same target again keeps its state.
      const current = latest.current
      if (current && current.target === target && current.card === card)
        return false
      cancelRequest()
      const next: MamSummon = { pathname, target, card, phase: 'menu' }
      latest.current = next
      setSummon(next)
      return true
    },
    [pathname],
  )

  /** Drop of Mầm on a card (MB-819): the starters of the card under the release point. */
  const summonOn = useCallback(
    async (x: number, y: number) => {
      if (!enabled) return false
      const found = await mamDropTargetAt(x, y)
      return found ? open(found.target, found.ref) : false
    },
    [enabled, open],
  )

  const summonPage = useCallback(() => {
    const target = getMamPageTarget()
    if (target) open(target, null)
  }, [open])

  // Starts the one request of a summon; a newer one aborts the older.
  const start = useCallback((from: MamSummon, intent: MamIntent) => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const { target } = from
    const pending: MamSummon = {
      ...from,
      phase: 'pending',
      intent,
      lead: undefined,
    }
    latest.current = pending
    setSummon(pending)
    const isRegistered = (kind: MamTargetKind) =>
      findMamTargetRef(kind) !== null
    const resolver = getMamResolver(target)
    void runMamRequest(
      intent,
      async (signal) =>
        (await resolver?.(intent, { signal, isRegistered })) ??
        mamReviewedAnswer(target, intent, isRegistered),
      controller.signal,
    ).then((result) => {
      if (result.status === 'aborted' || request.current !== controller) return
      request.current = null
      const answer =
        result.status === 'failed'
          ? { text: mamFallbackText(target, intent) }
          : result.answer
      // Page "where to start": Mầm points at the card (the host climbs only when it is on the screen).
      const lead =
        target.page &&
        intent === 'WHERE_TO_START' &&
        result.status !== 'failed' &&
        answer?.focusKind &&
        pointable.current
          ? (findMamTargetRef(answer.focusKind) ?? undefined)
          : undefined
      setSummon((current) =>
        current && current.target === target
          ? {
              ...current,
              phase: 'answer',
              answer,
              failed: result.status === 'failed',
              lead,
            }
          : current,
      )
    })
  }, [])

  const choose = useCallback(
    (intent: MamIntent) => {
      if (summon) start(summon, intent)
    },
    [start, summon],
  )

  /** Takes the user to the card an answer points at. */
  const go = useCallback(() => {
    const kind = summon?.answer?.focusKind
    const ref = kind ? findMamTargetRef(kind) : null
    close()
    if (ref) revealMamTarget(ref)
  }, [close, summon])

  // A held card opens its bubble already asking (no menu step).
  useEffect(() => {
    if (!enabled) return
    return mamSummonBus.subscribe(
      ({ target, ref, intent }: MamSummonRequest) => {
        if (!target.intents.includes(intent) || !isMamTargetMounted(ref)) return
        if (open(target, ref) && latest.current) start(latest.current, intent)
      },
    )
  }, [enabled, open, start])

  // The card leaving the screen (or the page target changing) closes the bubble.
  const isOpen = summon !== null
  useEffect(() => {
    if (!isOpen) return
    return subscribeMamTargets(() => {
      const current = latest.current
      if (!current) return
      const card = current.card ?? current.lead
      const gone =
        (card ? !isMamTargetMounted(card) : false) ||
        (!current.card && getMamPageTarget() !== current.target)
      if (gone) close()
    })
  }, [close, isOpen])

  const shown =
    summon && summon.pathname === pathname && enabled ? summon : null
  // A pointing answer rides the card's climb and bubble; the stored summon stays the page's.
  const visible =
    shown?.lead && !shown.card ? { ...shown, card: shown.lead } : shown
  const behavior: MamLoopingBehavior | null = !visible
    ? null
    : visible.phase === 'menu'
      ? 'curious'
      : visible.phase === 'pending'
        ? 'thinking'
        : visible.failed
          ? 'gentle'
          : 'explaining'

  return { summon: visible, summonPage, summonOn, choose, go, close, behavior }
}
