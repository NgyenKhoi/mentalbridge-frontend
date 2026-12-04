import { useQuery } from '@tanstack/react-query'
import { useState, useRef } from 'react'
import { Linking, View } from 'react-native'
import { File } from 'expo-file-system'
import { useSession } from '@/auth/session-context'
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
import {
  createCredentialApi,
  credentialInput,
  validateCredentialFile,
  type CredentialFile,
  type CredentialApi,
} from './credential-api'

const status = {
  PENDING: 'Đang chờ xác minh',
  VERIFIED: 'Đã xác minh',
  REJECTED: 'Chưa được chấp nhận',
}
export function CredentialsScreen({ api }: { api: CredentialApi }) {
  const { session } = useSession()
  const query = useQuery({
    queryKey: ['specialist', session?.subject, 'credentials'],
    queryFn: api.list,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const [title, setTitle] = useState(''),
    [issuer, setIssuer] = useState(''),
    [year, setYear] = useState(''),
    [kind, setKind] = useState<'DEGREE' | 'LICENSE' | 'CERTIFICATE'>('DEGREE'),
    [file, setFile] = useState<CredentialFile | null>(null)
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [mustRefresh, setMustRefresh] = useState(false)
  const running = useRef(false)
  async function pick() {
    try {
      const picker = await import('expo-document-picker')
      const result = await picker.getDocumentAsync({
        type: ['application/pdf', 'image/jpeg', 'image/png'],
        copyToCacheDirectory: true,
        multiple: false,
      })
      if (result.canceled) return
      const asset = result.assets[0]!
      setFile(
        validateCredentialFile({
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType ?? '',
          size: asset.size ?? new File(asset.uri).size,
        }),
      )
      setNotice('')
    } catch {
      setNotice(
        'Chọn một tệp PDF, JPG hoặc PNG tối đa 10 MB. Nếu bản cài đặt chưa hỗ trợ chọn tệp, hãy cập nhật app.',
      )
    }
  }
  async function upload() {
    if (running.current || mustRefresh || !file) return
    const parsed = credentialInput.safeParse({
      title,
      issuer,
      issueYear: Number(year),
      credentialType: kind,
    })
    if (!parsed.success) {
      setNotice('Nhập tên giấy tờ, nơi cấp và năm cấp hợp lệ.')
      return
    }
    running.current = true
    setBusy(true)
    setNotice('')
    try {
      await api.upload(parsed.data, file)
      setFile(null)
      setTitle('')
      setIssuer('')
      setYear('')
      await query.refetch()
      setNotice(
        'Đã gửi giấy tờ để xét duyệt. Việc gửi tệp không tự xác minh bằng cấp.',
      )
    } catch (e) {
      setMustRefresh(true)
      setNotice(
        errorText(e) +
          ' Hãy tải lại danh sách để kiểm tra trước khi gửi lại tệp.',
      )
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  async function badge(item: NonNullable<typeof query.data>[number]) {
    if (running.current) return
    running.current = true
    setBusy(true)
    try {
      await api.badge(item, !item.badgeVisible)
      await query.refetch()
    } catch (e) {
      setNotice(errorText(e))
      setMustRefresh(true)
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  async function original(id: string) {
    try {
      const url = await api.file(id)
      await Linking.openURL(url)
    } catch (e) {
      setNotice(errorText(e))
    }
  }
  async function refresh() {
    const result = await query.refetch()
    if (result.isSuccess) {
      setMustRefresh(false)
      setNotice('Đã tải lại danh sách giấy tờ.')
    }
  }
  return (
    <FeatureScreen
      title="Bằng cấp & chứng nhận"
      description="Quản lý giấy tờ chuyên môn và huy hiệu công khai đã được xác minh."
      actions={
        <Action
          label="Tải lại"
          quiet
          disabled={busy}
          onPress={() => void refresh()}
        />
      }
    >
      {notice && <Note>{notice}</Note>}
      <Card title="Gửi giấy tờ mới">
        <Field
          label="Tên bằng cấp / chứng nhận"
          value={title}
          onChangeText={setTitle}
          editable={!busy}
          maxLength={160}
        />
        <Field
          label="Nơi cấp"
          value={issuer}
          onChangeText={setIssuer}
          editable={!busy}
          maxLength={160}
        />
        <Field
          label="Năm cấp"
          value={year}
          onChangeText={setYear}
          editable={!busy}
          keyboardType="number-pad"
          maxLength={4}
        />
        <View style={s.group}>
          {(
            [
              ['DEGREE', 'Bằng cấp'],
              ['LICENSE', 'Giấy phép'],
              ['CERTIFICATE', 'Chứng nhận'],
            ] as const
          ).map(([value, label]) => (
            <Action
              key={value}
              label={label}
              quiet={kind !== value}
              disabled={busy}
              onPress={() => setKind(value)}
            />
          ))}
        </View>
        <Action
          label={file ? `Đã chọn: ${file.name}` : 'Chọn PDF hoặc ảnh'}
          quiet
          disabled={busy}
          onPress={() => void pick()}
        />
        <Note>
          Tối đa 10 MB. Chỉ bạn và người được phép xét duyệt có quyền xem tệp
          gốc.
        </Note>
        <Action
          label={busy ? 'Đang gửi…' : 'Gửi giấy tờ để xét duyệt'}
          disabled={busy || mustRefresh || !file}
          onPress={() => void upload()}
        />
      </Card>
      {query.isPending ? (
        <Loading />
      ) : query.isError && !query.data ? (
        <Card>
          <Note>Chưa tải được giấy tờ.</Note>
          <Action label="Thử lại" onPress={() => void refresh()} />
        </Card>
      ) : query.data?.length === 0 ? (
        <Card>
          <Note>Bạn chưa gửi giấy tờ chuyên môn.</Note>
        </Card>
      ) : (
        query.data?.map((item) => (
          <Card key={item.id} title={item.title}>
            <Row label="Nơi cấp" value={item.issuer} />
            <Row label="Năm cấp" value={String(item.issueYear)} />
            <Note>
              {status[item.verificationStatus]} · Gửi {dateTime(item.createdAt)}
            </Note>
            <Action
              label="Xem tệp gốc"
              quiet
              disabled={busy}
              onPress={() => void original(item.id)}
            />
            {item.verificationStatus === 'VERIFIED' && (
              <Action
                label={
                  item.badgeVisible
                    ? 'Ẩn huy hiệu công khai'
                    : 'Hiện huy hiệu công khai'
                }
                quiet
                disabled={busy || mustRefresh}
                onPress={() => void badge(item)}
              />
            )}
          </Card>
        ))
      )}
    </FeatureScreen>
  )
}
export default function CredentialsRoute() {
  const client = useOwnerClient(),
    { session } = useSession()
  const [api] = useState(() => createCredentialApi(client, session!.subject))
  return <CredentialsScreen api={api} />
}
