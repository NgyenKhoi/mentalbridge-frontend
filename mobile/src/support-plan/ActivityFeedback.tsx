import { useRef, useState } from 'react'
import { View } from 'react-native'
import {
  Action,
  Field,
  Note,
  featureStyles as s,
  errorText,
} from '@/parity/feature-ui'
import type { Engagement } from '@/parity/contracts'
import type { ActionOccurrence } from './support-plan-action-contract'
import type { SupportPlanActionApi } from './support-plan-action-api'

const helpfulness = [
  ['NOT_HELPFUL', 'Chưa hữu ích'],
  ['A_LITTLE_HELPFUL', 'Một chút'],
  ['HELPFUL', 'Hữu ích'],
  ['VERY_HELPFUL', 'Rất hữu ích'],
] as const
const barriers = [
  ['LOW_ENERGY', 'Ít năng lượng'],
  ['NOT_ENOUGH_TIME', 'Thiếu thời gian'],
  ['DIFFICULT_TO_START', 'Khó bắt đầu'],
  ['NOT_A_GOOD_FIT', 'Chưa phù hợp'],
  ['OTHER', 'Khác'],
] as const

export function ActivityFeedback({
  api,
  occurrence,
  disabled,
  onRefresh,
}: {
  api: SupportPlanActionApi
  occurrence: ActionOccurrence
  disabled: boolean
  onRefresh: () => Promise<void>
}) {
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [stale, setStale] = useState(false),
    [notice, setNotice] = useState('')
  const [rating, setRating] = useState(occurrence.helpfulness ?? null),
    [barrier, setBarrier] = useState(occurrence.barrierCode ?? null),
    [reflection, setReflection] = useState(occurrence.reflection ?? ''),
    [reuse, setReuse] = useState(occurrence.summaryReuseApproved ?? false)
  const running = useRef(false)
  if (
    !api.replaceOccurrenceEngagement ||
    !api.clearOccurrenceEngagement ||
    !['COMPLETED', 'SKIPPED'].includes(occurrence.state)
  )
    return null
  async function save(clear = false) {
    if (running.current || stale || disabled) return
    running.current = true
    setBusy(true)
    setNotice('')
    try {
      if (clear) await api.clearOccurrenceEngagement!(occurrence)
      else {
        const body: Engagement = {
          state: occurrence.state === 'COMPLETED' ? 'COMPLETED' : 'SKIPPED',
          hidden: occurrence.hidden ?? false,
          helpfulness: occurrence.state === 'COMPLETED' ? rating : null,
          barrierCode: occurrence.state === 'SKIPPED' ? barrier : null,
          reflection: reflection.trim() || null,
          summaryReuseApproved: reuse,
        }
        await api.replaceOccurrenceEngagement!(occurrence, body)
      }
      setStale(true)
      setNotice(
        clear
          ? 'Đã xóa phản hồi. Trạng thái hoạt động được giữ lại.'
          : 'Đã lưu phản hồi của bạn.',
      )
      try {
        await onRefresh()
      } catch {
        setNotice('Đã lưu. Hãy tải lại hoạt động để xem trạng thái mới nhất.')
      }
    } catch (error) {
      setStale(true)
      setNotice(errorText(error))
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return (
    <View style={s.stack}>
      <Action
        label={open ? 'Thu gọn phản hồi' : 'Chia sẻ cảm nhận về hoạt động'}
        quiet
        disabled={busy || disabled}
        onPress={() => setOpen(!open)}
      />
      {open && (
        <>
          <Note>
            {occurrence.state === 'COMPLETED'
              ? 'Hoạt động này hữu ích với bạn thế nào?'
              : 'Điều gì khiến bạn chưa thực hiện được?'}
          </Note>
          <View style={s.group}>
            {occurrence.state === 'COMPLETED'
              ? helpfulness.map(([value, label]) => (
                  <Action
                    key={value}
                    label={`${rating === value ? '✓ ' : ''}${label}`}
                    quiet={rating !== value}
                    disabled={busy || stale || disabled}
                    onPress={() => setRating(rating === value ? null : value)}
                  />
                ))
              : barriers.map(([value, label]) => (
                  <Action
                    key={value}
                    label={`${barrier === value ? '✓ ' : ''}${label}`}
                    quiet={barrier !== value}
                    disabled={busy || stale || disabled}
                    onPress={() => setBarrier(barrier === value ? null : value)}
                  />
                ))}
          </View>
          <Field
            label="Ghi chú riêng (không bắt buộc)"
            multiline
            maxLength={500}
            value={reflection}
            onChangeText={setReflection}
            editable={!busy && !stale && !disabled}
          />
          <Action
            label={`${reuse ? '✓ ' : ''}Cho phép dùng phản hồi trong lần nhìn lại kế hoạch`}
            quiet
            disabled={busy || stale || disabled}
            onPress={() => setReuse(!reuse)}
          />
          <Note>
            Lựa chọn này không chia sẻ trực tiếp danh sách hoạt động của bạn.
          </Note>
          <View style={s.group}>
            <Action
              label="Lưu phản hồi"
              disabled={busy || stale || disabled}
              onPress={() => void save()}
            />
            <Action
              label="Xóa phản hồi đã lưu"
              quiet
              disabled={
                busy || stale || disabled || !occurrence.engagementUpdatedAt
              }
              onPress={() => void save(true)}
            />
          </View>
        </>
      )}
      {notice && <Note>{notice}</Note>}
      {stale && (
        <Action
          label="Tải lại hoạt động"
          quiet
          disabled={busy}
          onPress={() =>
            void onRefresh().catch(() =>
              setNotice('Chưa tải lại được. Phản hồi đang nhập vẫn được giữ.'),
            )
          }
        />
      )}
    </View>
  )
}
