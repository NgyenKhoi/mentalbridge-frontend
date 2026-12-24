import { useQuery, useQueryClient } from '@tanstack/react-query'
import { randomUUID } from 'expo-crypto'
import { useRef, useState } from 'react'
import { Linking, View, type ScrollView } from 'react-native'
import { Text } from '@/components/Text'
import QRCode from 'react-native-qrcode-svg'
import { useSession } from '@/auth/session-context'
import { useForegroundRefresh } from '@/api/use-foreground-refresh'
import {
  Action,
  Card,
  FeatureScreen,
  Loading,
  Note,
  Row,
  dateTime,
  errorText,
  featureStyles as s,
  money,
} from '@/parity/feature-ui'
import { useOwnerClient } from '@/parity/use-owner-client'
import { type Responses } from '@/parity/contracts'
import {
  createCommerceApi,
  paymentLink,
  type CommerceApi,
} from './commerce-api'

const freePerks = [
  'Bài sàng lọc và gợi ý hỗ trợ',
  'Nhật ký và check-in cảm xúc',
  'Trò chuyện với Mầm mỗi ngày',
  'Thư viện tài nguyên tự chăm sóc',
]
const planNames = { FREE: 'Miễn phí', PLUS: 'Plus', PREMIUM: 'Premium' }

const paymentStatus = {
  PENDING: 'Đang chờ thanh toán',
  SUCCEEDED: 'Thanh toán thành công',
  FAILED: 'Giao dịch không hoàn tất',
  CHARGEBACK: 'Giao dịch đã được hoàn trả',
}
export function SubscriptionScreen({ api }: { api: CommerceApi }) {
  const { session } = useSession(),
    cache = useQueryClient()
  const key = ['commerce', session?.subject, 'subscription']
  const scrollRef = useRef<ScrollView>(null)
  const contentRef = useRef<View>(null)
  const planListRef = useRef<View>(null)
  const policyRef = useRef<View>(null)
  function jumpTo(section: View | null) {
    if (!section || !contentRef.current) return
    section.measureLayout(contentRef.current, (_x, y) => {
      scrollRef.current?.scrollTo({ y, animated: false })
    })
  }
  const query = useQuery({
    queryKey: key,
    retry: false,
    queryFn: async () => {
      const [catalogue, subscription, payments] = await Promise.all([
        api.catalogue(),
        api.subscription(),
        api.payments(),
      ])
      return { catalogue, subscription, payments }
    },
  })
  const [payment, setPayment] = useState<Responses['payment'] | null>(null)
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [cancelOpen, setCancelOpen] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [uncertainPlan, setUncertainPlan] = useState<string | null>(null)
  const intent = useRef<{ id: string; key: string } | null>(null),
    cancelKey = useRef<string | null>(null),
    running = useRef(false)
  const activePayment =
    payment ??
    query.data?.payments.items.find((x) => x.status === 'PENDING') ??
    null
  const refresh = async () => {
    if (running.current) return
    running.current = true
    setBusy(true)
    try {
      if (activePayment) {
        const latest = await api.payment(activePayment.paymentId)
        setPayment(latest)
      }
      await query.refetch()
      await Promise.all([
        cache.invalidateQueries({
          queryKey: ['appointment-credits', session?.subject],
        }),
        cache.invalidateQueries({
          queryKey: ['home-next-step', session?.subject],
        }),
      ])
    } catch (e) {
      setNotice(errorText(e))
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  async function viewPayment(id: string) {
    if (running.current) return
    running.current = true
    setBusy(true)
    try {
      setPayment(await api.payment(id))
    } catch (error) {
      setNotice(errorText(error))
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  useForegroundRefresh(refresh, Boolean(session))
  async function checkout() {
    if (!selected || running.current) return
    const plan = query.data?.catalogue.plans.find(
      (x) => x.planVersionId === selected,
    )
    if (
      !plan ||
      !query.data?.catalogue.checkoutEnabled ||
      plan.planCode === 'FREE'
    )
      return
    if (intent.current && intent.current.id !== selected) return
    running.current = true
    setBusy(true)
    setNotice('')
    if (!intent.current) intent.current = { id: selected, key: randomUUID() }
    try {
      setPayment(await api.checkout(selected, intent.current.key))
      setUncertainPlan(null)
      setSelected(null)
      intent.current = null
      await query.refetch()
    } catch (e) {
      setUncertainPlan(selected)
      setNotice(
        errorText(e) +
          ' Nếu chưa rõ kết quả, hãy kiểm tra giao dịch trước khi tạo yêu cầu khác.',
      )
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  async function cancel() {
    const id = query.data?.subscription.subscriptionId
    if (!id || running.current) return
    cancelKey.current ??= randomUUID()
    running.current = true
    setBusy(true)
    setNotice('')
    try {
      const receipt = await api.cancel(id, cancelKey.current)
      setNotice(
        receipt.status === 'CANCEL_PENDING_SESSION_END'
          ? 'Yêu cầu đã được ghi nhận. Quyền truy cập kết thúc sau phiên tư vấn đang diễn ra.'
          : `Đã hủy gói. ${receipt.cancelledAppointments} lịch hẹn đã được hủy; ${receipt.revokedCredits} lượt tư vấn được thu hồi.`,
      )
      setCancelOpen(false)
      cancelKey.current = null
      await query.refetch()
      await cache.invalidateQueries({
        queryKey: ['appointments', session?.subject],
      })
    } catch (e) {
      setNotice(errorText(e))
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return (
    <FeatureScreen
      title="Gói dịch vụ của bạn"
      scrollRef={scrollRef}
      contentRef={contentRef}
      description="Xem quyền lợi, thanh toán và quản lý gói đang sử dụng."
      actions={
        <Action
          label="Làm mới"
          quiet
          disabled={busy}
          onPress={() => void refresh()}
        />
      }
    >
      {notice && <Note>{notice}</Note>}
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <Card>
          <Note>Chưa tải được thông tin gói.</Note>
          <Action label="Thử lại" onPress={() => void query.refetch()} />
        </Card>
      ) : (
        <>
          <Card title={`Gói ${planNames[query.data.subscription.planCode]}`}>
            <Row
              label="Hạn sử dụng"
              value={dateTime(query.data.subscription.currentPeriodEnd)}
            />
            <Note>
              {query.data.subscription.status === 'ACTIVE'
                ? 'Gói đang hoạt động.'
                : query.data.subscription.status ===
                    'CANCEL_PENDING_SESSION_END'
                  ? 'Đang chờ kết thúc phiên tư vấn để hoàn tất hủy gói.'
                  : query.data.subscription.status === 'CANCELLED'
                    ? 'Gói đã được hủy.'
                    : 'Quyền lợi theo trạng thái gói hiện tại.'}
            </Note>
            {query.data.subscription.status === 'ACTIVE' &&
              query.data.subscription.subscriptionId && (
                <Action
                  label="Hủy gói dịch vụ"
                  quiet
                  disabled={busy}
                  onPress={() => setCancelOpen(true)}
                />
              )}
          </Card>
          {cancelOpen && (
            <Card title="Xác nhận hủy gói">
              <Note>
                Quyền lợi trả phí sẽ kết thúc theo kết quả máy chủ. Lượt chưa
                dùng có thể bị thu hồi và lịch hẹn sắp tới có thể bị hủy. Nếu
                đang tư vấn, phiên hiện tại được xử lý theo chính sách gói.
              </Note>
              <Action
                label="Xác nhận hủy gói"
                danger
                disabled={busy}
                onPress={() => void cancel()}
              />
              <Action
                label="Giữ gói hiện tại"
                quiet
                disabled={busy}
                onPress={() => setCancelOpen(false)}
              />
            </Card>
          )}
          {!query.data.catalogue.checkoutEnabled && (
            <Note>
              Thanh toán hiện chưa được mở. Bạn vẫn có thể xem quyền lợi các
              gói.
            </Note>
          )}
          <View style={s.group}>
            <Action
              label="Xem các gói"
              quiet
              onPress={() => jumpTo(planListRef.current)}
            />
            <Action
              label="Chính sách gói"
              quiet
              onPress={() => jumpTo(policyRef.current)}
            />
          </View>
          <View ref={planListRef} collapsable={false} style={s.stack}>
            <Text accessibilityRole="header" style={s.title}>
              Các gói dịch vụ
            </Text>
            {query.data.catalogue.plans.map((plan) => {
              const current = query.data.subscription.planCode
              const allowed =
                plan.planCode !== 'FREE' &&
                ((current === 'FREE' &&
                  query.data.subscription.status !==
                    'CANCEL_PENDING_SESSION_END') ||
                  (current === 'PLUS' &&
                    plan.planCode === 'PREMIUM' &&
                    query.data.subscription.status === 'ACTIVE'))
              return (
                <Card key={plan.planVersionId} title={plan.displayName}>
                  <Row label="Mỗi tháng" value={money(plan.priceVnd)} />
                  <Row
                    label="Lượt tư vấn"
                    value={String(plan.consultationCredits)}
                  />
                  <Row
                    label="Đặt trước cùng lúc"
                    value={String(plan.maxActiveReservations)}
                  />
                  {plan.planCode === 'FREE' ? (
                    <>
                      <Note>
                        Các công cụ tự chăm sóc để bạn hiểu mình hơn mỗi ngày.
                      </Note>
                      {freePerks.map((perk) => (
                        <Note key={perk}>{perk}</Note>
                      ))}
                    </>
                  ) : (
                    <Note>
                      {plan.supportPlanEnabled
                        ? 'Có kế hoạch hỗ trợ cá nhân.'
                        : 'Các công cụ tự chăm sóc cơ bản.'}
                    </Note>
                  )}
                  <Action
                    label={
                      current === plan.planCode
                        ? 'Gói hiện tại'
                        : `Chọn gói ${plan.displayName}`
                    }
                    disabled={
                      busy ||
                      !allowed ||
                      !query.data.catalogue.checkoutEnabled ||
                      Boolean(activePayment?.status === 'PENDING') ||
                      Boolean(
                        uncertainPlan && uncertainPlan !== plan.planVersionId,
                      )
                    }
                    onPress={() => setSelected(plan.planVersionId)}
                  />
                </Card>
              )
            })}
          </View>
          {selected && (
            <Card title="Xác nhận lựa chọn">
              <Note>
                Bạn sẽ tạo một giao dịch cho gói đã chọn. Quyền lợi chỉ được cập
                nhật sau khi giao dịch được xác nhận thành công.
              </Note>
              <Action
                label={busy ? 'Đang tạo giao dịch…' : 'Tiếp tục thanh toán'}
                disabled={busy}
                onPress={() => void checkout()}
              />
              <Action
                label="Quay lại lựa chọn"
                quiet
                disabled={busy || Boolean(uncertainPlan)}
                onPress={() => setSelected(null)}
              />
            </Card>
          )}
          {activePayment && (
            <Card title={paymentStatus[activePayment.status]}>
              <Row label="Số tiền" value={money(activePayment.amountVnd)} />
              <Row
                label="Hạn thanh toán"
                value={dateTime(activePayment.expiresAt)}
              />
              {activePayment.provider === 'FAKE' && (
                <Note>Giao dịch thử nghiệm, không chuyển tiền thật.</Note>
              )}
              {activePayment.status === 'PENDING' && activePayment.qrCode && (
                <View
                  style={{
                    alignSelf: 'center',
                    padding: 12,
                    backgroundColor: '#fff',
                  }}
                  accessibilityLabel="Mã QR thanh toán"
                >
                  <QRCode value={activePayment.qrCode} size={220} />
                </View>
              )}
              {activePayment.accountNumber && (
                <Row
                  label="Tài khoản nhận"
                  value={activePayment.accountNumber}
                />
              )}
              {activePayment.accountName && (
                <Row label="Tên nhận tiền" value={activePayment.accountName} />
              )}
              {activePayment.description && (
                <Row
                  label="Nội dung chuyển khoản"
                  value={activePayment.description}
                />
              )}
              {activePayment.status === 'PENDING' &&
                paymentLink(
                  activePayment.checkoutUrl,
                  activePayment.provider,
                ) && (
                  <Action
                    label="Mở trang thanh toán"
                    onPress={() =>
                      void Linking.openURL(
                        paymentLink(
                          activePayment.checkoutUrl,
                          activePayment.provider,
                        )!,
                      ).catch(() =>
                        setNotice(
                          'Chưa mở được trang thanh toán. Bạn có thể dùng mã QR hoặc kiểm tra lại giao dịch.',
                        ),
                      )
                    }
                  />
                )}
              <Action
                label="Kiểm tra giao dịch"
                quiet
                disabled={busy}
                onPress={() => void refresh()}
              />
              <Note>
                Chỉ trạng thái được xác nhận từ hệ thống mới cập nhật quyền lợi
                của bạn.
              </Note>
            </Card>
          )}
          <Card title="Lịch sử thanh toán">
            {query.data.payments.items.length === 0 ? (
              <Note>Chưa có giao dịch.</Note>
            ) : (
              query.data.payments.items.map((item) => (
                <View key={item.paymentId} style={s.stack}>
                  <Row
                    label={`${planNames[item.planCode]} · ${dateTime(item.createdAt)}`}
                    value={money(item.amountVnd)}
                  />
                  <Note>{paymentStatus[item.status]}</Note>
                  <Action
                    label="Xem giao dịch"
                    quiet
                    disabled={busy}
                    onPress={() => void viewPayment(item.paymentId)}
                  />
                </View>
              ))
            )}
          </Card>
          <View ref={policyRef} collapsable={false}>
            <Card title="Chính sách hiện tại">
              <Note>
                Lượt tư vấn chưa dùng không cộng dồn sang tháng sau. Khi nâng từ
                Plus lên Premium giữa tháng, bạn sẽ thấy số tiền cần thanh toán
                trước khi xác nhận.
              </Note>
            </Card>
          </View>
        </>
      )}
    </FeatureScreen>
  )
}
export default function SubscriptionRoute() {
  const client = useOwnerClient()
  const [api] = useState(() => createCommerceApi(client))
  return <SubscriptionScreen api={api} />
}
