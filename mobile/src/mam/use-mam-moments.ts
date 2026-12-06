// Ported from mentalbridge/features/mam/use-mam-moments.ts; keep in sync.
// The Support Guide moments (guide-open, guide-pick, plan-reask) arrive with the guide batch: they are never queued here.
import { useCallback, useEffect, useState } from 'react'

import {
  createCompanionCommitment,
  loadCompanionState,
} from './companion-state'
import { shiftLocalDate } from './core/companion-copy'
import type {
  MamTextBubbleSpec,
  MamGuideAction,
  MamGuideMotion,
} from './core/mam-guide'
import { mamDailyKey, readMamDaily, writeMamDaily } from './core/mam-daily'
import {
  markMomentSeen,
  mamMomentBus,
  dispatchMamMoment,
  momentFits,
  momentSeen,
  momentSpec,
  parseMamMoment,
  type MamMoment,
} from './core/mam-moments'
import { mamToday } from './core/mam-time'

/** How long Mầm sits beside the user after "Để Mầm ở đây với bạn 1 chút". */
export const MAM_STAY_MS = 20_000

const reminderKey = (accountId: string) =>
  mamDailyKey('moment-remind', accountId)

export type MamMoments = Readonly<{
  bubble: MamTextBubbleSpec | null
  motion: MamGuideMotion | undefined
  key: string
  /** Changes with every moment shown, so the text swaps in place inside one bubble. */
  step: number
  /** Mầm keeps sitting beside the user for a while after the bubble closed. */
  staying: boolean
  /** The moment's action: the host opens its `href` itself (`go`). */
  act: (action: MamGuideAction) => void
  close: () => void
}>

/**
 * Shows the moments other screens dispatch (mam-moments.ts), each once per account, one at a time. While
 * `ready` is false (a menu, a tour or a suppression holds the dock) moments wait in line.
 */
export function useMamMoments(
  accountId: string | null,
  pathname: string,
  ready: boolean,
): MamMoments {
  const [queue, setQueue] = useState<readonly MamMoment[]>([])
  const [staying, setStaying] = useState(false)
  const [step, setStep] = useState(0)

  useEffect(() => {
    if (!accountId) return
    const unsubscribe = mamMomentBus.subscribe((detail) => {
      const moment = parseMamMoment(detail)
      if (!moment || momentSeen(accountId, moment.key)) return
      setQueue((items) =>
        items.some((item) => item.key === moment.key)
          ? items
          : [...items, moment],
      )
    })
    // Moments already seen on another device leave the line once the server copy is read.
    let cancelled = false
    void loadCompanionState(accountId).then((state) => {
      if (cancelled || !state) return
      setQueue((items) => {
        const kept = items.filter((item) => !momentSeen(accountId, item.key))
        return kept.length === items.length ? items : kept
      })
    })
    // The reminder the user asked for yesterday ("Mai Mầm nhắc mình nhé") comes back once, on a later day.
    const [day, href] = (readMamDaily(reminderKey(accountId)) ?? '').split('|')
    let timer: ReturnType<typeof setTimeout> | undefined
    if (day && day < mamToday()) {
      writeMamDaily(reminderKey(accountId), '')
      // Through the same channel, after this render, like any other moment.
      timer = setTimeout(() =>
        dispatchMamMoment({
          kind: 'plan-reminder',
          key: `reminder:${day}`,
          ...(href ? { href } : {}),
        }),
      )
    }
    return () => {
      cancelled = true
      clearTimeout(timer)
      unsubscribe()
    }
  }, [accountId])

  useEffect(() => {
    if (!staying) return
    const timer = setTimeout(() => setStaying(false), MAM_STAY_MS)
    return () => clearTimeout(timer)
  }, [staying])

  // The first moment that belongs on this page; the others keep their place in line.
  const current =
    ready && accountId
      ? (queue.find((item) => momentFits(item, pathname)) ?? null)
      : null
  const bubble = current ? momentSpec(current) : null

  const currentKey = current?.key
  const close = useCallback(() => {
    if (!currentKey) return
    if (accountId) markMomentSeen(accountId, currentKey)
    setQueue((items) => items.filter((item) => item.key !== currentKey))
    setStep((value) => value + 1)
  }, [accountId, currentKey])

  const act = useCallback(
    (action: MamGuideAction) => {
      if (!current || !accountId) return
      if (action.go === 'remind') {
        writeMamDaily(
          reminderKey(accountId),
          `${mamToday()}|${current.href ?? ''}`,
        )
        // The same promise, kept on the server too: Home asks about it tomorrow. A full list (409) is not an error here.
        void createCompanionCommitment(accountId, {
          kind: 'PLAN_ACTIVITY',
          minutes: 5,
          dueOn: shiftLocalDate(mamToday(), 1),
          source: 'PLAN_SKIP',
        })
      }
      if (action.go === 'stay' || action.go === 'remind') setStaying(true)
      close()
    },
    [accountId, close, current],
  )

  return {
    bubble,
    motion: bubble?.motion,
    key: current?.key ?? '',
    step,
    staying,
    act,
    close,
  }
}
