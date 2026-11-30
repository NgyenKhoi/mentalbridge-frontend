'use client'

// /resources: "Mầm chọn giúp 1 bài hợp với hôm nay nhé?" (Mầm assist v1). Writes nothing: it only opens a resource.
import { useEffect, useState } from 'react'

import { getEmotionCheckIn } from '@/features/emotion-check-in/api/browser-emotion-check-in'
import { getResourceCatalogue } from '@/features/resources/api/browser-resources'
import type { Emotion } from '@/lib/emotion-check-in/contract'
import { localDate } from '@/features/resources/model/resource-experience'
import { BUDGETS, rankResources, type ResourcePick } from './assist-resource'
import { ASK_MOTION, ERROR_MOTION, THINK_MOTION } from './assist-motion'
import {
  useAssistGate,
  useAssistPlan,
  usePublishMamAssist,
  type AssistButton,
  type MamAssistSpec,
} from './mam-assist'

type Flow =
  | Readonly<{ s: 'ask'; notice?: string }>
  | Readonly<{ s: 'loading' }>
  | Readonly<{ s: 'pick'; picks: readonly ResourcePick[]; at: number }>
  | Readonly<{ s: 'failed'; budget: number }>

export function useResourceAssist() {
  const gate = useAssistGate('resources')
  const plan = useAssistPlan(gate.open)
  const [closed, setClosed] = useState(false)
  const [flow, setFlow] = useState<Flow>({ s: 'ask' })
  // Today's emotion level (only the level): null until read, 'none' when there is no check-in yet.
  const [emotion, setEmotion] = useState<Emotion | 'none' | null>(null)

  const read = gate.open && plan.status === 'paid'
  useEffect(() => {
    if (!read) return
    let live = true
    getEmotionCheckIn(localDate())
      .then((checkIn) => live && setEmotion(checkIn.emotion))
      // No check-in (404) and an outage both mean no offer.
      .catch(() => live && setEmotion('none'))
    return () => {
      live = false
    }
  }, [read])

  usePublishMamAssist(
    build({ gate, plan, closed, setClosed, flow, setFlow, emotion }),
  )
}

type Parts = Readonly<{
  gate: ReturnType<typeof useAssistGate>
  plan: ReturnType<typeof useAssistPlan>
  closed: boolean
  setClosed: (value: boolean) => void
  flow: Flow
  setFlow: (value: Flow) => void
  emotion: Emotion | 'none' | null
}>

function build(p: Parts): MamAssistSpec | null {
  const { gate, plan, flow, setFlow, emotion } = p
  if (p.closed || !gate.open) return null
  const later = () => {
    gate.later()
    p.setClosed(true)
  }
  const laterButton: AssistButton = {
    label: 'Để sau',
    tone: 'later',
    onClick: later,
  }
  const base = { key: 'resources', onLater: later }
  if (plan.status === 'free')
    return {
      ...base,
      text: 'Gói Plus để Mầm chọn giúp bạn một bài hợp với hôm nay.',
      motion: ASK_MOTION,
      body: {
        kind: 'note',
        status: '',
        tone: 'plain',
        buttons: [
          { label: 'Xem gói Plus', tone: 'primary', href: '/subscription' },
          laterButton,
        ],
      },
    }
  if (plan.status !== 'paid' || emotion === null || emotion === 'none')
    return null

  const choose = async (budget: number) => {
    setFlow({ s: 'loading' })
    try {
      const catalogue = await getResourceCatalogue(undefined, 'vi-VN')
      if (catalogue.unavailable) throw new Error('unavailable')
      const picks = rankResources(catalogue.items, emotion, budget)
      setFlow(
        picks.length > 0
          ? { s: 'pick', picks, at: 0 }
          : {
              s: 'ask',
              notice: `Chưa có bài nào trong ${budget} phút. Mình thử thời gian khác nhé?`,
            },
      )
    } catch {
      setFlow({ s: 'failed', budget })
    }
  }
  const chips: AssistButton[] = BUDGETS.map((minutes) => ({
    label: `${minutes} phút`,
    tone: 'secondary',
    onClick: () => void choose(minutes),
  }))

  switch (flow.s) {
    case 'ask':
      return {
        ...base,
        text: flow.notice ?? 'Mầm chọn giúp 1 bài hợp với hôm nay nhé?',
        motion: flow.notice ? ERROR_MOTION : ASK_MOTION,
        body: { kind: 'choices', chips, buttons: [laterButton] },
      }
    case 'loading':
      return {
        ...base,
        text: 'Mầm đang chọn bài…',
        motion: THINK_MOTION,
        body: { kind: 'loading', status: 'Mầm đang chọn bài' },
      }
    case 'failed':
      return {
        ...base,
        text: 'Chưa tải được thư viện. Bạn thử lại nhé.',
        motion: ERROR_MOTION,
        body: {
          kind: 'note',
          status: 'Chưa tải được thư viện',
          tone: 'error',
          buttons: [
            {
              label: 'Thử lại',
              tone: 'primary',
              onClick: () => void choose(flow.budget),
            },
            laterButton,
          ],
        },
      }
    case 'pick': {
      const { resource, reason } = flow.picks[flow.at] as ResourcePick
      const more = flow.picks.length > 1
      return {
        ...base,
        text: 'Mầm chọn bài này nè.',
        motion: ASK_MOTION,
        body: {
          kind: 'note',
          status: `Mầm chọn bài ${resource.title}, ${resource.expectedDurationMinutes} phút`,
          tone: 'plain',
          title: `${resource.title} · ${resource.expectedDurationMinutes} phút`,
          detail: reason,
          buttons: [
            {
              label: 'Mở bài này',
              tone: 'primary',
              href: `/resources/${encodeURIComponent(resource.id)}?from=resources&date=${localDate()}`,
            },
            ...(more
              ? [
                  {
                    label: 'Bài khác',
                    tone: 'secondary' as const,
                    onClick: () =>
                      setFlow({
                        s: 'pick',
                        picks: flow.picks,
                        at: (flow.at + 1) % flow.picks.length,
                      }),
                  },
                ]
              : []),
            laterButton,
          ],
        },
      }
    }
  }
}
