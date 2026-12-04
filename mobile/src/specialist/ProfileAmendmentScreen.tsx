import { useQuery } from '@tanstack/react-query'
import { useState, useRef } from 'react'
import { View } from 'react-native'
import { useSession } from '@/auth/session-context'
import type { Responses } from '@/parity/contracts'
import {
  Action,
  Card,
  FeatureScreen,
  Field,
  Loading,
  Note,
  Row,
  dateTime,
  errorText,
  featureStyles as s,
} from '@/parity/feature-ui'
import { useOwnerClient } from '@/parity/use-owner-client'
import { createCredentialApi } from './credential-api'
import {
  validateSpecialistProfileForm,
  type SpecialistProfileForm,
} from './specialist-model'

const statuses = {
  DRAFT: 'Bản nháp',
  PENDING_REVIEW: 'Đang chờ xét duyệt',
  REJECTED: 'Cần bổ sung và gửi lại',
  APPROVED: 'Đã duyệt',
  CANCELLED: 'Đã hủy yêu cầu',
}
const areas = [
  ['DEPRESSIVE_SYMPTOMS', 'Cảm xúc trầm buồn'],
  ['ANXIETY_SYMPTOMS', 'Lo âu'],
] as const
export default function ProfileAmendmentScreen() {
  const client = useOwnerClient(),
    { session } = useSession()
  const [api] = useState(() => createCredentialApi(client, session!.subject))
  const query = useQuery({
    queryKey: ['specialist', session?.subject, 'amendment'],
    queryFn: api.current,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const [draft, setForm] = useState<SpecialistProfileForm | null>(null),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [stale, setStale] = useState(false),
    [confirm, setConfirm] = useState<'submit' | 'cancel' | null>(null)
  const running = useRef(false),
    item = query.data?.amendment
  const proposed =
    query.data?.amendment?.proposedProfile ?? query.data?.approvedProfile
  const form =
    draft ??
    (proposed
      ? {
          displayName: proposed.displayName,
          bio: proposed.bio,
          supportAreas: proposed.supportAreas,
          languages: ['vi'] as const,
          timezone: 'Asia/Ho_Chi_Minh',
          yearsOfExperience: String(proposed.yearsOfExperience),
        }
      : null)
  const terminal = !item || ['APPROVED', 'CANCELLED'].includes(item.status)
  const dirty = Boolean(
    form &&
    item &&
    (form.displayName !== item.proposedProfile.displayName ||
      form.bio !== item.proposedProfile.bio ||
      JSON.stringify(form.supportAreas) !==
        JSON.stringify(item.proposedProfile.supportAreas) ||
      Number(form.yearsOfExperience) !==
        item.proposedProfile.yearsOfExperience),
  )
  async function run(
    operation: () => Promise<Responses['amendment']>,
    message: string,
  ) {
    if (running.current || stale) return
    running.current = true
    setBusy(true)
    setNotice('')
    try {
      await operation()
      const fresh = await query.refetch()
      if (fresh.isSuccess) setForm(null)
      else setStale(true)
      setNotice(message)
      setConfirm(null)
    } catch (e) {
      setNotice(errorText(e))
      setStale(true)
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  function save() {
    if (!item || !form || terminal) return
    const validation = validateSpecialistProfileForm(form)
    if (!validation.success) {
      setNotice(Object.values(validation.errors).join(' '))
      return
    }
    void run(
      () => api.save(item, validation.value),
      item.status === 'PENDING_REVIEW'
        ? 'Đã đưa yêu cầu về bản nháp và lưu thay đổi. Hãy gửi lại để xét duyệt.'
        : 'Đã lưu bản nháp. Hồ sơ công khai vẫn giữ nguyên.',
    )
  }
  return (
    <FeatureScreen
      title="Cập nhật hồ sơ đã duyệt"
      description="Thay đổi được lưu trong yêu cầu riêng; hồ sơ công khai chỉ cập nhật sau khi được duyệt."
      actions={
        <Action
          label="Tải lại"
          quiet
          disabled={busy}
          onPress={() =>
            void query.refetch().then((result) => {
              if (result.isSuccess) {
                setStale(false)
                setForm(null)
              }
            })
          }
        />
      }
    >
      {notice && <Note>{notice}</Note>}
      {query.isPending ? (
        <Loading />
      ) : !query.data ? (
        <Card>
          <Note>
            Chưa thể mở hồ sơ chỉnh sửa. Bạn cần có hồ sơ đã được phê duyệt.
          </Note>
          <Action label="Thử lại" onPress={() => void query.refetch()} />
        </Card>
      ) : (
        <>
          <Card title="Hồ sơ đang công khai">
            <Row label="Tên" value={query.data.approvedProfile.displayName} />
            <Note>{query.data.approvedProfile.bio}</Note>
          </Card>
          {item && (
            <Card title={statuses[item.status]}>
              <Note>Cập nhật {dateTime(item.updatedAt)}</Note>
              {item.status === 'REJECTED' && (
                <Note>
                  Hồ sơ cần được bổ sung trước khi gửi lại. Kiểm tra nội dung và
                  bằng cấp đính kèm của bạn.
                </Note>
              )}
            </Card>
          )}
          {terminal ? (
            <Action
              label="Tạo yêu cầu chỉnh sửa"
              disabled={busy || stale}
              onPress={() =>
                void run(
                  () => api.start(query.data!.approvedProfile.version),
                  'Đã mở bản nháp để bạn chỉnh sửa.',
                )
              }
            />
          ) : (
            form && (
              <Card title="Nội dung đề xuất">
                <Field
                  label="Tên hiển thị"
                  value={form.displayName}
                  editable={!busy}
                  onChangeText={(value) =>
                    setForm({ ...form, displayName: value })
                  }
                  maxLength={120}
                />
                <Field
                  label="Giới thiệu chuyên môn"
                  value={form.bio}
                  editable={!busy}
                  onChangeText={(value) => setForm({ ...form, bio: value })}
                  multiline
                  maxLength={2000}
                />
                <Field
                  label="Số năm kinh nghiệm"
                  value={form.yearsOfExperience}
                  editable={!busy}
                  onChangeText={(value) =>
                    setForm({ ...form, yearsOfExperience: value })
                  }
                  keyboardType="number-pad"
                  maxLength={2}
                />
                <View style={s.group}>
                  {areas.map(([value, label]) => (
                    <Action
                      key={value}
                      label={label}
                      quiet={!form.supportAreas.includes(value)}
                      disabled={busy}
                      onPress={() =>
                        setForm({
                          ...form,
                          supportAreas: form.supportAreas.includes(value)
                            ? form.supportAreas.filter((x) => x !== value)
                            : [...form.supportAreas, value],
                        })
                      }
                    />
                  ))}
                </View>
                <Action
                  label={
                    item?.status === 'PENDING_REVIEW'
                      ? 'Sửa và đưa về bản nháp'
                      : 'Lưu bản nháp'
                  }
                  disabled={busy || stale || !dirty}
                  onPress={save}
                />
                <Action
                  label={
                    item?.status === 'REJECTED'
                      ? 'Gửi lại để xét duyệt'
                      : 'Gửi xét duyệt'
                  }
                  disabled={
                    busy || stale || dirty || item?.status === 'PENDING_REVIEW'
                  }
                  onPress={() => setConfirm('submit')}
                />
                <Action
                  label="Hủy yêu cầu chỉnh sửa"
                  quiet
                  disabled={busy || stale}
                  onPress={() => setConfirm('cancel')}
                />
              </Card>
            )
          )}
          {confirm && item && (
            <Card
              title={
                confirm === 'cancel'
                  ? 'Hủy yêu cầu này?'
                  : 'Gửi nội dung để xét duyệt?'
              }
            >
              <Note>
                {confirm === 'cancel'
                  ? 'Hồ sơ công khai của bạn vẫn được giữ nguyên.'
                  : 'Bạn xác nhận nội dung và thông tin chuyên môn đã chính xác.'}
              </Note>
              <Action
                label="Xác nhận"
                disabled={busy || stale}
                onPress={() =>
                  void run(
                    () =>
                      api.command(
                        item,
                        confirm === 'cancel'
                          ? 'cancel'
                          : item.status === 'REJECTED'
                            ? 'resubmit'
                            : 'submit',
                      ),
                    confirm === 'cancel'
                      ? 'Đã hủy yêu cầu chỉnh sửa.'
                      : 'Đã gửi xét duyệt.',
                  )
                }
              />
              <Action
                label="Quay lại"
                quiet
                disabled={busy}
                onPress={() => setConfirm(null)}
              />
            </Card>
          )}
        </>
      )}
    </FeatureScreen>
  )
}
