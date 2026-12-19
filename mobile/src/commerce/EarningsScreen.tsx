import { useQuery, useQueryClient } from '@tanstack/react-query'
import { randomUUID } from 'expo-crypto'
import { useCallback, useRef, useState } from 'react'
import { View } from 'react-native'
import { useSession } from '@/auth/session-context'
import { useForegroundRefresh } from '@/api/use-foreground-refresh'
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
  money,
} from '@/parity/feature-ui'
import type { SaveDestination } from '@/parity/contracts'
import { useOwnerClient } from '@/parity/use-owner-client'
import { createCommerceApi, type CommerceApi } from './commerce-api'

const payoutStatus = {
  PENDING: 'Đang chờ xử lý',
  PROCESSING: 'Đang chuyển tiền',
  SUCCEEDED: 'Đã chi trả',
  FAILED: 'Chưa chi trả thành công',
  UNKNOWN: 'Đang xác minh kết quả',
}
const earningStatus: Record<string, string> = {
  PENDING_SETTLEMENT: 'Đang chờ quyết toán',
  AVAILABLE: 'Có thể rút',
  PROCESSING: 'Đang xử lý chi trả',
  PAID: 'Đã chi trả',
  REVERSED: 'Đã điều chỉnh',
}
export function EarningsScreen({ api }: { api: CommerceApi }) {
  const { session } = useSession(),
    cache = useQueryClient()
  const key = ['commerce', session?.subject, 'earnings']
  const query = useQuery({ queryKey: key, queryFn: api.earnings, retry: false })
  const banks = useQuery({
    queryKey: ['commerce', session?.subject, 'banks'],
    queryFn: api.banks,
    retry: false,
    enabled: query.data?.payoutProvider === 'PAYOS',
  })
  const [edit, setEdit] = useState(false),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState('')
  const [account, setAccount] = useState(''),
    [holder, setHolder] = useState(''),
    [bank, setBank] = useState(''),
    [search, setSearch] = useState(''),
    [kind, setKind] = useState<'MOMO_WALLET' | 'BANK_ACCOUNT'>('MOMO_WALLET')
  const running = useRef(false),
    intent = useRef<{ destinationId: string; key: string } | null>(null)
  const [uncertain, setUncertain] = useState(false)
  const data = query.data,
    destination = data?.destination
  const payos =
    data?.payoutProvider === 'PAYOS' ||
    data?.payoutAvailability?.mode === 'PAYOS'
  const ready = data?.payoutAvailability
    ? data.payoutAvailability.ready &&
      data.payoutAvailability.mode !== 'DISABLED'
    : Boolean(data?.payoutProvider)
  const canWithdraw = Boolean(
    data &&
    ready &&
    !query.isFetching &&
    !query.isError &&
    destination?.status === 'VERIFIED' &&
    destination.usableForPayout !== false &&
    (!payos ||
      (destination.provider === 'PAYOS' &&
        destination.destinationType === 'BANK_ACCOUNT')) &&
    data.balance.availableVnd >= data.minimumWithdrawalVnd,
  )
  const refresh = useCallback(() => {
    if (!running.current) void query.refetch()
  }, [query])
  useForegroundRefresh(refresh, true)
  async function save() {
    if (running.current || uncertain) return
    const destinationType = payos ? 'BANK_ACCOUNT' : kind
    const body: SaveDestination = {
      destinationType,
      accountReference: account.trim(),
      accountHolderName: holder.trim(),
      ...(destinationType === 'BANK_ACCOUNT' ? { bankCode: bank } : {}),
    }
    if (
      !/^[0-9]{6,32}$/.test(body.accountReference) ||
      !body.accountHolderName ||
      body.accountHolderName.length > 100 ||
      (destinationType === 'BANK_ACCOUNT' && !body.bankCode)
    ) {
      setNotice('Kiểm tra số tài khoản, tên chủ tài khoản và ngân hàng.')
      return
    }
    if (payos && !banks.data?.items.some((x) => x.bin === bank)) {
      setNotice('Chọn ngân hàng từ danh sách đang được hỗ trợ.')
      return
    }
    running.current = true
    setBusy(true)
    setNotice('')
    try {
      await cache.cancelQueries({ queryKey: key })
      const saved = await api.saveDestination(body)
      setAccount('')
      setHolder('')
      setEdit(false)
      await query.refetch()
      setNotice(
        saved.status === 'VERIFIED'
          ? 'Đã lưu nơi nhận tiền.'
          : 'Đã lưu. Tài khoản nhận tiền cần được xác nhận trước khi rút.',
      )
    } catch (e) {
      setNotice(errorText(e))
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  async function withdraw() {
    if (running.current || !destination || (!canWithdraw && !uncertain)) return
    if (!intent.current)
      intent.current = { destinationId: destination.id, key: randomUUID() }
    running.current = true
    setBusy(true)
    setNotice('')
    try {
      await cache.cancelQueries({ queryKey: key })
      const updated = await api.withdraw(
        intent.current.destinationId,
        intent.current.key,
      )
      cache.setQueryData(key, updated)
      setConfirm(false)
      setUncertain(false)
      intent.current = null
      setNotice('Yêu cầu chi trả đã được ghi nhận. Xem trạng thái bên dưới.')
    } catch (e) {
      setUncertain(true)
      setNotice(
        errorText(e) +
          ' Chưa rõ kết quả yêu cầu; thử kiểm tra lại cùng yêu cầu để tránh rút trùng.',
      )
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return (
    <FeatureScreen
      title="Thu nhập & thanh toán"
      description="Theo dõi thu nhập và nơi nhận tiền của bạn."
      actions={
        <Action label="Làm mới" quiet disabled={busy} onPress={refresh} />
      }
    >
      {notice && <Note>{notice}</Note>}
      {query.isPending ? (
        <Loading />
      ) : !data ? (
        <Card>
          <Note>Chưa tải được thu nhập.</Note>
          <Action label="Thử lại" onPress={refresh} />
        </Card>
      ) : (
        <>
          <Card title="Số dư của bạn">
            <Row label="Có thể rút" value={money(data.balance.availableVnd)} />
            <Row
              label="Chờ quyết toán"
              value={money(data.balance.pendingSettlementVnd)}
            />
            <Row
              label="Đang chi trả"
              value={money(data.balance.processingVnd)}
            />
            <Row label="Đã chi trả" value={money(data.balance.paidVnd)} />
            {data.balance.retryPendingVnd !== undefined && (
              <Row
                label="Chờ xử lý lại"
                value={money(data.balance.retryPendingVnd)}
              />
            )}
            <Row
              label="Rút tối thiểu"
              value={money(data.minimumWithdrawalVnd)}
            />
            {!ready && (
              <Note>
                Rút tiền tạm thời chưa mở. Bạn vẫn có thể theo dõi thu nhập.
              </Note>
            )}
            {data.payoutProvider === 'FAKE' && (
              <Note>Chế độ thử nghiệm, không chuyển tiền thật.</Note>
            )}
            <Action
              label={
                uncertain ? 'Kiểm tra yêu cầu chi trả' : 'Yêu cầu rút tiền'
              }
              disabled={busy || (!canWithdraw && !uncertain)}
              onPress={() => setConfirm(true)}
            />
          </Card>
          {confirm && (
            <Card title="Xác nhận yêu cầu chi trả">
              <Row
                label="Số tiền hiện có thể rút"
                value={money(data.balance.availableVnd)}
              />
              <Row
                label="Nơi nhận"
                value={destination?.displayHint ?? 'Chưa có'}
              />
              <Note>
                Hệ thống kiểm tra số dư và tài khoản nhận tiền một lần nữa khi
                gửi yêu cầu. Trạng thái chuyển tiền được cập nhật trong lịch sử
                chi trả.
              </Note>
              <Action
                label={
                  busy
                    ? 'Đang gửi…'
                    : uncertain
                      ? 'Kiểm tra lại cùng yêu cầu'
                      : 'Xác nhận rút tiền'
                }
                disabled={busy}
                onPress={() => void withdraw()}
              />
              <Action
                label="Đóng"
                quiet
                disabled={busy}
                onPress={() => setConfirm(false)}
              />
            </Card>
          )}
          <Card title="Tài khoản nhận tiền">
            {destination ? (
              <>
                <Row label="Thông tin đã lưu" value={destination.displayHint} />
                <Row label="Ngân hàng" value={destination.bankName ?? '—'} />
                <Note>
                  {destination.status === 'VERIFIED' &&
                  destination.usableForPayout !== false
                    ? 'Đã xác nhận.'
                    : destination.status === 'PENDING_CONFIRMATION'
                      ? 'Đang chờ xác nhận tài khoản nhận tiền.'
                      : 'Cần cập nhật hoặc xác nhận lại thông tin nhận tiền.'}
                </Note>
              </>
            ) : (
              <Note>Bạn chưa thêm tài khoản nhận tiền.</Note>
            )}
            <Action
              label={
                destination ? 'Cập nhật nơi nhận tiền' : 'Thêm nơi nhận tiền'
              }
              quiet
              disabled={busy || uncertain || query.isError}
              onPress={() => setEdit(!edit)}
            />
            {edit && (
              <View style={s.stack}>
                {!payos && (
                  <View style={s.group}>
                    <Action
                      label="Ví MoMo"
                      quiet={kind !== 'MOMO_WALLET'}
                      onPress={() => setKind('MOMO_WALLET')}
                    />
                    <Action
                      label="Tài khoản ngân hàng"
                      quiet={kind !== 'BANK_ACCOUNT'}
                      onPress={() => setKind('BANK_ACCOUNT')}
                    />
                  </View>
                )}
                {(payos || kind === 'BANK_ACCOUNT') && (
                  <>
                    <Field
                      label="Tìm ngân hàng"
                      value={search}
                      onChangeText={setSearch}
                    />
                    {banks.isPending && payos ? (
                      <Loading />
                    ) : banks.isError && payos ? (
                      <>
                        <Note>Chưa tải được ngân hàng hỗ trợ.</Note>
                        <Action
                          label="Tải lại ngân hàng"
                          onPress={() => void banks.refetch()}
                        />
                      </>
                    ) : payos ? (
                      <View style={s.stack}>
                        {banks.data?.items
                          .filter((x) =>
                            [x.name, x.shortName, x.bin]
                              .join(' ')
                              .toLocaleLowerCase('vi')
                              .includes(search.toLocaleLowerCase('vi')),
                          )
                          .slice(0, 8)
                          .map((x) => (
                            <Action
                              key={x.bin}
                              label={`${bank === x.bin ? '✓ ' : ''}${x.shortName ?? x.name} · ${x.bin}`}
                              quiet={bank !== x.bin}
                              onPress={() => setBank(x.bin)}
                            />
                          ))}
                      </View>
                    ) : (
                      <Field
                        label="Mã ngân hàng"
                        value={bank}
                        onChangeText={setBank}
                      />
                    )}
                  </>
                )}
                <Field
                  label={
                    payos || kind === 'BANK_ACCOUNT'
                      ? 'Số tài khoản'
                      : 'Số ví MoMo'
                  }
                  value={account}
                  onChangeText={setAccount}
                  keyboardType="number-pad"
                  maxLength={32}
                />
                <Field
                  label="Tên chủ tài khoản"
                  value={holder}
                  onChangeText={setHolder}
                  autoCapitalize="characters"
                  maxLength={100}
                />
                <Note>
                  Thông tin mới có thể cần xác nhận trước khi nhận tiền.
                </Note>
                <Action
                  label="Lưu nơi nhận tiền"
                  disabled={busy}
                  onPress={() => void save()}
                />
              </View>
            )}
          </Card>
          <Card title="Lịch sử chi trả">
            {data.payouts.length === 0 ? (
              <Note>Chưa có yêu cầu chi trả.</Note>
            ) : (
              data.payouts.map((item) => (
                <View key={item.id} style={s.stack}>
                  <Row
                    label={dateTime(item.requestedAt)}
                    value={money(item.amountVnd)}
                  />
                  <Note>
                    {payoutStatus[item.status]}
                    {item.reconciliationStatus === 'NEEDS_REVIEW'
                      ? ' · Đang chờ đối soát'
                      : ''}
                    {item.closedAt ? ' · Đã đóng yêu cầu' : ''}
                  </Note>
                </View>
              ))
            )}
          </Card>
          <Card title="Chi tiết thu nhập">
            {data.earnings.length === 0 ? (
              <Note>Chưa có khoản thu nhập nào.</Note>
            ) : (
              data.earnings.map((item) => (
                <View key={item.id} style={s.stack}>
                  <Row
                    label={dateTime(item.earnedAt)}
                    value={money(item.earningAmountVnd)}
                  />
                  <Note>
                    {earningStatus[item.status] ?? 'Đang cập nhật'} · Có thể
                    quyết toán: {dateTime(item.settlementAvailableAt)}
                  </Note>
                </View>
              ))
            )}
          </Card>
        </>
      )}
    </FeatureScreen>
  )
}
export default function EarningsRoute() {
  const client = useOwnerClient()
  const [api] = useState(() => createCommerceApi(client))
  return <EarningsScreen api={api} />
}
