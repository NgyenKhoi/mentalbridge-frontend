'use client'

import { ChevronRight, X } from 'lucide-react'
import { useCallback, useId, useState, type ReactNode } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Disclosure } from '@/components/ui/Disclosure'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import type { SupportPlanPersonalizationAuthority } from '../api/browser-support-plan'
import type { SupportPlanV3 } from '../api/support-plan-contract'
import { cadenceLine } from './PlanPanel'
import { estimateDailyMinutes, planActions } from './workspace-model'

type Props = Readonly<{
  draft: SupportPlanV3
  busy: boolean
  starting: boolean
  updating: boolean
  /** Why Start is unavailable for now (a stale draft); shown next to the button. */
  blockedReason?: string
  /** Unsaved edits inside a dialog; closing it asks before discarding them. */
  preferencesDirty: boolean
  scheduleDirty: boolean
  /** The form shown in the preferences dialog; `onSaved` closes it. */
  preferences: (
    onSaved: (saved: SupportPlanPersonalizationAuthority) => void,
  ) => ReactNode
  /** Resource choices, only for an older resource-based draft. */
  choices?: ReactNode
  schedule: ReactNode
  onStart: () => void
  onDiscard: () => void
}>

/** The first useful thing after starting: professional help first, then by order. */
export function firstAction(plan: SupportPlanV3) {
  const actions = planActions(plan).filter(
    (action) =>
      action.status !== 'ENDED' &&
      action.actionType !== 'REASSESSMENT_SCREENING',
  )
  return (
    actions.find(
      (action) =>
        action.actionType === 'PROFESSIONAL_SUPPORT' &&
        action.pathRole === 'PRIMARY',
    ) ?? actions[0]
  )
}

type Panel = 'preferences' | 'schedule'

/** A setting that opens in a dialog; its content mounts only while open, so closing discards edits. */
export function SettingDialog({
  open,
  title,
  titleId,
  onClose,
  children,
}: Readonly<{
  open: boolean
  title: string
  titleId: string
  onClose: () => void
  children: ReactNode
}>) {
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)
  const unmount = useCallback(() => setMounted(false), [])
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      onAfterClose={unmount}
      labelledBy={titleId}
      className="mbw-setting-dialog"
    >
      <div className="mbw-setting-head">
        <h2 id={titleId}>{title}</h2>
        <button
          type="button"
          className="mbw-setting-close"
          aria-label={`Đóng ${title}`}
          onClick={onClose}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="mbw-setting-body">{mounted && children}</div>
    </Dialog>
  )
}

function SettingRow({
  title,
  meta,
  onOpen,
}: Readonly<{ title: string; meta: string; onOpen: () => void }>) {
  return (
    <button
      type="button"
      className="mbw-adjust-row mbw-setting-row"
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <span>
        <strong>{title}</strong>
        <small>{meta}</small>
      </span>
      <ChevronRight size={20} aria-hidden="true" />
    </button>
  )
}

export default function ProposalPreview({
  draft,
  busy,
  starting,
  updating,
  blockedReason,
  preferencesDirty,
  scheduleDirty,
  preferences,
  choices,
  schedule,
  onStart,
  onDiscard,
}: Props) {
  const statusId = useId()
  const preferencesTitleId = useId()
  const scheduleTitleId = useId()
  const { confirm } = useFeedback()
  const [open, setOpen] = useState<Panel | null>(null)
  const [savedNote, setSavedNote] = useState<string>()
  async function close(panel: Panel) {
    const dirty = panel === 'preferences' ? preferencesDirty : scheduleDirty
    if (
      dirty &&
      !(await confirm({
        title: 'Bỏ thay đổi chưa lưu?',
        description: 'Những gì bạn vừa chọn sẽ không được giữ.',
        confirmLabel: 'Bỏ thay đổi',
        cancelLabel: 'Tiếp tục chỉnh',
      }))
    )
      return
    setOpen(null)
  }
  const first = firstAction(draft)
  const fourteenDays = Boolean(draft.cycle)
  const minutes = estimateDailyMinutes(draft)
  return (
    <section className="mbw-proposal" aria-labelledby="mbw-proposal-title">
      <div className="mbw-tile mbw-proposal-head">
        <h2 id="mbw-proposal-title">
          {fourteenDays
            ? 'Kế hoạch 14 ngày dành cho bạn'
            : 'Kế hoạch đang chờ bạn bắt đầu'}
        </h2>
        <p className="mbw-lead">
          {minutes > 0 && `Khoảng ${minutes} phút mỗi ngày. `}Bạn đổi lịch được
          bất cứ lúc nào.
        </p>
        {first && (
          <div className="mbw-first">
            <p className="mbw-quiet">Việc đầu tiên</p>
            <p className="mbw-row-title">{first.presentation.title}</p>
            <p className="mbw-quiet">{cadenceLine(first)}</p>
          </div>
        )}
      </div>

      <div className="mbw-proposal-focuses">
        {(draft.focuses ?? []).map((focus) => (
          <section
            key={focus.focusId}
            className="mbw-focus"
            aria-labelledby={`proposal-focus-${focus.focusId}`}
          >
            <h3 id={`proposal-focus-${focus.focusId}`}>{focus.title}</h3>
            {focus.rationale && <p className="mbw-why">{focus.rationale}</p>}
            <ul className="mbw-action-list">
              {focus.actions
                .filter((action) => action.status !== 'ENDED')
                .map((action) => (
                  <li key={action.actionId}>
                    <p className="mbw-row-title">{action.presentation.title}</p>
                    <p className="mbw-quiet">{cadenceLine(action)}</p>
                  </li>
                ))}
            </ul>
          </section>
        ))}
        {fourteenDays && (
          <p className="mbw-quiet">
            Sau 14 ngày, bạn được mời xem lại kế hoạch. Không có gì tự thay đổi
            nếu bạn chưa chọn.
          </p>
        )}
      </div>

      <div className="mbw-setting-rows">
        <SettingRow
          title="Điều chỉnh theo ý bạn"
          meta={savedNote ?? 'Không bắt buộc'}
          onOpen={() => setOpen('preferences')}
        />
        <SettingRow
          title="Đổi giờ và tần suất"
          meta="Chọn ngày, giờ và thời lượng"
          onOpen={() => setOpen('schedule')}
        />
      </div>
      <p className="sr-only" role="status">
        {savedNote ?? ''}
      </p>
      {choices && (
        <Disclosure summary="Chọn nội dung (không bắt buộc)">
          {choices}
        </Disclosure>
      )}
      <SettingDialog
        open={open === 'preferences'}
        title="Điều chỉnh theo ý bạn"
        titleId={preferencesTitleId}
        onClose={() => void close('preferences')}
      >
        {preferences((saved) => {
          setSavedNote(
            saved.value.status === 'SKIPPED'
              ? 'Đã bỏ qua, dùng lựa chọn mặc định'
              : 'Đã lưu lựa chọn của bạn',
          )
          setOpen(null)
        })}
      </SettingDialog>
      <SettingDialog
        open={open === 'schedule'}
        title="Đổi giờ và tần suất"
        titleId={scheduleTitleId}
        onClose={() => void close('schedule')}
      >
        {schedule}
      </SettingDialog>

      <div className="mbw-sticky-actions">
        {/* Always mounted so the change of text is announced. */}
        <p id={statusId} className="mbw-quiet" role="status">
          {updating
            ? 'Đang cập nhật kế hoạch theo lựa chọn của bạn…'
            : (blockedReason ?? '')}
        </p>
        <div className="mbw-actions">
          <button
            type="button"
            className="mbw-primary"
            disabled={busy || updating || Boolean(blockedReason)}
            aria-describedby={statusId}
            onClick={onStart}
          >
            {starting ? 'Đang bắt đầu…' : 'Bắt đầu kế hoạch'}
          </button>
          <button
            type="button"
            className="mbw-text-button"
            disabled={busy || updating}
            onClick={onDiscard}
          >
            Không dùng kế hoạch này
          </button>
        </div>
      </div>
    </section>
  )
}
