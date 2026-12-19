'use client'

import Link from 'next/link'
import { useEffect, useId, useState } from 'react'

import { Skeleton } from '@/components/ui/Skeleton'
import { dateRange } from '@/features/look-back/look-back-copy'
import { useMamAccountId } from '@/features/mam/MamDockSlot'
import { useCompanionState } from '@/features/mam/use-companion-state'
import { Figures } from '@/features/stress/Figures'
import { TOOL_LABEL } from '@/features/stress/stress-model'
import { Who5Form } from '@/features/stress/Who5Form'
import type {
  CompanionChapter,
  CompanionChapterRating,
  CompanionState,
} from '@/lib/companion-state/contract'

import {
  RATING_LABEL,
  VERDICT_SENTENCE,
  chapterEnd,
  chapterSessions,
  changeText,
  coolDown,
  isWorse,
  lowWellbeing,
  ratingDisagrees,
  sessionAverages,
  toolRanking,
  triggers,
  who5Score,
  who5Verdict,
} from './chapter-report-model'
import styles from './StressChapterReport.module.css'

const RATINGS: readonly CompanionChapterRating[] = [
  'LIGHTER',
  'SAME',
  'HEAVIER',
  'UNSURE',
]
const rise = (index: number) => ({ '--rise-i': index }) as React.CSSProperties

function SelfRating({
  rating,
  onChoose,
}: Readonly<{
  rating: CompanionChapterRating | null
  onChoose: (value: CompanionChapterRating) => Promise<boolean>
}>) {
  const id = useId()
  const [failed, setFailed] = useState(false)
  return (
    <div role="group" aria-labelledby={id} className={styles.rating}>
      <div className={styles.ratingLabel} id={id}>
        Tự bạn thấy sao?
      </div>
      <div className={styles.chips}>
        {RATINGS.map((value) => (
          <button
            key={value}
            type="button"
            className={styles.chip}
            aria-pressed={rating === value}
            onClick={async () => {
              setFailed(false)
              setFailed(!(await onChoose(value)))
            }}
          >
            {RATING_LABEL[value]}
          </button>
        ))}
      </div>
      <div role="status">
        {failed && <p className={styles.quiet}>Chưa lưu được, thử lại nhé.</p>}
      </div>
    </div>
  )
}

function NextStep({
  better,
  worse,
}: Readonly<{ better: boolean; worse: boolean }>) {
  const id = useId()
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 className={styles.h2} id={id}>
        Bước tiếp
      </h2>
      {worse ? (
        <>
          <p className={styles.line}>
            Nên làm bài tự đánh giá và trò chuyện với chuyên gia.
          </p>
          <div className={styles.actions}>
            <Link className={styles.primary} href="/assessments">
              Làm bài tự đánh giá
            </Link>
            <Link className={styles.link} href="/specialists">
              Tìm chuyên gia
            </Link>
          </div>
        </>
      ) : (
        <>
          <p className={styles.line}>
            {better
              ? 'Giữ nút Cứu nguy 2 phút trên trang chủ nhé.'
              : 'Thử thêm 7 ngày, hoặc làm bài tự đánh giá để hiểu mình hơn.'}
          </p>
          <div className={styles.actions}>
            <Link className={styles.primary} href="/go-stress">
              Bắt đầu chặng mới
            </Link>
            {!better && (
              <Link className={styles.link} href="/assessments">
                Làm bài tự đánh giá
              </Link>
            )}
          </div>
        </>
      )}
    </section>
  )
}

function Report({
  chapter,
  state,
  patch,
}: Readonly<{
  chapter: CompanionChapter & { who5Start: number[]; who5End: number[] }
  state: CompanionState
  patch: ReturnType<typeof useCompanionState>['patch']
}>) {
  const { startedOn } = chapter
  const start = who5Score(chapter.who5Start)
  const end = who5Score(chapter.who5End)
  const verdict = who5Verdict(start, end)
  const done = chapterSessions(state.sessions, startedOn)
  const averages = sessionAverages(done)
  const cool = coolDown(done, startedOn)
  const tools = toolRanking(done)
  const named = triggers(done)
  const [pick, setPick] = useState<CompanionChapterRating | null>(null)
  const rating = pick ?? chapter.rating ?? null
  const choose = async (value: CompanionChapterRating) => {
    setPick(value)
    const saved = await patch({
      chapter: { startedOn, kind: 'STRESS', rating: value },
    })
    if (!saved) setPick(null)
    return saved !== null
  }
  const worse = isWorse(verdict) || lowWellbeing(end)
  const better = verdict === 'CLEARLY_BETTER' || verdict === 'A_BIT_BETTER'
  const ids = [useId(), useId(), useId(), useId()]
  return (
    <div className={styles.stage}>
      <div className={`${styles.head} ${styles.rise}`} style={rise(0)}>
        <h1 className={styles.h1}>Phiếu chặng 7 ngày</h1>
        <div className={styles.range}>
          {dateRange(startedOn, chapterEnd(startedOn))}
        </div>
      </div>

      <div className={styles.rise} style={rise(1)}>
        <SelfRating rating={rating} onChoose={choose} />
      </div>

      <section
        className={`${styles.section} ${styles.rise}`}
        style={rise(2)}
        aria-labelledby={ids[0]}
      >
        <h2 className={styles.h2} id={ids[0]}>
          Bạn có khá hơn không?
        </h2>
        <div className={styles.answer}>{VERDICT_SENTENCE[verdict]}</div>
        <Figures
          before={start}
          after={end}
          label="Chỉ số an lạc WHO-5, trên 100"
          still={false}
        />
        {ratingDisagrees(rating, verdict) && rating && (
          <p className={styles.quiet}>
            Bạn chọn “{RATING_LABEL[rating]}”, còn chỉ số cho kết quả khác. Cả
            hai đều đáng để ý.
          </p>
        )}
      </section>

      {done.length === 0 ? (
        <section className={`${styles.section} ${styles.rise}`} style={rise(3)}>
          <p className={styles.line}>
            Chặng này chưa có lần gỡ nào. Bắt đầu lại khi bạn sẵn sàng nhé.
          </p>
        </section>
      ) : (
        <>
          {averages && (
            <section
              className={`${styles.section} ${styles.rise}`}
              style={rise(3)}
              aria-labelledby={ids[1]}
            >
              <h2 className={styles.h2} id={ids[1]}>
                Mỗi lần gỡ
              </h2>
              <Figures
                before={averages.before}
                after={averages.after}
                label={`Mức căng trung bình, ${averages.count} lần`}
                still={false}
                digits={1}
                size="support"
              />
              {cool && (
                <p className={styles.line}>
                  {cool.second.settled * cool.first.total >
                  cool.first.settled * cool.second.total
                    ? 'Cuối chặng bạn hạ được về dưới 5 thường hơn. '
                    : ''}
                  Số lần căng hạ xuống dưới 5: đầu chặng {cool.first.settled}/
                  {cool.first.total}, cuối chặng {cool.second.settled}/
                  {cool.second.total}.
                </p>
              )}
            </section>
          )}

          {tools.length > 0 && (
            <section
              className={`${styles.section} ${styles.rise}`}
              style={rise(4)}
              aria-labelledby={ids[2]}
            >
              <h2 className={styles.h2} id={ids[2]}>
                Cách hợp với bạn
              </h2>
              <ol className={styles.list}>
                {tools.map((item) => (
                  <li key={item.tool}>
                    {TOOL_LABEL[item.tool]} · {changeText(item.drop)} (
                    {item.count} lần)
                  </li>
                ))}
              </ol>
            </section>
          )}

          {named.length > 0 && (
            <section
              className={`${styles.section} ${styles.rise}`}
              style={rise(5)}
              aria-labelledby={ids[3]}
            >
              <h2 className={styles.h2} id={ids[3]}>
                Điều hay làm bạn căng
              </h2>
              <ul className={styles.list}>
                {named.map((item) => (
                  <li key={item.factor}>
                    {item.label} · {item.count} lần
                    {item.fewer ? ' · đã ít đi' : ''}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <div className={styles.rise} style={rise(6)}>
        <NextStep better={better && !worse} worse={worse} />
      </div>
    </div>
  )
}

function ReportSkeleton() {
  return (
    <div className={styles.stage} aria-busy="true">
      <Skeleton width="min(100%, 320px)" height="34px" />
      <Skeleton width="100%" height="56px" />
      <Skeleton width="100%" height="140px" />
      <Skeleton width="100%" height="110px" />
      <Skeleton width="100%" height="90px" />
    </div>
  )
}

/** Phiếu chặng for a 7-day stress chặng: the closing WHO-5 first when it is missing, then the report. */
export function StressChapterReport({
  startedOn,
}: Readonly<{ startedOn: string }>) {
  const accountId = useMamAccountId()
  const { state, refresh, patch } = useCompanionState(accountId)
  const [failed, setFailed] = useState(false)

  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!accountId) return
    let live = true
    void refresh().then((next) => {
      if (live && !next) setFailed(true)
    })
    return () => {
      live = false
    }
  }, [accountId, refresh, attempt])
  const load = () => {
    setFailed(false)
    setAttempt((value) => value + 1)
  }

  const chapter =
    state?.chapters.find(
      (item) => item.startedOn === startedOn && item.kind === 'STRESS',
    ) ?? null

  let body: React.ReactNode
  if (!state) {
    body = failed ? (
      <div className={styles.stage}>
        <h1 className={styles.h1}>Chưa tải được phiếu chặng</h1>
        <p className={styles.line} role="alert">
          Bạn thử lại sau một chút nhé.
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={load}>
            Thử lại
          </button>
        </div>
      </div>
    ) : (
      <ReportSkeleton />
    )
  } else if (!chapter?.who5Start) {
    body = (
      <div className={styles.stage}>
        <h1 className={styles.h1}>Không thấy chặng này</h1>
        <p className={styles.line}>Bạn có thể bắt đầu một chặng mới.</p>
        <div className={styles.actions}>
          <Link className={styles.primary} href="/go-stress">
            Gỡ ngay
          </Link>
          <Link className={styles.link} href="/dashboard">
            Về trang chủ
          </Link>
        </div>
      </div>
    )
  } else if (!chapter.who5End) {
    body = (
      <div className={styles.stage}>
        <Who5Form
          title="Câu cuối của chặng"
          onSubmit={async (who5End) =>
            (await patch({
              chapter: { startedOn, kind: 'STRESS', who5End },
            })) !== null
          }
        />
      </div>
    )
  } else {
    body = (
      <Report
        chapter={{
          ...chapter,
          who5Start: chapter.who5Start,
          who5End: chapter.who5End,
        }}
        state={state}
        patch={patch}
      />
    )
  }
  return (
    <section className={styles.page} aria-label="Phiếu chặng gỡ stress">
      {body}
    </section>
  )
}
