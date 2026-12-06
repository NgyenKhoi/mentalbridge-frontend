// Ported from mentalbridge/features/mam/assist/use-resource-assist.ts; keep in sync.
// Resources (Mầm assist v1): "Mầm chọn giúp 1 bài hợp với hôm nay nhé?". Writes nothing: it only opens a resource.
//   GET /api/v1/service-credits, GET /api/v2/support-plans/current, GET /api/v2/support-plan-occurrences,
//   GET /api/v1/emotion-check-ins/{localDate}, GET /api/v1/resources?locale=vi-VN&limit=100
import { useEffect, useState } from 'react'

import type { EmotionCheckIn } from '@/emotion/emotion-contract'
import { localToday } from '../core/companion-copy'
import {
  useAssistGate,
  useAssistPlan,
  usePublishMamAssist,
  type AssistButton,
  type MamAssistSpec,
} from '../mam-assist'
import { useAssistApi, type AssistApi } from './assist-api'
import { BUDGETS, rankResources, type ResourcePick } from './assist-resource'
import { ASK_MOTION, ERROR_MOTION, THINK_MOTION } from './assist-motion'
import { planToday, todayRows } from './plan-rows'

type Emotion = EmotionCheckIn['emotion']

type Flow =
  | Readonly<{ s: 'ask'; notice?: string }>
  | Readonly<{ s: 'loading' }>
  | Readonly<{ s: 'pick'; picks: readonly ResourcePick[]; at: number }>
  | Readonly<{ s: 'failed'; budget: number }>

export function useResourceAssist() {
  const api = useAssistApi()
  const gate = useAssistGate('resources')
  const plan = useAssistPlan(gate.open, api)
  const [closed, setClosed] = useState(false)
  const [flow, setFlow] = useState<Flow>({ s: 'ask' })
  // Today's emotion level (only the level): null until read, 'none' when there is no check-in yet.
  const [emotion, setEmotion] = useState<Emotion | 'none' | null>(null)
  // Today's plan already done: Mầm first asks whether the user wants more (owner 2026-12-01). Null until read.
  const [planDone, setPlanDone] = useState<boolean | null>(null)
  const [wantsMore, setWantsMore] = useState(false)

  const read = gate.open && plan.status === 'paid' && api !== null
  useEffect(() => {
    if (!read || !api) return
    let live = true
    planDoneToday(api)
      .then((done) => live && setPlanDone(done))
      // An unreadable plan is not a done plan: Mầm offers as before.
      .catch(() => live && setPlanDone(false))
    return () => {
      live = false
    }
  }, [read, api])
  useEffect(() => {
    if (!read || !api) return
    let live = true
    api
      .emotion(localToday())
      .then((level) => live && setEmotion(level))
      // No check-in (404) and an outage both mean no offer.
      .catch(() => live && setEmotion('none'))
    return () => {
      live = false
    }
  }, [read, api])

  usePublishMamAssist(
    api
      ? build({
          api,
          gate,
          plan,
          closed,
          setClosed,
          flow,
          setFlow,
          emotion,
          planDone: planDone === null ? null : planDone && !wantsMore,
          onMore: () => setWantsMore(true),
        })
      : null,
  )
}

/** True when today's plan has work and none of it is still open. */
async function planDoneToday(api: AssistApi) {
  const current = await api.currentPlan()
  if (current.status !== 'ACTIVE') return false
  const today = planToday(current)
  const list = await api.occurrences(today, today)
  const rows = todayRows(current, list.occurrences, today).filter(
    ({ occurrence }) => occurrence.state !== 'CANCELLED',
  )
  return (
    rows.some(({ occurrence }) => occurrence.state === 'COMPLETED') &&
    rows.every(({ occurrence }) => occurrence.state !== 'SCHEDULED')
  )
}

type Parts = Readonly<{
  api: AssistApi
  gate: ReturnType<typeof useAssistGate>
  plan: ReturnType<typeof useAssistPlan>
  closed: boolean
  setClosed: (value: boolean) => void
  flow: Flow
  setFlow: (value: Flow) => void
  emotion: Emotion | 'none' | null
  /** Null while today's plan is read. */
  planDone: boolean | null
  onMore: () => void
}>

function build(p: Parts): MamAssistSpec | null {
  const { api, gate, plan, flow, setFlow, emotion } = p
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
  if (
    plan.status !== 'paid' ||
    emotion === null ||
    emotion === 'none' ||
    p.planDone === null
  )
    return null
  if (p.planDone && flow.s === 'ask' && !flow.notice)
    return {
      ...base,
      text: 'Hôm nay bạn làm xong các bài hợp với mình trong kế hoạch rồi nè. Muốn xem thêm bài mới không?',
      motion: ASK_MOTION,
      body: {
        kind: 'note',
        status: 'Đã xong các việc hôm nay trong kế hoạch',
        tone: 'plain',
        buttons: [
          { label: 'Xem thêm bài mới', tone: 'primary', onClick: p.onMore },
          { label: 'Không, để sau', tone: 'later', onClick: later },
        ],
      },
    }

  const choose = async (budget: number) => {
    setFlow({ s: 'loading' })
    try {
      const items = await api.resources()
      const picks = rankResources(items, emotion, budget)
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
              href: `/resources/${encodeURIComponent(resource.id)}?from=resources&date=${localToday()}`,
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
